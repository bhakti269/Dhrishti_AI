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

import random
import re
import unicodedata
from typing import Literal, NamedTuple

from .analysis import fmt, numbers_in
from .schemas import Lang, Lesson, LessonAxis

Kind = Literal["tutor", "reading", "controls", "off_topic"]

# How each unit is said: (one, many, Hindi, Kannada).
UNITS = {
    "minutes": ("minute", "minutes", "मिनट", "ನಿಮಿಷ"),
    "seconds": ("second", "seconds", "सेकंड", "ಸೆಕೆಂಡ್"),
    "hours": ("hour", "hours", "घंटे", "ಗಂಟೆ"),
    "km": ("kilometre", "kilometres", "किलोमीटर", "ಕಿಲೋಮೀಟರ್"),
    "m": ("metre", "metres", "मीटर", "ಮೀಟರ್"),
}
# Other ways a student may say a unit after a number. Kannada adds endings to the
# word itself (ನಿಮಿಷದಲ್ಲಿ, "at the minute"), so any Kannada letters may follow.
KN = "[\u0c80-\u0cff]"
UNIT_WORDS = {
    "minutes": rf"min(?:ute)?s?|मिनट|ನಿಮಿಷ{KN}*",
    "seconds": rf"s|sec(?:ond)?s?|सेक[ंे]ड|सेकेंड|ಸೆಕೆಂಡ{KN}*",
    "hours": rf"h|hrs?|hours?|घंट[ेाो]|ಗಂಟೆ{KN}*",
    "km": rf"km|kms|kilomet(?:re|er)s?|किलोमीटर|किमी|ಕಿಲ[ೋೊ]ಮೀಟರ{KN}*|ಕಿ\.? ?ಮೀ",
    "m": rf"m|met(?:re|er)s?|मीटर|ಮೀಟರ{KN}*|ಮೀ",
}
NUMBER_WORDS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
    "nine": 9, "ten": 10, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "शून्य": 0, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5, "छह": 6, "छः": 6, "सात": 7,
    "आठ": 8, "नौ": 9, "दस": 10, "बीस": 20, "तीस": 30, "चालीस": 40, "पचास": 50, "साठ": 60,
    "ಸೊನ್ನೆ": 0, "ಶೂನ್ಯ": 0, "ಒಂದು": 1, "ಎರಡು": 2, "ಮೂರು": 3, "ನಾಲ್ಕು": 4, "ಐದು": 5, "ಆರು": 6, "ಏಳು": 7, "ಎಂಟು": 8,
    "ಒಂಬತ್ತು": 9, "ಹತ್ತು": 10, "ಇಪ್ಪತ್ತು": 20, "ಮೂವತ್ತು": 30, "ನಲವತ್ತು": 40, "ಐವತ್ತು": 50, "ಅರವತ್ತು": 60,
}  # fmt: skip
# Kannada often counts time as "the fourth minute": ನಾಲ್ಕು -> ನಾಲ್ಕನೇ.
NUMBER_WORDS |= {w[:-1] + "ನೇ": n for w, n in NUMBER_WORDS.items() if w.endswith("\u0cc1")}


JOINERS = str.maketrans("", "", "\u200b\u200c\u200d")  # invisible marks some keyboards add between letters


def _nfc(pattern: str) -> re.Pattern:
    return re.compile(unicodedata.normalize("NFC", pattern).translate(JOINERS))


def _clean(text: str) -> str:
    """Lower case, one form for each Hindi or Kannada letter, single spaces."""
    text = unicodedata.normalize("NFC", text).translate(JOINERS).lower().replace("’", "'")
    return " ".join(text.split())


def _unit_pattern(unit: str) -> str:
    return UNIT_WORDS.get(unit) or re.escape(_clean(unit)) or r"(?!)"


# ----- One reading -----

ASKS_VALUE = _nfc(
    r"^(?:please |ok |okay |hey |and |so )*"
    r"(?:what|what's|whats|how much|how far|tell me|give me|read|say|(?:can|could) you (?:please )?(?:tell|give|read|say))\b"
    r"|कितन|क्या है|क्या थी|क्या था|बताइए|बताओ|बताएँ|बताएं|बता दो"
    r"|ಎಷ್ಟ|ಏನು|ಹೇಳಿ|ಹೇಳು|ತಿಳಿಸ"
)
# Words that ask for reasoning, or for more than one reading. The tutor takes these.
ASKS_REASONING = _nfc(
    r"\b(?:why|when|where|which|because|speed|rate|fast|slow|slope|stop\w*|mean\w*|happen\w*|does|chang\w*|between|"
    r"difference|high\w*|low\w*|max\w*|min(?:imum)?|most|least|steady|same|flat|total|average)\b"
    r"|क्यों|कब|कहाँ|कहां|किस समय|गति|चाल|रुक|मतलब|बीच|अंतर|बदल|सबसे|ज़्यादा|ज्यादा|अधिक|कम|औसत|कुल"
    r"|ಏಕೆ|ಯಾಕೆ|ಯಾವ|ಎಲ್ಲಿ|ಹೊತ್ತಿಗೆ|ವೇಗ|ಜವ(?!ಾ)|(?<![\u0c80-\u0cff])ದರ|ನಿಂತ|ನಿಲ್ಲ|ಅರ್ಥ|ಏನಾ|ನಡುವೆ|ಮಧ್ಯ|ವ್ಯತ್ಯಾಸ|ಬದಲ|"
    r"ಅತಿ|ಅತ್ಯ|ಹೆಚ್ಚ|ಕಡಿಮೆ|ಗರಿಷ್ಠ|ಕನಿಷ್ಠ|ಒಂದೇ|ಸ್ಥಿರ|ನಿಧಾನ|ಸರಾಸರಿ|ಒಟ್ಟು|ಹೇಗೆ"
)
SAYS_VALUE = r"\breadings?\b|\bvalue\b|\bhow far\b|रीडिंग|मान\b|कितनी दूर|ರೀಡಿಂಗ್|ಮೌಲ್ಯ"


def _labels(axis: LessonAxis) -> list[str]:
    words = {_clean(axis.label.en), _clean(axis.label.hi), _clean(axis.label.kn)}
    distance = {"distance", "दूरी", "ದೂರ"}
    if words & distance:  # a student may use the word from any of the languages
        words |= distance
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
    # A different explicit time unit is not interchangeable with the graph's.
    # Ask for a reading in the displayed units instead of silently converting.
    for unit in ("minutes", "seconds", "hours"):
        if unit != lesson.x_axis.unit and re.search(
            rf"(?:\d\s*(?:{_unit_pattern(unit)})(?:$|[\s?.,।!])|(?:^|\s)(?:{_unit_pattern(unit)})\s+\d)", text
        ):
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
        for q in (_clean(lesson.question.en), _clean(lesson.question.hi), _clean(lesson.question.kn))
    )


def unit_name(unit: str, lang: Lang, one: bool = False) -> str:
    single, many, hindi, kannada = UNITS.get(unit, (unit, unit, unit, unit))
    return {"en": single if one else many, "hi": hindi, "kn": kannada}[lang]


def _say(n: float, unit: str, lang: Lang) -> str:
    return f"{fmt(n)} {unit_name(unit, lang, one=n == 1)}".strip()


def _is_year(axis: LessonAxis) -> bool:
    return axis.unit.lower() in ("year", "years", "") and axis.min >= 1000


def _at(lesson: Lesson, x: float, lang: str) -> str:
    axis = lesson.x_axis
    if _is_year(axis):
        return {"en": f"in {fmt(x)}", "hi": f"{fmt(x)} में", "kn": f"{fmt(x)} ರಲ್ಲಿ"}[lang]
    said = _say(x, axis.unit, lang)
    # Kannada: "when the time is 4 minutes", which needs no ending on the unit.
    return {"en": f"at {said}", "hi": f"{said} पर", "kn": f"{axis.label.kn} {said} ಇದ್ದಾಗ"}[lang]


def _capital(text: str) -> str:
    return text[:1].upper() + text[1:]


def reading_reply(lesson: Lesson, x: float, lang: str) -> str:
    points = lesson.points
    here = _at(lesson, x, lang)
    label = lesson.y_axis.label.say(lang)
    label = label.lower() if lang == "en" else label
    hit = next((p for p in points if abs(p.x - x) < 1e-6), None)
    if hit:
        value = _say(hit.y, lesson.y_axis.unit, lang)
        if lang == "hi":
            return f"{here} {label} {value} है।"
        if lang == "kn":
            return f"{here} {label} {value} ಇದೆ."
        return f"{_capital(here)} the {label} is {value}."
    # Never guess a value between two readings.
    before = [p.x for p in points if p.x < x]
    after = [p.x for p in points if p.x > x]
    if before and after:
        a, b = _at(lesson, before[-1], lang), _at(lesson, after[0], lang)
        if lang == "hi":
            return f"{here} कोई रीडिंग नहीं है। सबसे पास की रीडिंग {a} और {b} हैं। पूछिए, “{a} रीडिंग क्या है?”"
        if lang == "kn":
            return f"{here} ರೀಡಿಂಗ್ ಇಲ್ಲ. ಹತ್ತಿರದ ರೀಡಿಂಗ್ ಇರುವುದು {a} ಮತ್ತು {b}. “{a} ರೀಡಿಂಗ್ ಎಷ್ಟು?” ಎಂದು ಕೇಳಿ."
        return f"There is no reading {here}. The nearest readings are {a} and {b}. Try asking “What is the reading {a}?”"
    first, last = _at(lesson, points[0].x, lang), _at(lesson, points[-1].x, lang)
    if lang == "hi":
        return f"{here} कोई रीडिंग नहीं है। पहली रीडिंग {first} है और आख़िरी {last}।"
    if lang == "kn":
        return f"{here} ರೀಡಿಂಗ್ ಇಲ್ಲ. ಮೊದಲ ರೀಡಿಂಗ್ ಇರುವುದು {first}, ಮತ್ತು ಕೊನೆಯದು {last}."
    return f"There is no reading {here}. The first reading is {first} and the last is {last}."


def which_reading(lesson: Lesson, lang: str) -> str:
    """Asked for a reading, but not clearly for one point on the x axis."""
    example = _at(lesson, lesson.points[1 if len(lesson.points) > 1 else 0].x, lang)
    if lang == "hi":
        return f"मैं एक बार में एक रीडिंग बता सकता हूँ। ऐसे पूछिए: {example} {lesson.y_axis.label.hi} कितनी है?"
    if lang == "kn":
        return f"ನಾನು ಒಂದು ಬಾರಿಗೆ ಒಂದು ರೀಡಿಂಗ್ ಹೇಳಬಲ್ಲೆ. ಹೀಗೆ ಕೇಳಿ: {example} {lesson.y_axis.label.kn} ಎಷ್ಟು?"
    return f"I can tell you one reading at a time. Ask like this: what is the {lesson.y_axis.label.en.lower()} {example}?"


# ----- Controls -----

ASKS_HOW = _nfc(
    r"\bhow (?:do|can|could|should) (?:i|we|you)\b|\bhow to\b|\b(?:which|what) (?:key|button)s?\b"
    r"|\bwhat are the (?:keys|buttons|controls)\b"
    # Hindi: "how do I ..." ends in a verb form such as सुनूँ, चलाएँ or करें (but not the word में)
    r"|कैसे .*(?:ू[ँं]|ऊ[ँं]|ए[ँं]|(?<!म)ें)(?=$|[\s?।.!])|कौन सी कुंजी|कौन सा बटन|किस कुंजी|किस बटन"
    # Kannada: "how do I ..." comes before or after the verb. "How do I know / find / work out ..."
    # is about the graph, so it is left for the tutor.
    r"|ಯಾವ (?:ಕೀ|ಬಟನ್)"
    r"|^(?!.*(?:ತಿಳಿ|ಗೊತ್ತ|ಕಂಡು|ಲೆಕ್ಕ|ಅರ್ಥ)).*(?:ಹೇಗೆ .*(?:(?<!್)ಲಿ|ಬೇಕು|ಬಹುದು|ವುದು|ೋದು)|(?:ವುದು|ೋದು) ಹೇಗೆ)(?=$|[\s?.!])"
)
ASKS_WHO = _nfc(
    r"^(?:please )?help(?: me)?[.!?]*$|\bwhat can you do\b|\bwho are you\b|\bwhat can i (?:ask|say)\b"
    r"|(?:आप|तुम) (?:क्या कर|कौन)|^(?:मदद|मदद कीजिए|मदद करो)[।.!?]*$"
    r"|ನೀ(?:ವು|ನು) (?:ಏನು ಮಾಡ|ಯಾರು)|^(?:ನನಗೆ )?ಸಹಾಯ(?: ಮಾಡಿ| ಮಾಡು| ಬೇಕು)?[.!?]*$"
)
# The first match wins, so special controls come before plain "play".
CONTROLS = [
    (r"\bslow\w*\b|\bfaster\b|\bchange the speed\b|\bnormal speed\b|धीमा|धीमी|धीमे|धीरे|ನಿಧಾನ|ವೇಗವಾಗಿ|ವೇಗ(?:ವನ್ನು)? ಬದಲ",
     "Press S to change between slow and normal speed. Then press Space to play.",
     "धीमी और सामान्य गति बदलने के लिए S दबाइए। फिर चलाने के लिए Space दबाइए।",
     "ನಿಧಾನ ಅಥವಾ ಸಾಮಾನ್ಯ ವೇಗಕ್ಕೆ ಬದಲಿಸಲು S ಒತ್ತಿ. ನಂತರ ಪ್ಲೇ ಮಾಡಲು Space ಒತ್ತಿ."),
    (r"\bsections?\b|\bone part\b|\ba part\b|हिस्सा|हिस्से|ಭಾಗ",
     "Go to a reading with the arrow keys and press the left square bracket key to mark the start. "
     "Go to a later reading and press the right square bracket key to mark the end. Then press R to hear that section.",
     "तीर वाली कुंजियों से किसी रीडिंग पर जाइए और शुरुआत के लिए [ दबाइए। "
     "फिर आगे की रीडिंग पर जाकर अंत के लिए ] दबाइए। अब R दबाकर वह हिस्सा सुनिए।",
     "ಬಾಣದ ಕೀಗಳಿಂದ ಒಂದು ರೀಡಿಂಗ್‌ಗೆ ಹೋಗಿ, ಭಾಗದ ಆರಂಭಕ್ಕೆ [ ಒತ್ತಿ. ನಂತರದ ಒಂದು ರೀಡಿಂಗ್‌ಗೆ ಹೋಗಿ, ಅಂತ್ಯಕ್ಕೆ ] ಒತ್ತಿ. ಆ ಭಾಗವನ್ನು ಕೇಳಲು R ಒತ್ತಿ."),
    (r"\bhindi\b|\benglish\b|\bkannada\b|\blanguage\b|हिन्दी|हिंदी|अंग्रे|कन्नड़|भाषा|ಹಿಂದಿ(?!ನ)|ಇಂಗ್ಲ|ಕನ್ನಡ|ಭಾಷೆ",
     "Press L to change the language: English, Hindi or Kannada.",
     "भाषा बदलने के लिए L दबाइए: अंग्रेज़ी, हिन्दी या कन्नड़।",
     "ಭಾಷೆ ಬದಲಿಸಲು L ಒತ್ತಿ: ಇಂಗ್ಲಿಷ್, ಹಿಂದಿ ಅಥವಾ ಕನ್ನಡ."),
    (r"\bhints?\b|संकेत|ಸುಳಿವ",
     "Press H to get a hint.",
     "संकेत के लिए H दबाइए।",
     "ಸುಳಿವು ಪಡೆಯಲು H ಒತ್ತಿ."),
    (r"\bmic\b|\bmicrophone\b|\bspeak\b|\btalk\b|माइक|बोलकर|बोलूँ|बोलूं|ಮೈಕ್|ಮಾತನಾಡ|ಮಾತಾಡ",
     "Press M and speak. Then check the words and press Enter to send them.",
     "M दबाकर बोलिए। फिर शब्द जाँचिए और भेजने के लिए Enter दबाइए।",
     "M ಒತ್ತಿ ಮಾತನಾಡಿ. ನಂತರ ಪದಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ಕಳುಹಿಸಲು Enter ಒತ್ತಿ."),
    (r"\bapp voice\b|\bscreen reader\b|\bvoice o(?:n|ff)\b|\bmute\b|ऐप की आवाज|ಸ್ಕ್ರೀನ್ ರೀಡರ್|ಆ್ಯಪ್(?:ನ)? ಧ್ವನಿ",
     "Press V to turn the app voice on or off. Keep it off if you use a screen reader.",
     "ऐप की आवाज़ चालू या बंद करने के लिए V दबाइए। स्क्रीन रीडर के साथ इसे बंद रखिए।",
     "ಆ್ಯಪ್ ಧ್ವನಿಯನ್ನು ಆನ್ ಅಥವಾ ಆಫ್ ಮಾಡಲು V ಒತ್ತಿ. ಸ್ಕ್ರೀನ್ ರೀಡರ್ ಬಳಸುತ್ತಿದ್ದರೆ ಇದನ್ನು ಆಫ್ ಇಡಿ."),
    (r"\btable\b|तालिका|ಕೋಷ್ಟಕ|ಟೇಬಲ್",
     "Press T to turn table mode on or off. In table mode the readings are spoken without the sound graph.",
     "तालिका मोड चालू या बंद करने के लिए T दबाइए। इसमें ग्राफ़ की आवाज़ के बिना रीडिंग बोली जाती हैं।",
     "ಕೋಷ್ಟಕ ಮೋಡ್ ಆನ್ ಅಥವಾ ಆಫ್ ಮಾಡಲು T ಒತ್ತಿ. ಇದರಲ್ಲಿ ಗ್ರಾಫ್‌ನ ಧ್ವನಿ ಇಲ್ಲದೆ ರೀಡಿಂಗ್‌ಗಳನ್ನು ಓದಲಾಗುತ್ತದೆ."),
    (r"\bnext\b|\bprevious\b|\bstep\b|\barrows?\b|\beach reading\b|\breadings\b|अगली|पिछली|रीडिंग|ಮುಂದಿನ|ಹಿಂದಿನ|ರೀಡಿಂಗ್",
     "Press the right arrow for the next reading and the left arrow for the previous one. "
     "Home goes to the first reading and End to the last.",
     "अगली रीडिंग के लिए दायाँ तीर और पिछली के लिए बायाँ तीर दबाइए। "
     "Home से पहली और End से आख़िरी रीडिंग मिलती है।",
     "ಮುಂದಿನ ರೀಡಿಂಗ್‌ಗೆ ಬಲ ಬಾಣ, ಹಿಂದಿನ ರೀಡಿಂಗ್‌ಗೆ ಎಡ ಬಾಣ ಒತ್ತಿ. ಮೊದಲ ರೀಡಿಂಗ್‌ಗೆ Home, ಕೊನೆಯ ರೀಡಿಂಗ್‌ಗೆ End ಒತ್ತಿ."),
    (r"\bgraph info\w*\b|\binformation\b|जानकारी|ಮಾಹಿತಿ",
     "Press I to hear the graph information: the title, the two axes and the units.",
     "ग्राफ़ की जानकारी के लिए I दबाइए: शीर्षक, दोनों अक्ष और इकाइयाँ।",
     "ಗ್ರಾಫ್ ಮಾಹಿತಿ ಕೇಳಲು I ಒತ್ತಿ: ಶೀರ್ಷಿಕೆ, ಎರಡು ಅಕ್ಷಗಳು ಮತ್ತು ಏಕಮಾನಗಳು."),
    (r"\b(?:play|pause|replay|repeat)\b|\b(?:hear|listen to|start) (?:to )?(?:the |this )?(?:whole )?(?:graph|sound|it)\b"
     r"|चला(?:ऊ|ए|य)|सुनू|सुनें|रोकू|रोकें|ಪ್ಲೇ|ಚಲಾಯಿಸ|ಕೇಳ|ನಿಲ್ಲಿಸ",
     "Press Space to play the whole graph. Press Space again to pause.",
     "पूरा ग्राफ़ चलाने के लिए Space दबाइए। रोकने के लिए फिर से Space दबाइए।",
     "ಇಡೀ ಗ್ರಾಫ್ ಪ್ಲೇ ಮಾಡಲು Space ಒತ್ತಿ. ನಿಲ್ಲಿಸಲು ಮತ್ತೆ Space ಒತ್ತಿ."),
    (r"\bkeys\b|\bkeyboard\b|\bcontrols\b|\bbuttons\b|\buse (?:this|the) app\b|\buse this\b|कुंजियाँ|कीबोर्ड|इस्तेमाल|ऐप|ಕೀ|ಬಟನ್|ಬಳಸ|ಆ್ಯಪ್",
     "Space plays the graph, the arrow keys read each reading, S changes the speed, M lets you speak, and H gives a hint.",
     "Space से ग्राफ़ चलता है, तीर वाली कुंजियाँ हर रीडिंग बोलती हैं, S से गति बदलती है, "
     "M से आप बोल सकते हैं, और H से संकेत मिलता है।",
     "Space ಗ್ರಾಫ್ ಅನ್ನು ಪ್ಲೇ ಮಾಡುತ್ತದೆ, ಬಾಣದ ಕೀಗಳು ಪ್ರತಿ ರೀಡಿಂಗ್ ಓದುತ್ತವೆ, S ವೇಗ ಬದಲಿಸುತ್ತದೆ, M ಒತ್ತಿ ನೀವು ಮಾತನಾಡಬಹುದು, ಮತ್ತು H ಸುಳಿವು ಕೊಡುತ್ತದೆ."),
]  # fmt: skip
CONTROLS = [(_nfc(p), {"en": en, "hi": hi, "kn": kn}) for p, en, hi, kn in CONTROLS]


def about(lang: str) -> str:
    if lang == "hi":
        return (
            "मैं इस ग्राफ़ का AI वॉइस असिस्टेंट हूँ। मैं आपके उत्तर पर संकेत दे सकता हूँ, एक रीडिंग बता सकता हूँ, "
            "और समझा सकता हूँ कि कौन सी कुंजी क्या करती है। प्रश्न का उत्तर आपको ख़ुद खोजना है।"
        )
    if lang == "kn":
        return (
            "ನಾನು ಈ ಗ್ರಾಫ್‌ನ AI ಧ್ವನಿ ಸಹಾಯಕ. ನಿಮ್ಮ ಉತ್ತರಕ್ಕೆ ಸುಳಿವು ಕೊಡುತ್ತೇನೆ, ಒಂದು ರೀಡಿಂಗ್ ಹೇಳುತ್ತೇನೆ, "
            "ಮತ್ತು ಯಾವ ಕೀ ಏನು ಮಾಡುತ್ತದೆ ಎಂದು ವಿವರಿಸುತ್ತೇನೆ. ಪ್ರಶ್ನೆಯ ಉತ್ತರವನ್ನು ನೀವೇ ಕಂಡುಹಿಡಿಯಬೇಕು."
        )
    return (
        "I am the AI Voice Assistant for this graph. I can give hints on your answer, tell you one reading, "
        "and explain the keys. Finding the answer to the question is your job."
    )


def control_reply(text: str, lang: str) -> str | None:
    text = _clean(text)
    return next((reply[lang] for pattern, reply in CONTROLS if pattern.search(text)), None)


def off_topic_reply(lesson: Lesson, lang: str) -> str:
    if lang == "hi":
        return f"मैं केवल इस ग्राफ़ में मदद कर सकता हूँ। आपका प्रश्न है: {lesson.question.hi}"
    if lang == "kn":
        return f"ನಾನು ಈ ಗ್ರಾಫ್ ಬಗ್ಗೆ ಮಾತ್ರ ಸಹಾಯ ಮಾಡಬಲ್ಲೆ. ನಿಮ್ಮ ಪ್ರಶ್ನೆ: {lesson.question.kn}"
    return f"I can only help with this graph. Your question is: {lesson.question.en}"


# ----- What tutor.py calls -----


_RANDOM_READING = _nfc(
    r"(?:(?:please |can you |could you )*(?:give me |tell me |read |pick |show me |can i get )?"
    r"(?:a |any |one |another )*(?:random |arbitrary |sample |single )?(?:graph )?(?:reading|(?:data )?point)(?: please)?)"
    r"|(?:मुझे )?(?:कोई |एक )+रीडिंग (?:बताओ|बताइए)|ಒಂದು ರೀಡಿಂಗ್ ಹೇಳಿ"
)


def _short_reading(lesson: Lesson, said: str) -> float | None:
    """An explicit x lookup or a short follow-up in the displayed x unit."""
    unit = _unit_pattern(lesson.x_axis.unit)
    match = re.fullmatch(
        rf"(?:what about|how about|and at|at|(?:(?:what is|what's|tell me|give me|read) )?"
        rf"(?:the )?(?:reading|value|distance) (?:at|for))\s+([\w.]+)(?:\s*(?:{unit}))?",
        said,
    )
    if not match:
        return None
    value = match[1]
    if value in NUMBER_WORDS:
        return NUMBER_WORDS[value]
    return float(value) if re.fullmatch(r"\d+(?:\.\d+)?", value) else None


class DirectAnswer(NamedTuple):
    kind: Kind
    text: str
    reading_x: float | None = None


def _reading(lesson: Lesson, x: float, lang: str) -> DirectAnswer:
    # Only actual rows can move the learner's cursor. Never snap a missing
    # value to a nearby row, or sample a random point twice.
    row = next((p for p in lesson.points if abs(p.x - x) < 1e-6), None)
    return DirectAnswer("reading", reading_reply(lesson, x, lang), row.x if row else None)


def quick_reply(lesson: Lesson, text: str, lang: str) -> tuple[Kind, str] | None:
    """Text-only interface for callers that do not need the graph cursor."""
    answer = quick_answer(lesson, text, lang)
    return (answer.kind, answer.text) if answer else None


def quick_answer(lesson: Lesson, text: str, lang: str) -> DirectAnswer | None:
    """A reply to a clear direct question, or None when the tutor should take it."""
    said = _clean(text)
    if not said:
        return None
    short = said.rstrip("?!.,। ")
    if _RANDOM_READING.fullmatch(short):
        eligible = [p.x for p in lesson.points if not _is_teachers_question(lesson, p.x)]
        if eligible:
            return _reading(lesson, random.choice(eligible), lang)
        return None
    x = _short_reading(lesson, short)
    if x is not None and not _is_teachers_question(lesson, x):
        return _reading(lesson, x, lang)
    if ASKS_WHO.search(said):
        return DirectAnswer("controls", about(lang))
    if ASKS_HOW.search(said) and (reply := control_reply(said, lang)):
        return DirectAnswer("controls", reply)
    if ASKS_VALUE.search(said) and _names_value(lesson, said):
        x = _asked_x(lesson, said)
        if x is not None and not _is_teachers_question(lesson, x):
            return _reading(lesson, x, lang)
    return None


def reply_for(kind: str, lesson: Lesson, text: str, lang: str) -> DirectAnswer | None:
    """The reply once Gemini has said what kind of question it is.
    None: treat the text as an answer, so the tutor gives a hint."""
    if kind == "off_topic":
        return DirectAnswer("off_topic", off_topic_reply(lesson, lang))
    if kind == "controls":
        return DirectAnswer("controls", control_reply(text, lang) or about(lang))
    if kind == "reading":
        if _needs_reasoning(lesson, text):  # Gemini was wrong: this one is for the tutor
            return None
        x = _asked_x(lesson, text)
        if x is None:
            return DirectAnswer("reading", which_reading(lesson, lang))
        if not _is_teachers_question(lesson, x):
            return _reading(lesson, x, lang)
    return None
