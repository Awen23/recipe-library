"""The cooking plan, in `plan_recipes`: what I'm going to cook, and what I've cooked."""

from datetime import datetime
from typing import Any

import pytest
from sqlalchemy import Engine, select, update

from recipes.models import Verdict
from recipes.storage import (
    NoSuchRecipeError,
    NotOnPlanError,
    add_to_plan,
    clear_cooked,
    get_plan,
    get_recipe,
    plan_recipes,
    recipes,
    remove_from_plan,
    restore_to_plan,
    set_cooked,
    set_interest,
    set_verdict,
    videos,
)

FRIDAY = datetime(2026, 12, 11, 18, 0)
SATURDAY = datetime(2026, 12, 12, 12, 0)
SUNDAY = datetime(2026, 12, 13, 19, 0)


def recipe_id(engine: Engine, name: str) -> int:
    with engine.connect() as connection:
        found = connection.scalar(select(recipes.c.id).where(recipes.c.name == name))
    assert found is not None, name
    return found


def planned(engine: Engine) -> list[tuple[str, datetime | None]]:
    """The plan's recipes by name, with when each was cooked."""
    return [(p.summary.name, p.cooked_at) for p in get_plan(engine)]


def rows(engine: Engine) -> list[dict[str, Any]]:
    """Every row of `plan_recipes`, cleared ones too, in the order they were added."""
    with engine.connect() as connection:
        found = connection.execute(select(plan_recipes).order_by(plan_recipes.c.id))
        return [dict(row) for row in found.mappings()]


def test_the_plan_starts_empty(split: Engine) -> None:
    assert get_plan(split) == []


def test_added_recipes_are_on_the_plan_in_the_order_added(split: Engine) -> None:
    add_to_plan(split, recipe_id(split, "Raspberry oat bars"), now=FRIDAY)
    add_to_plan(split, recipe_id(split, "Overnight oats"), now=SATURDAY)

    assert planned(split) == [("Raspberry oat bars", None), ("Overnight oats", None)]


def test_a_planned_recipe_comes_with_its_summary(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    set_interest(split, oats, "want_to_cook", now=FRIDAY)

    add_to_plan(split, oats, now=SATURDAY)

    [found] = get_plan(split)
    assert (found.summary.id, found.summary.interest, found.added_at) == (
        oats,
        "want_to_cook",
        SATURDAY,
    )


def test_adding_a_recipe_already_on_the_plan_changes_nothing(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)

    add_to_plan(split, oats, now=SATURDAY)

    assert [(row["recipe_id"], row["added_at"]) for row in rows(split)] == [
        (oats, FRIDAY)
    ]


def test_adding_a_recipe_that_isnt_stored_is_refused(split: Engine) -> None:
    with pytest.raises(NoSuchRecipeError):
        add_to_plan(split, 999, now=FRIDAY)


def test_a_removed_recipe_leaves_the_plan_but_is_kept(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)

    remove_from_plan(split, oats, now=SATURDAY)

    assert get_plan(split) == []
    assert [(row["recipe_id"], row["cleared_at"]) for row in rows(split)] == [
        (oats, SATURDAY)
    ]


def test_removing_a_recipe_not_on_the_plan_changes_nothing(split: Engine) -> None:
    remove_from_plan(split, recipe_id(split, "Overnight oats"), now=FRIDAY)

    assert rows(split) == []


def test_removing_a_recipe_that_isnt_stored_is_refused(split: Engine) -> None:
    with pytest.raises(NoSuchRecipeError):
        remove_from_plan(split, 999, now=FRIDAY)


def test_a_recipe_can_be_planned_again_after_its_removed(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    remove_from_plan(split, oats, now=SATURDAY)

    add_to_plan(split, oats, now=SUNDAY)

    assert [p.added_at for p in get_plan(split)] == [SUNDAY]
    assert len(rows(split)) == 2


def test_a_planned_recipe_can_be_marked_cooked_and_back(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)

    set_cooked(split, oats, True, now=SATURDAY)
    assert planned(split) == [("Overnight oats", SATURDAY)]

    set_cooked(split, oats, False, now=SUNDAY)
    assert planned(split) == [("Overnight oats", None)]


def test_marking_a_cooked_recipe_cooked_again_keeps_when(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    set_cooked(split, oats, True, now=SATURDAY)

    set_cooked(split, oats, True, now=SUNDAY)

    assert planned(split) == [("Overnight oats", SATURDAY)]


def test_marking_a_recipe_not_on_the_plan_cooked_is_refused(split: Engine) -> None:
    with pytest.raises(NotOnPlanError):
        set_cooked(split, recipe_id(split, "Overnight oats"), True, now=FRIDAY)


def test_marking_a_recipe_that_isnt_stored_cooked_is_refused(split: Engine) -> None:
    with pytest.raises(NoSuchRecipeError):
        set_cooked(split, 999, True, now=FRIDAY)


def test_a_verdict_marks_a_planned_recipe_cooked(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)

    set_verdict(split, oats, "regularly", now=SATURDAY)

    assert planned(split) == [("Overnight oats", SATURDAY)]


def test_a_new_verdict_keeps_when_it_was_cooked(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    set_verdict(split, oats, "regularly", now=SATURDAY)

    set_verdict(split, oats, "with_changes", now=SUNDAY)

    assert planned(split) == [("Overnight oats", SATURDAY)]


def test_clearing_a_verdict_leaves_it_cooked(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    set_verdict(split, oats, "regularly", now=SATURDAY)

    set_verdict(split, oats, None, now=SUNDAY)

    assert planned(split) == [("Overnight oats", SATURDAY)]


def test_clearing_an_earlier_verdict_doesnt_mark_it_cooked(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    set_verdict(split, oats, "regularly", now=FRIDAY)
    add_to_plan(split, oats, now=SATURDAY)

    set_verdict(split, oats, None, now=SUNDAY)

    assert planned(split) == [("Overnight oats", None)]


def test_a_verdict_leaves_earlier_plans_as_they_were(split: Engine) -> None:
    """Planned, removed uncooked, then planned again and cooked."""
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    remove_from_plan(split, oats, now=FRIDAY)
    add_to_plan(split, oats, now=SATURDAY)

    set_verdict(split, oats, "regularly", now=SUNDAY)

    assert [row["cooked_at"] for row in rows(split)] == [None, SUNDAY]


def test_a_verdict_doesnt_put_a_recipe_on_the_plan(split: Engine) -> None:
    set_verdict(split, recipe_id(split, "Overnight oats"), "regularly", now=FRIDAY)

    assert rows(split) == []


def test_a_verdict_given_before_planning_doesnt_count(split: Engine) -> None:
    """Cooked before, so it needs marking cooked again this time."""
    oats = recipe_id(split, "Overnight oats")
    set_verdict(split, oats, "regularly", now=FRIDAY)

    add_to_plan(split, oats, now=SATURDAY)

    assert planned(split) == [("Overnight oats", None)]


def test_clearing_cooked_takes_only_cooked_recipes_off(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    bars = recipe_id(split, "Raspberry oat bars")
    add_to_plan(split, oats, now=FRIDAY)
    add_to_plan(split, bars, now=FRIDAY)
    set_cooked(split, oats, True, now=SATURDAY)

    clear_cooked(split, now=SUNDAY)

    assert planned(split) == [("Raspberry oat bars", None)]
    assert [(row["recipe_id"], row["cleared_at"]) for row in rows(split)] == [
        (oats, SUNDAY),
        (bars, None),
    ]


def test_a_recipe_stays_planned_after_its_video_leaves_the_playlist(
    split: Engine,
) -> None:
    """I still mean to cook it, so it isn't hidden as it is in the library."""
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    with split.begin() as connection:
        video = connection.scalar(
            select(recipes.c.video_id).where(recipes.c.id == oats)
        )
        connection.execute(
            update(videos).where(videos.c.id == video).values(removed_at=SATURDAY)
        )

    assert planned(split) == [("Overnight oats", None)]


def verdict(engine: Engine, name: str) -> str | None:
    return get_recipe(engine, recipe_id(engine, name)).summary.verdict


@pytest.mark.parametrize("before", ["with_changes", None])
def test_a_recipe_not_cooked_after_all_gets_its_verdict_back(
    split: Engine, before: Verdict | None
) -> None:
    oats = recipe_id(split, "Overnight oats")
    set_verdict(split, oats, before, now=FRIDAY)
    add_to_plan(split, oats, now=FRIDAY)
    set_verdict(split, oats, "regularly", now=SATURDAY)
    set_verdict(split, oats, "not_again", now=SATURDAY)

    set_cooked(split, oats, False, now=SUNDAY)

    assert planned(split) == [("Overnight oats", None)]
    assert verdict(split, "Overnight oats") == before


def test_a_recipe_never_cooked_keeps_its_verdict(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    set_verdict(split, oats, "regularly", now=FRIDAY)
    add_to_plan(split, oats, now=FRIDAY)

    set_cooked(split, oats, False, now=SUNDAY)

    assert verdict(split, "Overnight oats") == "regularly"


def test_a_cooked_recipe_can_be_planned_again(split: Engine) -> None:
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    set_cooked(split, oats, True, now=SATURDAY)

    add_to_plan(split, oats, now=SUNDAY)

    assert planned(split) == [("Overnight oats", None)]
    assert [(row["cooked_at"], row["cleared_at"]) for row in rows(split)] == [
        (SATURDAY, SUNDAY),
        (None, None),
    ]


def test_taking_a_recipe_off_can_be_undone(split: Engine) -> None:
    """The same row comes back, so it's still shopped for if it was."""
    oats = recipe_id(split, "Overnight oats")
    add_to_plan(split, oats, now=FRIDAY)
    before = rows(split)
    remove_from_plan(split, oats, now=SATURDAY)

    restore_to_plan(split, oats)
    restore_to_plan(split, oats)

    assert rows(split) == before


def test_a_recipe_never_planned_cant_be_restored(split: Engine) -> None:
    with pytest.raises(NotOnPlanError):
        restore_to_plan(split, recipe_id(split, "Overnight oats"))
