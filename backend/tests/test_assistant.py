"""Direct questions: answered by code, never giving away the teacher's question."""

import pytest

from app.assistant import CONTROLS, about, off_topic_reply, quick_reply, which_reading
from app.samples import SAMPLE_LESSONS
from app.schemas import Lesson, LessonAxis, Point, Words
from app.tutor import NOT_CHECKED, OfflineTutor, fixed_hint
from tests.test_tutor import answer, fake_tutor, req

BUS_A = SAMPLE_LESSONS["bus-a"]


def has_kannada(text: str) -> bool:
    return any("\u0c80" <= ch <= "\u0cff" for ch in text)


CYCLIST = Lesson(
    id="cyclist",
    title=Words(en="Cyclist", hi="Cyclist"),
    question=Words(en="Calculate the speed of the cyclist between 0 and 10 seconds.", hi="गति निकालिए।"),
    x_axis=LessonAxis(label=Words(en="Time", hi="Time"), unit="seconds", min=0, max=70, tick_step=10),
    y_axis=LessonAxis(label=Words(en="Distance", hi="Distance"), unit="m", min=0, max=300, tick_step=50),
    points=[Point(x=0, y=0), Point(x=10, y=50), Point(x=20, y=100)],
    status="LOCKED",
)
BAHAMAS = CYCLIST.model_copy(
    update={
        "question": Words(en="In which years was the enrollment rate the highest?", hi="किन वर्षों में?"),
        "x_axis": LessonAxis(label=Words(en="Year", hi="Year"), unit="years", min=1974, max=1992, tick_step=1),
        "y_axis": LessonAxis(
            label=Words(en="Enrollment rate", hi="Enrollment rate"), unit="%", min=0, max=100, tick_step=20
        ),
        "points": [Point(x=1974, y=99.39), Point(x=1980, y=97.22), Point(x=1992, y=88.54)],
    }
)


@pytest.mark.parametrize(
    ("lesson", "text", "lang", "reply"),
    [
        (BUS_A, "What is the distance at 4 minutes?", "en", "At 4 minutes the distance is 2 kilometres."),
        (BUS_A, "what's the distance at four minutes", "en", "At 4 minutes the distance is 2 kilometres."),
        (BUS_A, "How far did the bus go in 2 minutes", "en", "At 2 minutes the distance is 1 kilometre."),
        (BUS_A, "can you tell me the reading at 9 minutes", "en", "At 9 minutes the distance is 3 kilometres."),
        (BUS_A, "4 मिनट पर दूरी कितनी है", "hi", "4 मिनट पर दूरी 2 किलोमीटर है।"),
        (BUS_A, "चार मिनट पर दूरी क्या है?", "hi", "4 मिनट पर दूरी 2 किलोमीटर है।"),
        (BUS_A, "4 ನಿಮಿಷದಲ್ಲಿ ದೂರ ಎಷ್ಟು?", "kn", "ಸಮಯ 4 ನಿಮಿಷ ಇದ್ದಾಗ ದೂರ 2 ಕಿಲೋಮೀಟರ್ ಇದೆ."),
        (BUS_A, "ನಾಲ್ಕನೇ ನಿಮಿಷದಲ್ಲಿ ದೂರ ಎಷ್ಟಿದೆ", "kn", "ಸಮಯ 4 ನಿಮಿಷ ಇದ್ದಾಗ ದೂರ 2 ಕಿಲೋಮೀಟರ್ ಇದೆ."),
        (BUS_A, "ಎರಡು ನಿಮಿಷಕ್ಕೆ ರೀಡಿಂಗ್ ಹೇಳಿ", "kn", "ಸಮಯ 2 ನಿಮಿಷ ಇದ್ದಾಗ ದೂರ 1 ಕಿಲೋಮೀಟರ್ ಇದೆ."),
        (BAHAMAS, "1980ರಲ್ಲಿ Enrollment rate ಎಷ್ಟು?", "kn", "1980 ರಲ್ಲಿ Enrollment rate 97.22 % ಇದೆ."),
        (CYCLIST, "What is the distance at 10 seconds?", "en", "At 10 seconds the distance is 50 metres."),
        (CYCLIST, "10 सेकंड पर दूरी कितनी है?", "hi", "10 सेकंड पर Distance 50 मीटर है।"),
        (BAHAMAS, "What is the enrollment rate in 1980?", "en", "In 1980 the enrollment rate is 97.22 %."),
    ],
)
def test_one_reading_comes_from_the_locked_table(lesson, text, lang, reply):
    assert quick_reply(lesson, text, lang) == ("reading", reply)


def test_a_value_between_readings_is_never_guessed():
    kind, reply = quick_reply(BUS_A, "What is the distance at 3 minutes?", "en")
    assert kind == "reading"
    assert "no reading at 3 minutes" in reply and "at 2 minutes and at 4 minutes" in reply
    assert "kilometre" not in reply
    assert "the last is at 9 minutes" in quick_reply(BUS_A, "What is the distance at 20 minutes?", "en")[1]


@pytest.mark.parametrize(
    "text",
    [
        "When did the bus stop?",
        "What happens to the distance at 4 minutes?",
        "What is the speed at 4 minutes?",
        "What does a steady note mean?",
        "What is the time at 2 km?",  # would give away the stop
        "At what time is the distance 2 km?",
        "The bus stopped from 4 to 7 minutes because the distance stayed 2 km",
        "The distance at 4 minutes is 2 km",
        "How do you know it stopped?",
        "How did the bus move?",
        "How do I find the speed?",
        "I don't know",
        "",
        "बस कब रुकी?",
        "बस बीच में रुकी थी",
        "4 मिनट पर दूरी 2 किलोमीटर है और 7 मिनट पर भी",
        "मुझे कैसे पता चलेगा कि बस बीच में धीमी थी",
        "बस कैसे चली?",
        "ಬಸ್ ಯಾವಾಗ ನಿಂತಿತು?",
        "4 ನಿಮಿಷದಲ್ಲಿ ವೇಗ ಎಷ್ಟು?",
        "2 ಕಿಲೋಮೀಟರ್ ದೂರ ಇದ್ದಾಗ ಸಮಯ ಎಷ್ಟು?",  # would give away the stop
        "4 ನಿಮಿಷದಲ್ಲಿ ದೂರ 2 ಕಿಲೋಮೀಟರ್ ಇದೆ, 7 ನಿಮಿಷದಲ್ಲೂ ಅಷ್ಟೇ ಇದೆ",
        "ಬಸ್ ನಿಧಾನವಾಗಿತ್ತು ಎಂದು ಹೇಗೆ ತಿಳಿಯುವುದು?",
        "ವೇಗವನ್ನು ಹೇಗೆ ಕಂಡುಹಿಡಿಯುವುದು?",
        "ಬಸ್ ಹೇಗೆ ಚಲಿಸಿತು?",
        "ನನಗೆ ಗೊತ್ತಿಲ್ಲ",
    ],
)
def test_answers_and_reasoning_questions_go_to_the_tutor(text):
    assert quick_reply(BUS_A, text, "en") is None


def test_the_teachers_own_question_is_never_answered():
    lesson = BUS_A.model_copy(
        update={"question": Words(en="What is the distance at 4 minutes?", hi="चार मिनट पर दूरी कितनी है?", kn="ನಾಲ್ಕು ನಿಮಿಷದಲ್ಲಿ ದೂರ ಎಷ್ಟು?")}
    )
    assert quick_reply(lesson, "What is the distance at 4 minutes?", "en") is None
    assert quick_reply(lesson, "4 मिनट पर दूरी कितनी है?", "hi") is None
    assert quick_reply(lesson, "4 ನಿಮಿಷದಲ್ಲಿ ದೂರ ಎಷ್ಟು?", "kn") is None
    assert quick_reply(lesson, "What is the distance at 2 minutes?", "en")[0] == "reading"
    # Gemini calling it a reading does not open the door either.
    assert fake_tutor(answer(asks="reading")).turn(lesson, req("What is the distance at 4 minutes?")).kind == "tutor"


@pytest.mark.parametrize(
    ("text", "lang", "part"),
    [
        ("How do I play the graph again?", "en", "Press Space"),
        ("how can I make it slower", "en", "Press S "),
        ("How do I replay a section?", "en", "Then press R"),
        ("Which key gives a hint?", "en", "Press H"),
        ("How do I change to Hindi?", "en", "Press L"),
        ("how do I go to the next reading", "en", "right arrow"),
        ("What are the controls?", "en", "Space plays the graph"),
        ("What can you do?", "en", "I am the AI Voice Assistant"),
        ("help", "en", "I am the AI Voice Assistant"),
        ("ग्राफ़ कैसे चलाऊँ?", "hi", "Space दबाइए"),
        ("ग्राफ़ धीरे कैसे सुनूँ", "hi", "S दबाइए"),
        ("आप क्या कर सकते हैं?", "hi", "AI वॉइस असिस्टेंट"),
        ("ಗ್ರಾಫ್ ಪ್ಲೇ ಮಾಡುವುದು ಹೇಗೆ?", "kn", "Space ಒತ್ತಿ"),
        ("ಗ್ರಾಫ್ ಅನ್ನು ಹೇಗೆ ಕೇಳಲಿ", "kn", "Space ಒತ್ತಿ"),
        ("ನಿಧಾನವಾಗಿ ಹೇಗೆ ಕೇಳುವುದು?", "kn", "S ಒತ್ತಿ"),
        ("ಹಿಂದಿನ ರೀಡಿಂಗ್‌ಗೆ ಹೋಗುವುದು ಹೇಗೆ?", "kn", "ಎಡ ಬಾಣ"),
        ("ಸುಳಿವಿಗೆ ಯಾವ ಕೀ ಒತ್ತಬೇಕು?", "kn", "H ಒತ್ತಿ"),
        ("ನೀವು ಏನು ಮಾಡಬಲ್ಲಿರಿ?", "kn", "AI ಧ್ವನಿ ಸಹಾಯಕ"),
        ("How do I change to Kannada?", "en", "Press L"),
    ],
)
def test_questions_about_the_controls(text, lang, part):
    kind, reply = quick_reply(BUS_A, text, lang)
    assert kind == "controls" and part in reply


def test_every_fixed_reply_is_written_in_kannada():
    for pattern, reply in CONTROLS:
        assert set(reply) == {"en", "hi", "kn"} and has_kannada(reply["kn"]), pattern
    for reply in (about("kn"), off_topic_reply(BUS_A, "kn"), which_reading(BUS_A, "kn"), NOT_CHECKED["kn"]):
        assert has_kannada(reply)
    assert "3 ನಿಮಿಷ ಇದ್ದಾಗ ರೀಡಿಂಗ್ ಇಲ್ಲ" in quick_reply(BUS_A, "3 ನಿಮಿಷದಲ್ಲಿ ದೂರ ಎಷ್ಟು?", "kn")[1]


def test_invisible_joiners_make_no_difference():
    # Some keyboards put an invisible mark inside a word; voice typing does not.
    assert quick_reply(BUS_A, "ಹಿಂದಿನ ರೀಡಿಂಗ್\u200cಗೆ ಹೇಗೆ ಹೋಗುವುದು", "kn") == quick_reply(
        BUS_A, "ಹಿಂದಿನ ರೀಡಿಂಗ್ಗೆ ಹೇಗೆ ಹೋಗುವುದು", "kn"
    )


def test_a_direct_question_uses_no_hint_and_does_not_ask_gemini():
    tutor = fake_tutor()
    for t in (tutor, OfflineTutor()):
        reply = t.turn(BUS_A, req("What is the distance at 4 minutes?", level=2))
        assert (reply.kind, reply.level, reply.verdict, reply.source) == ("reading", 2, None, "code")
    assert tutor.calls == []


def test_gemini_only_names_the_kind_and_code_writes_the_reply():
    tutor = fake_tutor(answer(asks="off_topic", reply="Photosynthesis is how plants make food."))
    reply = tutor.turn(BUS_A, req("What is photosynthesis?", level=1))
    assert reply.kind == "off_topic" and reply.level == 1
    assert reply.reply == off_topic_reply(BUS_A, "en")
    assert "When did bus A stop" in reply.reply

    reply = fake_tutor(answer(asks="reading")).turn(BUS_A, req("distance please, minute 4"))
    assert reply.reply == "At 4 minutes the distance is 2 kilometres."
    reply = fake_tutor(answer(asks="reading")).turn(BUS_A, req("I want a reading"))
    assert "one reading at a time" in reply.reply
    # A time asked from a distance is never looked up as a time.
    assert "one reading at a time" in fake_tutor(answer(asks="reading")).turn(BUS_A, req("time at 2 km")).reply


@pytest.mark.parametrize("text", ["what is the speed between 0 and 10 seconds", "what is the time when the distance is 50 m"])
def test_gemini_calling_a_reasoning_question_a_reading_still_gets_a_hint(text):
    # Seen in a real test: the student got "I can tell you one reading at a time" instead of a hint.
    reply = fake_tutor(answer(asks="reading")).turn(CYCLIST, req(text, lesson="cyclist"))
    assert reply.kind == "tutor" and reply.level == 1


def test_a_correct_answer_is_never_brushed_off():
    tutor = fake_tutor(answer("correct", "Well done.", asks="off_topic"))
    assert tutor.turn(BUS_A, req("It stopped from 4 to 7 minutes, 2 km both times")).verdict == "correct"


def test_an_unknown_kind_is_treated_as_an_answer():
    tutor = fake_tutor(ValueError("invalid kind"), ValueError("invalid kind"), ValueError("invalid kind"), ValueError("invalid kind"))
    assert tutor.turn(BUS_A, req("x")).kind == "tutor"
    from app.tutor import UNCLEAR
    assert OfflineTutor().turn(BUS_A, req("What is photosynthesis?")).reply == UNCLEAR["en"] + fixed_hint(BUS_A, 1, "en")



def test_a_number_in_wrong_time_units_is_not_a_direct_lookup():
    assert quick_reply(BUS_A, "What is the distance at 4 seconds?", "en") is None
    reply = fake_tutor(answer(asks="reading")).turn(BUS_A, req("What is the distance at 4 seconds?"))
    assert "At 4 minutes" not in reply.reply


@pytest.mark.parametrize("text", ["What about four?", "Reading at 4", "at four minutes", "How about 4 minutes?"])
def test_short_spoken_lookup(text):
    reply = OfflineTutor().turn(BUS_A, req(text))
    assert reply.kind == "reading"
    assert reply.reply == "At 4 minutes the distance is 2 kilometres."


@pytest.mark.parametrize("text", ["reading at 4 seconds", "what about 4 km?", "what about speed at 4?", "at 4 and 7"])
def test_short_lookup_does_not_guess(text):
    assert quick_reply(BUS_A, text, "en") is None


def test_random_reading_uses_only_allowed_points(monkeypatch):
    lesson = BUS_A.model_copy(update={"question": Words(en="What is the distance at 4 minutes?", hi="")})
    def choose(options):
        assert 4 not in options
        assert 2 in options
        return 2
    monkeypatch.setattr("app.assistant.random.choice", choose)
    for text in ("Give me a random reading.", "any reading", "Can you read a random point?", "कोई रीडिंग बताओ"):
        assert quick_reply(lesson, text, "en") == ("reading", "At 2 minutes the distance is 1 kilometre.")
    assert quick_reply(lesson, "What about four?", "en") is None


def test_graph_cursor_matches_verified_reading_and_never_guesses(monkeypatch):
    monkeypatch.setattr("app.assistant.random.choice", lambda options: options[1])
    tutor = OfflineTutor()
    reply = tutor.turn(BUS_A, req("Give me a random reading"))
    assert reply.reading_x == 2 and "2 minutes" in reply.reply
    assert tutor.turn(BUS_A, req("Reading at zero")).reading_x == 0
    assert tutor.turn(BUS_A, req("What about 5 minutes?")).reading_x is None
    assert tutor.turn(BUS_A, req("When did it stop?")).reading_x is None
    assert fake_tutor(answer(asks="reading")).turn(BUS_A, req("at the 7 minute mark")).reading_x == 7
