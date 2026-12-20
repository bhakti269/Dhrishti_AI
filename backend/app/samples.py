"""The two built-in sample lessons, so the tutor works with them too.

They are the same tables as frontend/src/data/graphs.js (a test checks the
readings match). Being typed in by hand and checked, they count as locked.
"""

from .schemas import Bilingual, Lesson, LessonAxis, Point


def _axes() -> tuple[LessonAxis, LessonAxis]:
    x = LessonAxis(label=Bilingual(en="Time", hi="समय"), unit="minutes", min=0, max=10, tick_step=1)
    y = LessonAxis(label=Bilingual(en="Distance", hi="दूरी"), unit="km", min=0, max=4, tick_step=1)
    return x, y


def _lesson(lesson_id: str, title: Bilingual, question: Bilingual, points: list[tuple[float, float]]) -> Lesson:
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
            Bilingual(en="Distance-time graph of bus A", hi="बस A का दूरी-समय ग्राफ़"),
            Bilingual(en="When did bus A stop, and how do you know?", hi="बस A कब रुकी, और आपको कैसे पता चला?"),
            [(0, 0), (2, 1), (4, 2), (7, 2), (9, 3)],
        ),
        _lesson(
            "bus-b",
            Bilingual(en="Distance-time graph of bus B", hi="बस B का दूरी-समय ग्राफ़"),
            Bilingual(en="How did bus B move? Explain using two readings.", hi="बस B कैसे चली? दो रीडिंग से समझाइए।"),
            [(0, 0), (2, 1), (4, 2), (6, 3), (8, 4)],
        ),
    )
}
