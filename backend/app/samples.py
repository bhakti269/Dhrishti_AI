"""The two built-in sample lessons, so the tutor works with them too.

They are the same tables as frontend/src/data/graphs.js (a test checks the
readings match). Being typed in by hand and checked, they count as locked.
"""

from .schemas import Lesson, LessonAxis, Point, Words


def _axes() -> tuple[LessonAxis, LessonAxis]:
    x = LessonAxis(label=Words(en="Time", hi="समय", kn="ಸಮಯ"), unit="minutes", min=0, max=10, tick_step=1)
    y = LessonAxis(label=Words(en="Distance", hi="दूरी", kn="ದೂರ"), unit="km", min=0, max=4, tick_step=1)
    return x, y


def _lesson(lesson_id: str, title: Words, question: Words, points: list[tuple[float, float]]) -> Lesson:
    x, y = _axes()
    return Lesson(
        id=lesson_id,
        title=title,
        question=question,
        x_axis=x,
        y_axis=y,
        points=[Point(x=a, y=b) for a, b in points],
        status="LOCKED",
    )


SAMPLE_LESSONS = {
    lesson.id: lesson
    for lesson in (
        _lesson(
            "bus-a",
            Words(en="Distance-time graph of bus A", hi="बस A का दूरी-समय ग्राफ़", kn="ಬಸ್ A ಯ ದೂರ-ಸಮಯ ಗ್ರಾಫ್"),
            Words(
                en="When did bus A stop, and how do you know?",
                hi="बस A कब रुकी, और आपको कैसे पता चला?",
                kn="ಬಸ್ A ಯಾವಾಗ ನಿಂತಿತು, ಮತ್ತು ಅದು ನಿಮಗೆ ಹೇಗೆ ತಿಳಿಯಿತು?",
            ),
            [(0, 0), (2, 1), (4, 2), (7, 2), (9, 3)],
        ),
        _lesson(
            "bus-b",
            Words(en="Distance-time graph of bus B", hi="बस B का दूरी-समय ग्राफ़", kn="ಬಸ್ B ಯ ದೂರ-ಸಮಯ ಗ್ರಾಫ್"),
            Words(
                en="How did bus B move? Explain using two readings.",
                hi="बस B कैसे चली? दो रीडिंग से समझाइए।",
                kn="ಬಸ್ B ಹೇಗೆ ಚಲಿಸಿತು? ಎರಡು ರೀಡಿಂಗ್ ಬಳಸಿ ವಿವರಿಸಿ.",
            ),
            [(0, 0), (2, 1), (4, 2), (6, 3), (8, 4)],
        ),
    )
}
