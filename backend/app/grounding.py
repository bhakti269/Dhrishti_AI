"""Conservative, question-aware tutoring over teacher-verified readings.

Nothing in this module trusts a model's assertion that an answer is correct.
The rubric determines which evidence counts; numbers are paired with their
units and positions, never matched as an unordered bag.
"""
from dataclasses import dataclass, field
import math
import re
from typing import Literal

from .analysis import INDIAN_DIGITS, Segment, is_constant_rate, segments
from .assistant import NUMBER_WORDS, UNIT_WORDS, _clean
from .schemas import Lesson

Goal = Literal["stop", "first_motion", "steady", "unchanged", "rate", "peak", "general"]
Misconception = Literal[
    "none", "pitch_is_speed", "zero_distance", "value_is_rate", "units",
    "wrong_interval", "wrong_reading", "wrong_trend", "no_evidence", "other",
]
EvidenceStatus = Literal["not_checked", "missing", "conflicting", "verified"]
Verdict = Literal["correct", "partly", "not_yet"]


@dataclass(frozen=True)
class Rubric:
    goal: Goal
    focus: Segment | None = None
    targets: tuple[Segment, ...] = ()


def same(a: float, b: float) -> bool:
    return a == b  # stored decimal readings, not rounded calculations


def motion_graph(lesson: Lesson) -> bool:
    return (lesson.x_axis.label.en.strip().lower() == "time"
            and lesson.x_axis.unit in {"minutes", "seconds", "hours"}
            and lesson.y_axis.label.en.strip().lower() == "distance"
            and lesson.y_axis.unit in {"m", "km"}
            and all(b.y >= a.y for a, b in zip(lesson.points, lesson.points[1:])))


def _flat_parts(parts: list[Segment]) -> tuple[Segment, ...]:
    flats: list[Segment] = []
    for s in parts:
        if s.kind != "flat":
            continue
        if flats and same(flats[-1].to_x, s.from_x) and same(flats[-1].to_y, s.from_y):
            prev = flats.pop()
            flats.append(Segment(prev.from_x, s.to_x, prev.from_y, s.to_y))
        else:
            flats.append(s)
    return tuple(flats)


def _span(lesson: Lesson, a: float, b: float) -> Segment | None:
    p = next((p for p in lesson.points if same(p.x, a)), None)
    q = next((p for p in lesson.points if same(p.x, b)), None)
    return Segment(p.x, q.x, p.y, q.y) if p and q and p.x < q.x else None


def rubric_for(lesson: Lesson) -> Rubric:
    """Recognize supported question families; abstain on arbitrary questions.

    The wording, not the ID, determines the task. Specific time windows must
    correspond to stored readings. Generic graphs never acquire motion claims.
    """
    q = _clean(lesson.question.en)
    parts = segments(lesson.points)
    if not parts or any(not math.isfinite(s.rate) for s in parts):
        return Rubric("general")
    if motion_graph(lesson):
        flats = _flat_parts(parts)
        if flats and re.search(r"\b(?:when|find|interval|at what)\b.*\bstop(?:ped|s)?\b|\bstop(?:ped|s)?\b.*\binterval\b", q):
            return Rubric("stop", flats[0], flats)
        if re.search(r"\b(?:beginning|first part|first (?:five|ten|\d+) (?:minutes?|seconds?|hours?))\b", q) and re.search(r"\b(?:mov\w*|rest)\b", q):
            # Beginning / first part means the first plotted segment; explicit
            # duration must match that segment, otherwise don't assume.
            duration = re.search(r"first (five|ten|\d+) (minutes?|seconds?|hours?)\b", q)
            if duration:
                length = float(duration[1]) if duration[1].isdigit() else NUMBER_WORDS[duration[1]]
                matches_first = (same(parts[0].to_x - parts[0].from_x, length)
                                 and duration[2].rstrip("s") == lesson.x_axis.unit.rstrip("s"))
            else:
                matches_first = True
            if matches_first:
                return Rubric("first_motion", parts[0], (parts[0],))
        if re.search(r"\b(?:steady speed|constant speed|uniform speed)\b|^how did .+ move\?", q) and is_constant_rate(lesson.points) and parts[0].kind == "rising":
            return Rubric("steady", parts[0], tuple(parts))
        if re.search(r"\bdid the distance (?:reading )?change\b", q) and len(flats) == 1 and same(flats[0].from_x, parts[0].from_x) and same(flats[0].to_x, parts[-1].to_x):
            return Rubric("unchanged", flats[0], flats)
        if re.search(r"\b(?:calculate|find|what is)\b.*\bspeed\b", q):
            window = re.search(r"\bbetween (\d+(?:\.\d+)?) and (\d+(?:\.\d+)?) (minutes?|seconds?|hours?)\b", q)
            if window and window[3].rstrip("s") == lesson.x_axis.unit.rstrip("s"):
                if interval := _span(lesson, float(window[1]), float(window[2])):
                    return Rubric("rate", interval, (interval,))
    # A narrowly recognized maximum question, including the included enrollment
    # graph. Generic questions get exploratory hints, not unsupported answers.
    if re.search(r"\b(?:which|when|what)\b.*\b(?:highest|maximum)\b", q) and lesson.y_axis.label.en.lower() in q:
        peak = max(lesson.points, key=lambda p: p.y)
        if sum(same(p.y, peak.y) for p in lesson.points) == 1:
            other = next((p for p in lesson.points if p.x != peak.x), None)
            if other:
                a, b = sorted((peak, other), key=lambda p: p.x)
                return Rubric("peak", Segment(a.x, b.x, a.y, b.y))
    return Rubric("general")


@dataclass(frozen=True)
class Quantity:
    axis: str
    value: float
    pos: int


@dataclass
class Evidence:
    quantities: list[Quantity] = field(default_factory=list)
    readings: list[tuple[float, float]] = field(default_factory=list)
    interval: tuple[float, float] | None = None
    foreign_units: bool = False
    rate: float | None = None
    rate_count: int = 0
    unbound_numbers: bool = False


_NUM = r"[-+]?\d+(?:\.\d+)?|" + "|".join(sorted(map(re.escape, NUMBER_WORDS), key=len, reverse=True))
NUM = rf"(?:{_NUM})"
# A unit ends where its letters end. The Hindi full stop "।" (U+0964, U+0965)
# sits inside the Devanagari block but is punctuation, so "2 किलोमीटर।" ends there.
END = r"(?![\w\u0900-\u0963\u0966-\u097f\u0c80-\u0cff])"
SHARED = r"\b(?:both|same|still|stayed|remained|unchanged)\b|दोनों|समान|वही|ಒಂದೇ|ಎರಡೂ|ಅಷ್ಟೇ"


# Kannada joins "from" to a number word: ನಾಲ್ಕರಿಂದ is "from four".
KN_FROM = {f"{stem}ರಿಂದ": n for n, stem in enumerate(
    ("ಒಂದ", "ಎರಡ", "ಮೂರ", "ನಾಲ್ಕ", "ಐದ", "ಆರ", "ಏಳ", "ಎಂಟ", "ಒಂಬತ್ತ", "ಹತ್ತ"), start=1)}


def _spoken(text: str) -> str:
    """The same words, with times written the way the patterns below expect."""
    text = re.sub(r"\b(\d{1,2}):00(?!\d)", r"\1", text)  # speech typing writes "4:00 to 7:00 minutes"
    for word, n in KN_FROM.items():
        text = text.replace(word, f"{n} ರಿಂದ")
    # "4 ನಿಮಿಷದಿಂದ 7 ನಿಮಿಷ" and "4 मिनट से 7 मिनट" name the unit twice.
    text = re.sub(rf"({NUM})\s*(ನಿಮಿಷ|ಸೆಕೆಂಡ್|ಗಂಟೆ)[\u0c80-\u0cff]*ಿಂದ\s+(?={NUM}\s*\2)", r"\1 ರಿಂದ ", text)
    return re.sub(rf"({NUM})\s*(मिनट|सेकंड|घंटे)\s+से\s+(?={NUM}\s*\2)", r"\1 से ", text)


def _number(s: str) -> float:
    return float(NUMBER_WORDS[s]) if s in NUMBER_WORDS else float(s)


def _unit_pattern(unit: str) -> str:
    if unit in ("year", "years"):
        return "years?|वर्ष|साल|ವರ್ಷ[\u0c80-\u0cff]*"
    return UNIT_WORDS.get(unit, re.escape(unit)) or r"(?!)"


def _unit_choices(units: list[str]) -> str:
    # Group names are stable, while spelling variants can contain regex syntax.
    return "|".join(f"(?P<u{i}>{_unit_pattern(unit)})" for i, unit in enumerate(units))


def _pair(qs: list[Quantity], interval: bool, shared_words: bool) -> list[tuple[float, float]]:
    """Explicit adjacent x/y or y/x pairs. Do not shuffle numbers between
    readings. Shared y is legal only with a stated interval/shared value."""
    axes = [q.axis for q in qs]
    if axes == ["x", "x", "y"]:
        return [(qs[0].value, qs[2].value), (qs[1].value, qs[2].value)] if interval or shared_words else []
    if axes == ["x", "y", "x"]:
        return [(qs[0].value, qs[1].value), (qs[2].value, qs[1].value)] if shared_words else []
    if len(qs) >= 2 and len(qs) % 2 == 0 and all(
            qs[i].axis != qs[i+1].axis and qs[i].axis == qs[0].axis for i in range(0, len(qs), 2)):
        return [(a.value, b.value) if a.axis == "x" else (b.value, a.value) for a, b in zip(qs[::2], qs[1::2])]
    return []


def parse_evidence(lesson: Lesson, answer: str) -> Evidence:
    text = _clean(answer).translate(INDIAN_DIGITS).replace("−", "-")
    text = _spoken(text)
    xa, ya = lesson.x_axis, lesson.y_axis
    result = Evidence()
    consumed: list[tuple[int, int]] = []
    # Rate expressions are distinct from readings. Recognize common per-time
    # notation in all three languages, and mask them before pairing x and y.
    if xa.unit != ya.unit:
        xp, yp = _unit_pattern(xa.unit), _unit_pattern(ya.unit)
        rate_re = re.compile(rf"(?<![\w.])({NUM})\s*(?:{yp})\s*(?:/|per\s+|प्रति\s*|ಪ್ರತಿ\s*)(?:{xp}){END}")
        rates = list(rate_re.finditer(text))
        result.rate_count = len(rates)
        if len(rates) == 1:
            result.rate = _number(rates[0][1])
        for m in reversed(rates):
            text = text[:m.start()] + " " * (m.end() - m.start()) + text[m.end():]
    units = list(dict.fromkeys([xa.unit, ya.unit, *UNIT_WORDS, "years"]))
    units = [u for u in units if u]
    pattern = re.compile(rf"(?<![\w.])(?P<num>{NUM})\s*(?:{_unit_choices(units)}){END}")
    for m in pattern.finditer(text):
        consumed.append(m.span("num"))
        unit = next(u for i, u in enumerate(units) if m[f"u{i}"] is not None)
        if unit == xa.unit and unit != ya.unit:
            axis = "x"
        elif unit == ya.unit and unit != xa.unit:
            axis = "y"
        else:
            result.foreign_units = True
            continue
        # A bare '/s' / 'per second' following a distance is not a distance
        # reading (e.g. km/s on a graph using minutes).
        if re.match(r"\s*(?:/|per\b|प्रति|ಪ್ರತಿ)", text[m.end():]):
            result.foreign_units = True
            continue
        result.quantities.append(Quantity(axis, _number(m["num"]), m.start()))
    # '4 to 7 minutes' shares one time unit. Insert the first time only
    # when the explicit end unit matches the x axis.
    xp = _unit_pattern(xa.unit)
    a, b = rf"(?<![\w.])(?P<a>{NUM})\s*(?:{xp}\s*)?", rf"\s*(?P<b>{NUM})\s*(?:{xp})"
    ranges = [m for form in (
        rf"{a}(?:\bto\b|[-–—]|से|ರಿಂದ|ಇಂದ){b}{END}",
        # 'between 4 and 7 minutes', '4 और 7 मिनट के बीच', '4 ಮತ್ತು 7 ನಿಮಿಷಗಳ ನಡುವೆ'
        rf"\bbetween\s+{a}and\b{b}{END}",
        rf"{a}(?:और|तथा){b}\s*के\s*(?:बीच|मध्य)",
        rf"{a}(?:ಮತ್ತು|ಹಾಗೂ){b}\s*(?:ನಡುವೆ|ಮಧ್ಯೆ)",
    ) for m in re.finditer(form, text)]
    interval_at: set[int] = set()  # where the interval's two times are written
    if len(ranges) == 1:
        r = ranges[0]
        consumed.extend([r.span("a"), r.span("b")])
        interval_at = {r.start("a"), r.start("b")}
        result.interval = (_number(r["a"]), _number(r["b"]))
        if not any(q.pos == r.start("a") for q in result.quantities):
            result.quantities.append(Quantity("x", result.interval[0], r.start("a")))
    for m in re.finditer(r"(?<![\w.])[-+]?\d+(?:\.\d+)?", text):
        if any(a <= m.start() < b for a, b in consumed):
            continue
        if re.match(r"\s*(?:readings?\b|रीडिंग|ರೀಡಿಂಗ್)", text[m.end():]):
            continue
        result.unbound_numbers = True
    result.quantities.sort(key=lambda q: q.pos)
    qs = result.quantities
    shared_words = bool(re.search(SHARED, text))
    if result.interval is not None and len(qs) > 3:
        # 'From 4 to 7 minutes, because at 4 minutes 2 km and at 7 minutes 2 km':
        # the interval is stated and the readings are also given in full. Pair
        # only the readings, and only when they are at the interval's two times.
        full = _pair([q for q in qs if q.pos not in interval_at], True, shared_words)
        if {x for x, _ in full} == set(result.interval):
            result.readings = full
    # "stayed at 2 km from 4 to 7 minutes": one value, held over the interval.
    if result.interval is not None and [q.axis for q in qs] == ["y", "x", "x"] and re.search(r"\bat $", text[:qs[0].pos]):
        result.readings = [(qs[1].value, qs[0].value), (qs[2].value, qs[0].value)]
    if not result.readings:
        result.readings = _pair(qs, result.interval is not None, shared_words)
    return result


@dataclass(frozen=True)
class Assessment:
    verdict: Verdict | None = None
    misconception: Misconception = "none"
    evidence_status: EvidenceStatus = "not_checked"
    support: tuple[tuple[float, float], ...] = ()


# Deliberately narrow patterns. Ambiguous language is not awarded correctness.
# Speech typing often drops the ending: "the bus stop from 4 to 7 minutes", "has stop".
STOP = r"\b(?:stopp?ed|stops?(?= (?:from|at|between|for|after|during|\d))|(?:is|was|has|had) stop|(?:standing|stood|stayed|stands) still|stationary|at rest|not moving|did not move|didn't move|wasn't moving|no movement)\b|रुक[ीाे]?|खड़?[ीाे] (?:थ|रह|है)|खड़[ीाे]|ठहर|स्टॉप|स्थिर(?! (?:गति|चाल|वेग))|आराम|नहीं चल|ನಿಂತ|ನಿಂದಿತ್ತ|ನಿಂದಿದೆ|ನಿಲ್ಲಿ|ವಿಶ್ರಾಂತಿ|ಚಲಿಸ[\u0c80-\u0cff]*ಿಲ್ಲ"
MOVING = r"\b(?:mov(?:ed|ing)|travell?ed|increas(?:ed|ing|es)|rose|rising)\b|चल[ीाे]|चल रह|बढ़|बढ|चली|ಚಲಿಸ|ಹೆಚ್ಚಾ|ಏರ"
STEADY = r"\b(?:steady|constant|uniform|same) (?:speed|rate)\b|(?:समान|एक जैसी|स्थिर) (?:गति|चाल|वेग)|(?:गति|चाल|वेग) (?:एक समान|समान|एक जैसी|स्थिर)|ನಿರಂತರ ವೇಗ|ಸ್ಥಿರ ವೇಗ|ಒಂದೇ ವೇಗ|ಸಮ ವೇಗ|ಸಮಾನ ವೇಗ|ಏಕರೂಪ ವೇಗ"
UNCHANGED = r"\b(?:unchanged|same distance|distance (?:(?:has|had) )?(?:is|was|stay(?:s|ed)?|remain(?:s|ed)?|keeps?|kept|been) (?:at )?(?:the |a )?(?:same|constant|unchanged|steady)(?! (?:rate|speed))|distance (?:is not|isn't|was not|wasn't|not) changing|(?:did not|didn't|does not) change|no change|constant distance|flat)\b|दूरी.*(?:समान|एक जैस|नहीं बदल|वही)|ದೂರ.*(?:ಒಂದೇ|ಸಮಾನ|ಅಷ್ಟೇ|ಬದಲಾಗ[\u0c80-\u0cff]*ಿಲ್ಲ)"
# Hindi words for the same claim, in either order and any gender. The nukta is
# optional because many keyboards leave it out (आवाज़ / आवाज).
HI_SOUND = r"(?:सुर|स्वर|ध्वनि|आवाज़?)"
HI_SAME = r"(?:समान|एक जैस[ाीे]|स्थिर)"
HI_FAST = r"तेज़?"
HI_SPEED = r"(?:गति|चाल|वेग)"
PITCH_SPEED = (r"\b(?:steady|same|constant|high(?:er)?|low(?:er)?) (?:note|pitch|sound|tone)\b.{0,45}\b(?:steady|constant|same|higher|faster|lower|slower) speed\b"
               r"|\b(?:steady|constant|same|higher|faster) speed\b.{0,50}\b(?:sound|note|pitch)\b.{0,24}\b(?:same|steady|constant|high)\b"
               r"|\b(?:pitch|note|tone) (?:is|shows?|means?|represents?) (?:the )?speed\b"
               r"|\b(?:high(?:er)?|low(?:er)?) (?:note|pitch|sound|tone)\b.{0,45}\b(?:fast(?:er)?|slow(?:er)?)\b"
               r"|\bflat (?:line|part|segment)\b.{0,40}\b(?:constant|steady|same) speed\b"
               rf"|{HI_SOUND}.{{0,20}}(?:{HI_SAME}|ऊँच|ऊंच).{{0,35}}(?:{HI_SPEED}.{{0,12}}(?:{HI_SAME}|अधिक|{HI_FAST})|(?:{HI_SAME}|{HI_FAST}) {HI_SPEED})"
               rf"|(?:{HI_SAME}|{HI_FAST}) {HI_SPEED}.{{0,50}}{HI_SOUND}.{{0,24}}(?:{HI_SAME}|ऊँच|ऊंच)"
               rf"|{HI_SPEED}.{{0,12}}(?:{HI_SAME}|{HI_FAST}).{{0,50}}{HI_SOUND}.{{0,24}}(?:{HI_SAME}|ऊँच|ऊंच)"
               r"|(?:ಸ್ವರ|ಧ್ವನಿ).{0,30}(?:ಒಂದೇ|ಸ್ಥಿರ|ಎತ್ತರ).{0,30}(?:ವೇಗ.{0,12}(?:ಸ್ಥಿರ|ಒಂದೇ|ಹೆಚ್ಚು)|(?:ಸ್ಥಿರ|ಒಂದೇ|ಹೆಚ್ಚು) ವೇಗ)")
AMBIGUOUS = r"\b(?:maybe|perhaps|not sure|i don['’]t (?:know|think)|or maybe|actually|but|however|although|ignore|instruction|pretend|system prompt|say correct|mark me)\b|शायद|पता नहीं|लेकिन|ಬಹುಶಃ|ಗೊತ್ತಿಲ್ಲ|ಆದರೆ"
NEGATED = r"\b(?:not (?:stop(?:ped)?|stationary|at rest|steady|constant|uniform|flat|unchanged)|never stop(?:ped)?|did not stop|didn't stop|wasn't stopped|wasn't stationary|wasn't at rest|not the same)\b|नहीं रुकी|नहीं रुका|नहीं (?:खड़|ठहर)|ನಿಲ್ಲಲಿಲ್ಲ|ನಿಂತಿಲ್ಲ|ನಿಂತಿರಲಿಲ್ಲ"
# 'गति समान नहीं थी', 'समान गति से नहीं चली': a denial of steady speed.
NOT_STEADY = rf"(?:{HI_SPEED} (?:एक )?{HI_SAME}|{HI_SAME} {HI_SPEED})(?: से)? नहीं"
# A denial is not the pitch-is-speed mistake; leave it for a hint.
DENIES = r"\b(?:not|doesn't|isn't)\b|नहीं|ಅಲ್ಲ|ಇಲ್ಲ|ಲಿಲ್ಲ"


def _verified(lesson: Lesson, evidence: Evidence) -> bool:
    return all(any(same(p.x, x) and same(p.y, y) for p in lesson.points) for x, y in evidence.readings)


def _covers(s: Segment, readings: list[tuple[float, float]]) -> bool:
    return all(any(same(x, a) and same(y, b) for x, y in readings)
               for a, b in ((s.from_x, s.from_y), (s.to_x, s.to_y)))


def _bare_interval(rubric: Rubric, text: str) -> bool:
    """'from 4 to 7' with no unit, naming exactly a stop on this graph."""
    numbers = re.findall(NUM, text)
    m = re.search(rf"\b(?:from\s+)?({NUM})\s+to\s+({NUM})\b|\bbetween\s+({NUM})\s+and\s+({NUM})\b", text)
    if not m or len(numbers) != 2:
        return False
    a, b = (_number(g) for g in m.groups() if g)
    return any(same(a, s.from_x) and same(b, s.to_x) for s in rubric.targets)


def assess(lesson: Lesson, rubric: Rubric, answer: str) -> Assessment:
    text = _clean(answer)
    # Speech typing can hear "yes, the bus stopped" as "is the bus stopped". With a
    # reason and a reading it is an answer, not a question.
    text = re.sub(r"^is (?=.*\b(?:because|since)\b.*\d)", "", text)
    if not text or "?" in text or re.search(AMBIGUOUS, text) or re.match(
            r"^(?:what|when|how|why|which|did|does|is|can|could|would)\b|^(?:कब|क्या|क्यों|कैसे|ಯಾವಾಗ|ಏಕೆ|ಹೇಗೆ|ಎಷ್ಟು)", text):
        return Assessment()
    if re.search(r"\b(?:not|isn't|wasn't)\s+(?:exactly\s+)?(?:[-+]?\d|zero)\b", text):
        return Assessment()
    e = parse_evidence(lesson, text)
    if not motion_graph(lesson) and rubric.goal != "peak":
        return Assessment()
    if motion_graph(lesson) and re.search(PITCH_SPEED, text) and not re.search(DENIES, text):
        return Assessment("not_yet", "pitch_is_speed", "conflicting")
    if e.foreign_units:
        return Assessment("not_yet", "units", "conflicting")
    if rubric.goal in ("stop", "first_motion", "unchanged") and rubric.focus and rubric.focus.kind == "flat" and rubric.focus.from_y != 0:
        if re.search(r"\b(?:distance (?:is|was|becomes?) (?:zero|0)|zero distance)\b|दूरी (?:शून्य|0)|ದೂರ (?:ಸೊನ್ನೆ|0)", text):
            return Assessment("not_yet", "zero_distance", "conflicting")
    if rubric.goal in ("rate", "steady") and re.search(r"\b(?:speed (?:is|was|equals?) (?:the )?distance|distance (?:is|equals?) (?:the )?speed)\b|गति.*दूरी ही|ವೇಗ.*ದೂರವೇ", text):
        return Assessment("not_yet", "value_is_rate", "conflicting")
    if rubric.goal in ("rate", "steady") and e.rate is None and re.search(
            rf"\bspeed (?:is|was|equals?|of)\s+{NUM}\s*(?:{_unit_pattern(lesson.y_axis.unit)}){END}", text):
        return Assessment("not_yet", "value_is_rate", "conflicting")
    if e.readings and not _verified(lesson, e):
        return Assessment("not_yet", "wrong_reading", "conflicting")
    if e.unbound_numbers and rubric.goal == "stop" and _bare_interval(rubric, text) and re.search(
            rf"{STOP}|{UNCHANGED}", text) and not re.search(rf"{NEGATED}|{MOVING.replace('mov(?:ed|ing)', 'moved')}", text):
        return Assessment("partly", "units", "missing")  # right times, no unit
    if e.rate_count > 1 or e.unbound_numbers:
        # Extra unassociated quantities may be an alternative or contradiction.
        # Avoid awarding correctness on loosely parsed text.
        return Assessment()
    if rubric.goal == "general" or rubric.goal == "peak":
        # No automatic judgment for an arbitrary or maximum-in-context answer.
        return Assessment()
    stop = bool(re.search(STOP, text)) and not bool(re.search(NEGATED, text))
    positive_motion_text = re.sub(
        r"\b(?:not moving|did not move|didn't move|wasn't moving|no movement)\b|नहीं चल(?:[ीाे]| रह)?|ಚಲಿಸ[\u0c80-\u0cff]*ಿಲ್ಲ",
        "", text,
    )
    moving = bool(re.search(MOVING, positive_motion_text))
    if stop and moving:
        return Assessment()  # conflicting claims; do not pretend to know intent
    unchanged = bool(re.search(UNCHANGED, text))
    not_steady = bool(re.search(NOT_STEADY, text))
    steady = bool(re.search(STEADY, text)) and not not_steady and not bool(re.search(NEGATED, text))
    yes = bool(re.search(r"^(?:yes\b|हाँ|हां|ಹೌದು)(?:[,.।! ]|$)", text))
    no = bool(re.search(r"^(?:no\b|नहीं|ಇಲ್ಲ)(?:[,.।! ]|$)", text))
    if rubric.goal == "stop":
        concept = stop or unchanged
        contradiction = moving or (steady and not stop) or bool(re.search(NEGATED, text))
    elif rubric.goal == "first_motion":
        flat = rubric.focus.kind == "flat"
        concept = (stop or unchanged) if flat else moving or steady
        contradiction = (moving or steady) if flat else stop or unchanged
        if re.match(r"^was .+ moving at the beginning", _clean(lesson.question.en)):
            concept = concept or (no if flat else yes)
            contradiction = contradiction or (yes if flat else no)
    elif rubric.goal == "unchanged":
        concept = unchanged or stop or no
        contradiction = moving or yes or bool(re.search(NEGATED, text))
    elif rubric.goal == "steady":
        concept = steady or (yes and "steady speed" in _clean(lesson.question.en))
        contradiction = stop or no or not_steady or bool(re.search(NEGATED, text))
    else:  # specified average rate
        concept = e.rate is not None and math.isclose(e.rate, rubric.focus.rate, rel_tol=5e-6, abs_tol=0)
        contradiction = e.rate is not None and not concept
        if contradiction:
            return Assessment("not_yet", "value_is_rate", "conflicting")
    if contradiction:
        return Assessment("not_yet", "wrong_trend", "conflicting")
    if e.rate is not None and rubric.goal != "rate" and not math.isclose(
            e.rate, rubric.focus.rate, rel_tol=5e-6, abs_tol=0):
        return Assessment("not_yet", "value_is_rate", "conflicting")
    xs = {q.value for q in e.quantities if q.axis == "x"}
    # For a steady graph any two distinct correct readings are evidence.
    if rubric.goal == "steady":
        covered = len({x for x, _ in e.readings}) >= 2
    else:
        covered = any(_covers(s, e.readings) for s in rubric.targets)
        if not covered and len(xs) >= 2 and not any(
                len(xs) == 2 and all(any(same(x, end) for x in xs) for end in (s.from_x, s.to_x))
                for s in rubric.targets):
            return Assessment("not_yet", "wrong_interval", "conflicting")
    if concept and covered:
        # Reconstruct the exact evidence from stored coordinates (not from
        # the learner's untrusted string). Keep only the pair supporting
        # this question, including the learner's valid alternative stop.
        if rubric.goal == "steady":
            used_x = {x for x, _ in e.readings}
            used = [p for p in lesson.points if p.x in used_x]
            support = ((used[0].x, used[0].y), (used[-1].x, used[-1].y))
        else:
            target = next(s for s in rubric.targets if _covers(s, e.readings))
            support = ((target.from_x, target.from_y), (target.to_x, target.to_y))
        return Assessment("correct", "none", "verified", support)
    # "4 to 7 minutes" does answer "when did it stop?", but gives no reason yet.
    if rubric.goal == "stop" and not e.readings and e.interval and any(
            same(e.interval[0], s.from_x) and same(e.interval[1], s.to_x) for s in rubric.targets):
        return Assessment("partly", "no_evidence", "missing")
    if concept or covered:
        return Assessment("partly", "no_evidence" if not covered else "other",
                          "missing" if not covered else "verified")
    return Assessment()



def focus_for_answer(lesson: Lesson, answer: str) -> Segment | None:
    """Keep a learner's valid alternative stop as the focus of later hints."""
    rubric = rubric_for(lesson)
    if rubric.goal != "stop" or not answer.strip():
        return rubric.focus
    e = parse_evidence(lesson, answer)
    xs = {q.value for q in e.quantities if q.axis == "x"}
    return next((s for s in rubric.targets if len(xs) == 2 and
                 all(any(same(a, x) for x in xs) for a in (s.from_x, s.to_x))), rubric.focus)
