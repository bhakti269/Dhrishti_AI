from app.extractors import MockExtractor
from app.schemas import Axis, GraphTable, Point
from app.validation import normalize_table, normalize_unit, tilt_flag, validate_table


def bus_a() -> GraphTable:
    return MockExtractor().extract(b"")[0]


def with_points(points: list[tuple[float, float]]) -> GraphTable:
    table = bus_a()
    table.points = [Point(x=x, y=y) for x, y in points]
    return table


def test_bus_a_passes_cleanly():
    assert validate_table(bus_a()) == ([], [])


def test_off_grid_value_is_flagged_not_blocked():
    # The research pack's example: the model misreads 2 km as 2.5 km.
    problems, warnings = validate_table(with_points([(0, 0), (4, 2), (7, 2.5), (9, 3)]))
    assert problems == []
    assert len(warnings) == 1
    assert warnings[0].point == 3
    assert "2.5" in warnings[0].message


def test_value_outside_axis_is_a_problem():
    problems, _ = validate_table(with_points([(0, 0), (2, 9)]))
    assert any("outside the y axis" in p for p in problems)


def test_time_going_backwards_is_a_problem():
    problems, _ = validate_table(with_points([(4, 2), (2, 1)]))
    assert any("must be larger" in p for p in problems)


def test_missing_unit_and_bad_axis_are_problems():
    table = bus_a()
    table.y_axis = Axis(label="Distance", unit="", min=4, max=0, tick_step=0)
    problems, _ = validate_table(table)
    assert "The y axis has no unit." in problems
    assert "The y axis tick step must be positive." in problems
    assert "The y axis minimum must be smaller than its maximum." in problems


def test_missing_title_is_a_problem():
    # students pick a graph by its title, so an untitled one cannot be found
    table = bus_a().model_copy(update={"title": "  "})
    problems, _ = validate_table(table)
    assert "The graph has no title." in problems


def test_one_reading_is_not_enough():
    problems, _ = validate_table(with_points([(0, 0)]))
    assert "The table needs at least two readings." in problems


def test_model_doubt_becomes_a_warning():
    table = bus_a()
    table.confidence_notes = "The point at 7 minutes is partly covered."
    _, warnings = validate_table(table)
    assert warnings[-1].point is None
    assert "partly covered" in warnings[-1].message


def test_units_are_normalized_for_the_sound_player():
    assert normalize_unit("min") == "minutes"
    assert normalize_unit("(km)") == "km"
    assert normalize_unit("Kilometres") == "km"
    assert normalize_unit("m/s") == "m/s"  # unknown units are kept as they are


def test_points_are_sorted_left_to_right():
    table = with_points([(4, 2), (0, 0), (2, 1)])
    assert [p.x for p in normalize_table(table).points] == [0, 2, 4]


def test_off_grid_value_gets_a_grid_suggestion():
    # What Gemini read from the tilted sample photo: 236 instead of 250, step 50.
    table = bus_a()
    table.y_axis = Axis(label="Distance", unit="m", min=0, max=300, tick_step=50)
    table.points = [Point(x=0, y=0), Point(x=2, y=142), Point(x=4, y=236)]
    _, warnings = validate_table(table)
    assert [(w.point, w.axis, w.suggestion) for w in warnings] == [(2, "y", 150), (3, "y", 250)]
    assert "nearest: 150" in warnings[0].message


def test_suggestions_never_change_the_table():
    table = with_points([(0, 0), (4, 2.4)])
    validate_table(table)
    assert table.points[1].y == 2.4


def test_tilt_warning_only_when_the_photo_was_turned():
    assert tilt_flag(0.0) is None
    flag = tilt_flag(-2.5)
    assert flag.point is None
    assert "tilted by 2.5 degrees" in flag.message


def test_halfway_value_gets_no_suggestion():
    # 1.5 km between the 1 and 2 km lines is a real value; don't push it either way.
    _, warnings = validate_table(with_points([(0, 0), (2, 1.5), (4, 3)]))
    assert len(warnings) == 1
    assert warnings[0].suggestion is None
    assert "halfway between grid lines 1 and 2" in warnings[0].message


def test_nearest_rounds_the_same_way_everywhere():
    table = bus_a()
    table.y_axis = Axis(label="Distance", unit="km", min=0, max=12, tick_step=2)
    table.points = [Point(x=0, y=0.6), Point(x=2, y=3.4), Point(x=4, y=4.7)]
    _, warnings = validate_table(table)
    assert [w.suggestion for w in warnings] == [0, 4, 4]
