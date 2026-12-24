"""Direct questions the assistant answers with plain code, not with AI.

The student can ask for one reading ("What is the distance at 4 minutes?"),
how a control works ("How do I play it slowly?"), or what the assistant can do.
The reply is always built here from the locked table, so it cannot be wrong and
works without internet. None of these replies uses up a hint.

Two ways in (see tutor.py):
- quick_reply(): clear questions are recognised by simple patterns, and
  nothing is sent to Gemini.
- reply_for(): when the patterns miss one, Gemini may only say what KIND of
  question it is. The words of the reply still come from here.

The teacher's question is never answered here. Anything that asks why, when,
where, or about speed goes to the tutor, which guides with hints.
"""

import re
import unicodedata
from typing import Literal

from .analysis import fmt, numbers_in
from .schemas import Lesson, LessonAxis

Kind = Literal["tutor", "reading", "controls", "off_topic"]

# How each unit is said: (one, many, Hindi).
UNITS = {
    "minutes": ("minute", "minutes", "मिनट"),
    "seconds": ("second", "seconds", "सेकंड"),
    "hours": ("hour", "hours", "घंटे"),
    "km": ("kilometre", "kilometres", "किलोमीटर"),
    "m": ("metre", "metres", "मीटर"),
}
# Other ways a student may say a unit after a number.
UNIT_WORDS = {
    "minutes": r"min(?:ute)?s?|मिनट",
    "seconds": r"s|sec(?:ond)?s?|सेक[ंे]ड|सेकेंड",
    "hours": r"h|hrs?|hours?|घंट[ेाो]",
    "km": r"km|kms|kilomet(?:re|er)s?|किलोमीटर|किमी",
    "m": r"m|met(?:re|er)s?|मीटर",
}
NUMBER_WORDS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
    "nine": 9, "ten": 10, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "शून्य": 0, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5, "छह": 6, "छः": 6, "सात": 7,
    "आठ": 8, "नौ": 9, "दस": 10, "बीस": 20, "तीस": 30, "चालीस": 40, "पचास": 50, "साठ": 60,
}  # fmt: skip


def _nfc(pattern: str) -> re.Pattern:
    return re.compile(unicodedata.normalize("NFC", pattern))


def _clean(text: str) -> str:
    """Lower case, one form for each Hindi letter, single spaces."""
    text = unicodedata.normalize("NFC", text).lower().replace("’", "'")
    return " ".join(text.split())


def _unit_pattern(unit: str) -> str:
    return UNIT_WORDS.get(unit) or re.escape(_clean(unit)) or r"(?!)"


# ----- One reading -----

ASKS_VALUE = _nfc(
    r"^(?:please |ok |okay |hey |and |so )*"
    r"(?:what|what's|whats|how much|how far|tell me|give me|read|say|(?:can|could) you (?:please )?(?:tell|give|read|say))\b"
    r"|कितन|क्या है|क्या थी|क्या था|बताइए|बताओ|बताएँ|बताएं|बता दो"
)
# Words that ask for reasoning, or for more than one reading. The tutor takes these.
ASKS_REASONING = _nfc(
    r"\b(?:why|when|where|which|because|speed|rate|fast|slow|slope|stop\w*|mean\w*|happen\w*|does|chang\w*|between|"
    r"difference|high\w*|low\w*|max\w*|min(?:imum)?|most|least|steady|same|flat|total|average)\b"
    r"|क्यों|कब|कहाँ|कहां|किस समय|गति|चाल|रुक|मतलब|बीच|अंतर|बदल|सबसे|ज़्यादा|ज्यादा|अधिक|कम|औसत|कुल"
)
SAYS_VALUE = r"\breadings?\b|\bvalue\b|\bhow far\b|रीडिंग|मान\b|कितनी दूर"


def _labels(axis: LessonAxis) -> list[str]:
    words = {_clean(axis.label.en), _clean(axis.label.hi)}
    if words & {"distance", "दूरी"}:  # a Hindi speaker may use either word
        words |= {"distance", "दूरी"}
    return sorted((w for w in words if w), key=len, reverse=True)


def _names_value(lesson: Lesson, text: str) -> bool:
    return any(label in text for label in _labels(lesson.y_axis)) or bool(re.search(SAYS_VALUE, text))


def _digits(lesson: Lesson, text: str) -> str:
    """'four minutes' -> '4 minutes'. Only before the x unit, so 'one reading' stays."""
    words = "|".join(sorted(map(re.escape, NUMBER_WORDS), key=len, reverse=True))
    pattern = rf"(?<!\S)({words})(?=\s+(?:{_unit_pattern(lesson.x_axis.unit)})(?:$|[\s?.,।!]))"
    return re.sub(pattern, lambda m: str(NUMBER_WORDS[m.group(1)]), text)


def _asked_x(lesson: Lesson, question: str) -> float | None:
    """The one x value the question names, or None if that is not clear."""
    text = _digits(lesson, _clean(question))
    for label in _labels(lesson.y_axis):  # "enrollment rate" must not count as "rate"
        text = text.replace(label, " ")
    found = numbers_in(text)
    if len(found) != 1 or ASKS_REASONING.search(text):
        return None
    # "the time at 2 km" gives a y value. Looking that up could give away the answer.
    if re.search(rf"\d\s*(?:{_unit_pattern(lesson.y_axis.unit)})(?:$|[\s?.,।!])", text):
        return None
    return found[0]


def _needs_reasoning(lesson: Lesson, question: str) -> bool:
    """True for questions such as "What is the speed between 0 and 10 seconds?"."""
    text = _clean(question)
    for label in _labels(lesson.y_axis):
        text = text.replace(label, " ")
    return bool(ASKS_REASONING.search(text))


def _is_teachers_question(lesson: Lesson, x: float) -> bool:
    """True when the teacher's own question asks for the value at this x."""
    return any(
        _names_value(lesson, q) and x in numbers_in(_digits(lesson, q))
        for q in (_clean(lesson.question.en), _clean(lesson.question.hi))
    )


def _say(n: float, unit: str, lang: str) -> str:
    one, many, hindi = UNITS.get(unit, (unit, unit, unit))
    word = hindi if lang == "hi" else one if n == 1 else many
    return f"{fmt(n)} {word}".strip()


def _is_year(axis: LessonAxis) -> bool:
    return axis.unit.lower() in ("year", "years", "") and axis.min >= 1000


def _at(lesson: Lesson, x: float, lang: str) -> str:
    axis = lesson.x_axis
    if _is_year(axis):
        return f"{fmt(x)} में" if lang == "hi" else f"in {fmt(x)}"
    said = _say(x, axis.unit, lang)
    return f"{said} पर" if lang == "hi" else f"at {said}"


def _capital(text: str) -> str:
    return text[:1].upper() + text[1:]


def reading_reply(lesson: Lesson, x: float, lang: str) -> str:
    points = lesson.points
    here = _at(lesson, x, lang)
    label = lesson.y_axis.label.hi if lang == "hi" else lesson.y_axis.label.en.lower()
    hit = next((p for p in points if abs(p.x - x) < 1e-6), None)
    if hit:
        value = _say(hit.y, lesson.y_axis.unit, lang)
        return f"{here} {label} {value} है।" if lang == "hi" else f"{_capital(here)} the {label} is {value}."
    # Never guess a value between two readings.
    before = [p.x for p in points if p.x < x]
    after = [p.x for p in points if p.x > x]
    if before and after:
        a, b = _at(lesson, before[-1], lang), _at(lesson, after[0], lang)
        if lang == "hi":
            return f"{here} कोई रीडिंग नहीं है। सबसे पास की रीडिंग {a} और {b} हैं। तीर वाली कुंजियों से उन्हें सुनिए।"
        return f"There is no reading {here}. The nearest readings are {a} and {b}. Use the arrow keys to hear them."
    first, last = _at(lesson, points[0].x, lang), _at(lesson, points[-1].x, lang)
    if lang == "hi":
        return f"{here} कोई रीडिंग नहीं है। पहली रीडिंग {first} है और आख़िरी {last}।"
    return f"There is no reading {here}. The first reading is {first} and the last is {last}."


def which_reading(lesson: Lesson, lang: str) -> str:
    """Asked for a reading, but not clearly for one point on the x axis."""
    example = _at(lesson, lesson.points[1 if len(lesson.points) > 1 else 0].x, lang)
    if lang == "hi":
        return f"मैं एक बार में एक रीडिंग बता सकता हूँ। ऐसे पूछिए: {example} {lesson.y_axis.label.hi} कितनी है?"
    return f"I can tell you one reading at a time. Ask like this: what is the {lesson.y_axis.label.en.lower()} {example}?"


# ----- Controls -----

ASKS_HOW = _nfc(
    r"\bhow (?:do|can|could|should) (?:i|we|you)\b|\bhow to\b|\b(?:which|what) (?:key|button)s?\b"
    r"|\bwhat are the (?:keys|buttons|controls)\b"
    # Hindi: "how do I ..." ends in a verb form such as सुनूँ, चलाएँ or करें (but not the word में)
    r"|कैसे .*(?:ू[ँं]|ऊ[ँं]|ए[ँं]|(?<!म)ें)(?=$|[\s?।.!])|कौन सी कुंजी|कौन सा बटन|किस कुंजी|किस बटन"
)
ASKS_WHO = _nfc(
    r"^(?:please )?help(?: me)?[.!?]*$|\bwhat can you do\b|\bwho are you\b|\bwhat can i (?:ask|say)\b"
    r"|(?:आप|तुम) (?:क्या कर|कौन)|^(?:मदद|मदद कीजिए|मदद करो)[।.!?]*$"
)
# The first match wins, so special controls come before plain "play".
CONTROLS = [
    (r"\bslow\w*\b|\bfaster\b|\bchange the speed\b|\bnormal speed\b|धीमा|धीमी|धीमे|धीरे",
     "Press S to change between slow and normal speed. Then press Space to play.",
     "धीमी और सामान्य गति बदलने के लिए S दबाइए। फिर चलाने के लिए Space दबाइए।"),
    (r"\bsections?\b|\bone part\b|\ba part\b|हिस्सा|हिस्से",
     "Go to a reading with the arrow keys and press the left square bracket key to mark the start. "
     "Go to a later reading and press the right square bracket key to mark the end. Then press R to hear that section.",
     "तीर वाली कुंजियों से किसी रीडिंग पर जाइए और शुरुआत के लिए [ दबाइए। "
     "फिर आगे की रीडिंग पर जाकर अंत के लिए ] दबाइए। अब R दबाकर वह हिस्सा सुनिए।"),
    (r"\bhindi\b|\benglish\b|\blanguage\b|हिन्दी|हिंदी|अंग्रे|भाषा",
     "Press L to change between English and Hindi.",
     "अंग्रेज़ी और हिन्दी बदलने के लिए L दबाइए।"),
    (r"\bhints?\b|संकेत",
     "Press H to get a hint.",
     "संकेत के लिए H दबाइए।"),
    (r"\bmic\b|\bmicrophone\b|\bspeak\b|\btalk\b|माइक|बोलकर|बोलूँ|बोलूं",
     "Press M and speak. Then check the words and press Enter to send them.",
     "M दबाकर बोलिए। फिर शब्द जाँचिए और भेजने के लिए Enter दबाइए।"),
    (r"\bapp voice\b|\bscreen reader\b|\bvoice o(?:n|ff)\b|\bmute\b|ऐप की आवाज",
     "Press V to turn the app voice on or off. Keep it off if you use a screen reader.",
     "ऐप की आवाज़ चालू या बंद करने के लिए V दबाइए। स्क्रीन रीडर के साथ इसे बंद रखिए।"),
    (r"\btable\b|तालिका",
     "Press T to turn table mode on or off. In table mode the readings are spoken without the sound graph.",
     "तालिका मोड चालू या बंद करने के लिए T दबाइए। इसमें ग्राफ़ की आवाज़ के बिना रीडिंग बोली जाती हैं।"),
    (r"\bnext\b|\bprevious\b|\bstep\b|\barrows?\b|\beach reading\b|\breadings\b|अगली|पिछली|रीडिंग",
     "Press the right arrow for the next reading and the left arrow for the previous one. "
     "Home goes to the first reading and End to the last.",
     "अगली रीडिंग के लिए दायाँ तीर और पिछली के लिए बायाँ तीर दबाइए। "
     "Home से पहली और End से आख़िरी रीडिंग मिलती है।"),
    (r"\bgraph info\w*\b|\binformation\b|जानकारी",
     "Press I to hear the graph information: the title, the two axes and the units.",
     "ग्राफ़ की जानकारी के लिए I दबाइए: शीर्षक, दोनों अक्ष और इकाइयाँ।"),
    (r"\b(?:play|pause|replay|repeat)\b|\b(?:hear|listen to|start) (?:to )?(?:the |this )?(?:whole )?(?:graph|sound|it)\b"
     r"|चला(?:ऊ|ए|य)|सुनू|सुनें|रोकू|रोकें",
     "Press Space to play the whole graph. Press Space again to pause.",
     "पूरा ग्राफ़ चलाने के लिए Space दबाइए। रोकने के लिए फिर से Space दबाइए।"),
    (r"\bkeys\b|\bkeyboard\b|\bcontrols\b|\bbuttons\b|\buse (?:this|the) app\b|\buse this\b|कुंजियाँ|कीबोर्ड|इस्तेमाल|ऐप",
     "Space plays the graph, the arrow keys read each reading, S changes the speed, M lets you speak, and H gives a hint.",
     "Space से ग्राफ़ चलता है, तीर वाली कुंजियाँ हर रीडिंग बोलती हैं, S से गति बदलती है, "
     "M से आप बोल सकते हैं, और H से संकेत मिलता है।"),
]  # fmt: skip
CONTROLS = [(_nfc(p), en, hi) for p, en, hi in CONTROLS]


def about(lang: str) -> str:
    if lang == "hi":
        return (
            "मैं इस ग्राफ़ का AI वॉइस असिस्टेंट हूँ। मैं आपके उत्तर पर संकेत दे सकता हूँ, एक रीडिंग बता सकता हूँ, "
            "और समझा सकता हूँ कि कौन सी कुंजी क्या करती है। प्रश्न का उत्तर आपको ख़ुद खोजना है।"
        )
    return (
        "I am the AI Voice Assistant for this graph. I can give hints on your answer, tell you one reading, "
        "and explain the keys. Finding the answer to the question is your job."
    )


def control_reply(text: str, lang: str) -> str | None:
    text = _clean(text)
    return next((hi if lang == "hi" else en for pattern, en, hi in CONTROLS if pattern.search(text)), None)


def off_topic_reply(lesson: Lesson, lang: str) -> str:
    if lang == "hi":
        return f"मैं केवल इस ग्राफ़ में मदद कर सकता हूँ। आपका प्रश्न है: {lesson.question.hi}"
    return f"I can only help with this graph. Your question is: {lesson.question.en}"


# ----- What tutor.py calls -----


def quick_reply(lesson: Lesson, text: str, lang: str) -> tuple[Kind, str] | None:
    """A reply to a clear direct question, or None when the tutor should take it."""
    said = _clean(text)
    if not said:
        return None
    if ASKS_WHO.search(said):
        return "controls", about(lang)
    if ASKS_HOW.search(said) and (reply := control_reply(said, lang)):
        return "controls", reply
    if ASKS_VALUE.search(said) and _names_value(lesson, said):
        x = _asked_x(lesson, said)
        if x is not None and not _is_teachers_question(lesson, x):
            return "reading", reading_reply(lesson, x, lang)
    return None


def reply_for(kind: str, lesson: Lesson, text: str, lang: str) -> tuple[Kind, str] | None:
    """The reply once Gemini has said what kind of question it is.
    None: treat the text as an answer, so the tutor gives a hint."""
    if kind == "off_topic":
        return "off_topic", off_topic_reply(lesson, lang)
    if kind == "controls":
        return "controls", control_reply(text, lang) or about(lang)
    if kind == "reading":
        if _needs_reasoning(lesson, text):  # Gemini was wrong: this one is for the tutor
            return None
        x = _asked_x(lesson, text)
        if x is None:
            return "reading", which_reading(lesson, lang)
        if not _is_teachers_question(lesson, x):
            return "reading", reading_reply(lesson, x, lang)
    return None
