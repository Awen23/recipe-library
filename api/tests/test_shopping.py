"""The shopping list, from the recipes on the plan and Claude's real readings of
their ingredient lines."""

from datetime import datetime

import pytest
from sqlalchemy import Engine, select

from recipes.ai import Claude
from recipes.building import read_ingredients
from recipes.hand_written import read_lines
from recipes.models import Line, ShoppingItem, ShoppingLine
from recipes.shopping import (
    added_up,
    current_list,
    done_shopping,
    shopping_list,
)
from recipes.storage import (
    NoSuchIngredientError,
    NoSuchItemError,
    add_own_item,
    add_to_plan,
    get_plan,
    get_ticks,
    merge_ingredient,
    recipes,
    remove_own_item,
    remove_tick,
    set_cooked,
    set_tick,
    tick_own_item,
    undo_done_shopping,
    unmerge_ingredients,
    write_ingredients,
)
from recipes.units import SizeUnit, Unit

from fakes import FakeClaudeApi

FRIDAY = datetime(2026, 12, 11, 18, 0)
SATURDAY = datetime(2026, 12, 12, 12, 0)
SUNDAY = datetime(2026, 12, 13, 19, 0)
STEW = "Peanut sweet potato stew"
LASAGNE = "Hearty vegan lasagne"
BURGERS = "Tofu burger patties"


@pytest.fixture
def read(filled: Engine) -> Engine:
    with Claude("test-key", transport=FakeClaudeApi().transport) as claude:
        read_ingredients(filled, claude)
    return filled


def recipe_id(engine: Engine, name: str) -> int:
    with engine.connect() as connection:
        found = connection.scalar(select(recipes.c.id).where(recipes.c.name == name))
    assert found is not None, name
    return found


def plan(engine: Engine, *names: str, now: datetime = FRIDAY) -> None:
    for name in names:
        add_to_plan(engine, recipe_id(engine, name), now=now)


def write(engine: Engine, recipe: int, *texts: str) -> None:
    lines = [Line(text) for text in texts]
    write_ingredients(engine, recipe, lines, read_lines(lines))


def item(engine: Engine, name: str) -> ShoppingItem:
    found = [i for i in current_list(engine).items if i.name == name]
    assert len(found) == 1, name
    return found[0]


def names(engine: Engine) -> list[str]:
    return [i.name for i in current_list(engine).items]


def test_the_list_starts_empty(read: Engine) -> None:
    shopping = current_list(read)

    assert (shopping.items, shopping.recipes) == ([], [])


def test_an_ingredient_shared_by_recipes_is_added_up(read: Engine) -> None:
    plan(read, STEW, BURGERS, LASAGNE)

    garlic = item(read, "Garlic")

    # 6 cloves, 1-2 cloves and 3 cloves.
    assert garlic.amount == "10–11 cloves"
    assert [(use.name, use.amount) for use in garlic.recipes] == [
        (STEW, "6 cloves"),
        (BURGERS, "1–2 cloves"),
        (LASAGNE, "3 cloves"),
    ]


def test_tins_add_up_by_their_size(read: Engine) -> None:
    plan(read, "Vegan brownies made with black beans", "Tofu enchiladas")

    assert item(read, "Black beans").amount == "1 tin (15 oz) + 1 tin (400 g)"


def test_the_list_is_by_name_and_says_which_recipes_it_is_for(read: Engine) -> None:
    plan(read, LASAGNE, STEW)

    shopping = current_list(read)

    assert names(read) == sorted(names(read), key=str.lower)
    assert [r.name for r in shopping.recipes] == [LASAGNE, STEW]
    assert shopping.without_ingredients == []


def test_a_recipe_with_no_ingredients_read_is_named(read: Engine) -> None:
    """The one fixture recipe with no ingredient lines."""
    with read.connect() as connection:
        bare = connection.scalar(
            select(recipes.c.name).where(recipes.c.ingredients.is_(None))
        )
    assert bare is not None
    plan(read, bare)

    shopping = current_list(read)

    assert [r.name for r in shopping.without_ingredients] == [bare]
    assert shopping.items == []


def test_a_cooked_recipe_leaves_the_list(read: Engine) -> None:
    plan(read, STEW, LASAGNE)

    set_cooked(read, recipe_id(read, STEW), True, now=SATURDAY)

    assert item(read, "Garlic").amount == "3 cloves"


def test_a_tick_is_kept(read: Engine) -> None:
    plan(read, STEW)
    garlic = item(read, "Garlic").ingredient_id

    set_tick(read, garlic, now=SATURDAY)

    assert item(read, "Garlic").ticked
    remove_tick(read, garlic)
    assert not item(read, "Garlic").ticked


def test_planning_another_recipe_that_uses_a_ticked_ingredient_unticks_it(
    read: Engine,
) -> None:
    plan(read, STEW)
    set_tick(read, item(read, "Garlic").ingredient_id, now=SATURDAY)
    set_tick(read, item(read, "Chickpeas").ingredient_id, now=SATURDAY)

    plan(read, LASAGNE, now=SUNDAY)

    assert not item(read, "Garlic").ticked  # the lasagne needs 3 more cloves
    assert item(read, "Chickpeas").ticked


def test_done_shopping_starts_the_next_list(read: Engine) -> None:
    plan(read, STEW)
    set_tick(read, item(read, "Garlic").ingredient_id, now=SATURDAY)

    done_shopping(read, keep=False, now=SATURDAY)
    plan(read, LASAGNE, now=SUNDAY)

    assert [r.name for r in current_list(read).recipes] == [LASAGNE]
    assert item(read, "Garlic").amount == "3 cloves"
    assert get_ticks(read) == {}
    shopped = {p.summary.name: p.shopped_at for p in get_plan(read)}
    assert shopped == {STEW: SATURDAY, LASAGNE: None}


def test_renaming_merges_into_the_ingredient_with_that_name(read: Engine) -> None:
    plan(read, STEW, LASAGNE)
    fire_roasted = item(read, "Fire roasted tomatoes").ingredient_id

    shown = merge_ingredient(read, fire_roasted, "crushed tomatoes")

    tomatoes = item(read, "Crushed tomatoes")
    assert tomatoes.ingredient_id == shown
    assert tomatoes.amount == "1 tin (14 oz) + 1 tin (400 g)"
    assert tomatoes.merged == ["Fire roasted tomatoes"]
    assert "Fire roasted tomatoes" not in names(read)


def test_renaming_to_a_new_name_makes_it(read: Engine) -> None:
    plan(read, STEW)

    merge_ingredient(read, item(read, "Garlic").ingredient_id, "Garlic cloves")

    assert item(read, "Garlic cloves").amount == "6 cloves"
    assert "Garlic" not in names(read)


def test_a_merge_follows_the_ingredient_it_was_merged_into(read: Engine) -> None:
    plan(read, STEW, LASAGNE)
    crushed = item(read, "Crushed tomatoes").ingredient_id
    merge_ingredient(
        read, item(read, "Fire roasted tomatoes").ingredient_id, "Crushed tomatoes"
    )

    merge_ingredient(read, crushed, "Tinned tomatoes")

    assert item(read, "Tinned tomatoes").amount == "1 tin (14 oz) + 1 tin (400 g)"


def test_a_ticked_ingredient_keeps_its_tick_when_merged(read: Engine) -> None:
    plan(read, STEW)
    set_tick(read, item(read, "Garlic").ingredient_id, now=SATURDAY)

    merge_ingredient(read, item(read, "Garlic").ingredient_id, "Garlic cloves")

    assert item(read, "Garlic cloves").ticked


def test_merges_can_be_undone(read: Engine) -> None:
    plan(read, STEW, LASAGNE)
    fire_roasted = item(read, "Fire roasted tomatoes").ingredient_id
    shown = merge_ingredient(read, fire_roasted, "Crushed tomatoes")

    unmerge_ingredients(read, shown)

    assert {"Fire roasted tomatoes", "Crushed tomatoes"} <= set(names(read))


def test_renaming_back_to_a_name_merged_into_it_swaps_them(read: Engine) -> None:
    plan(read, STEW)
    garlic = item(read, "Garlic").ingredient_id
    cloves = merge_ingredient(read, garlic, "Garlic cloves")

    merge_ingredient(read, cloves, "Garlic")

    assert item(read, "Garlic").merged == []
    assert "Garlic cloves" not in names(read)


@pytest.mark.parametrize("both", [True, False])
def test_a_merge_is_ticked_only_if_both_were(read: Engine, both: bool) -> None:
    plan(read, STEW, LASAGNE)
    fire_roasted = item(read, "Fire roasted tomatoes").ingredient_id
    set_tick(read, fire_roasted, now=SUNDAY)
    if both:
        set_tick(read, item(read, "Crushed tomatoes").ingredient_id, now=SATURDAY)

    shown = merge_ingredient(read, fire_roasted, "Crushed tomatoes")
    assert item(read, "Crushed tomatoes").ticked is both

    unmerge_ingredients(read, shown)
    assert item(read, "Crushed tomatoes").ticked is both
    assert item(read, "Fire roasted tomatoes").ticked is both


def test_done_shopping_includes_a_cooked_recipe(read: Engine) -> None:
    """So it doesn't come back to shop for if it's marked not cooked after all."""
    plan(read, STEW)
    stew = recipe_id(read, STEW)
    set_cooked(read, stew, True, now=SATURDAY)

    done_shopping(read, keep=False, now=SATURDAY)
    set_cooked(read, stew, False)

    assert current_list(read).recipes == []


def own(engine: Engine) -> list[tuple[str, str, bool]]:
    """What I've added, or kept: its name, its amount and whether it was kept."""
    return [(i.name, i.amount, i.kept) for i in current_list(engine).own_items]


def test_anything_can_be_added_as_typed_with_nothing_planned(read: Engine) -> None:
    add_own_item(read, "milk", now=FRIDAY)
    add_own_item(read, "bin bags", now=FRIDAY)

    assert own(read) == [("bin bags", "", False), ("milk", "", False)]


def test_what_i_add_can_be_ticked_and_removed(read: Engine) -> None:
    add_own_item(read, "milk", now=FRIDAY)
    [milk] = current_list(read).own_items

    tick_own_item(read, milk.id, True)
    assert current_list(read).own_items[0].ticked
    tick_own_item(read, milk.id, False)
    assert not current_list(read).own_items[0].ticked
    remove_own_item(read, milk.id)
    assert own(read) == []
    with pytest.raises(NoSuchItemError):
        tick_own_item(read, milk.id, True)


def test_done_shopping_can_keep_what_isnt_ticked(read: Engine) -> None:
    """Ticked ones, and optional ones, are dropped."""
    plan(read, STEW)
    add_own_item(read, "milk", now=FRIDAY)
    add_own_item(read, "bin bags", now=FRIDAY)
    for needed in current_list(read).items:
        if needed.name != "Garlic" and not needed.optional:
            set_tick(read, needed.ingredient_id, now=SATURDAY)
    tick_own_item(read, current_list(read).own_items[0].id, True, now=SATURDAY)

    done_shopping(read, keep=True, now=SATURDAY)

    assert current_list(read).items == []
    assert own(read) == [("Garlic", "6 cloves", True), ("milk", "", True)]


def test_done_shopping_can_drop_what_isnt_ticked(read: Engine) -> None:
    plan(read, STEW)
    add_own_item(read, "milk", now=FRIDAY)

    done_shopping(read, keep=False, now=SATURDAY)

    assert (names(read), own(read)) == ([], [])


@pytest.mark.parametrize("keep", [True, False])
def test_undoing_done_shopping_brings_back_the_list_and_its_ticks(
    read: Engine, keep: bool
) -> None:
    plan(read, STEW)
    add_own_item(read, "milk", now=FRIDAY)
    add_own_item(read, "bin bags", now=FRIDAY)
    set_tick(read, item(read, "Garlic").ingredient_id, now=SATURDAY)
    tick_own_item(read, current_list(read).own_items[0].id, True, now=SATURDAY)
    before = current_list(read)

    undo_done_shopping(read, done_shopping(read, keep=keep, now=SUNDAY))

    assert current_list(read) == before


@pytest.mark.parametrize("plan_more", [True, False])
def test_undoing_done_shopping_leaves_the_shop_before_it(
    read: Engine, plan_more: bool
) -> None:
    """Sent twice too, and with nothing on the list but what was kept before."""
    plan(read, STEW)
    done_shopping(read, keep=True, now=FRIDAY)
    if plan_more:
        plan(read, LASAGNE, now=SATURDAY)
    before = current_list(read)

    done_at = done_shopping(read, keep=True, now=SUNDAY)
    undo_done_shopping(read, done_at)
    undo_done_shopping(read, done_at)

    assert current_list(read) == before


def test_a_recipe_without_ingredients_stays_to_shop_for(read: Engine) -> None:
    """Nothing of it was on the list, so its list can still be written."""
    plan(read, STEW, "Spicy seitan sausage")

    done_shopping(read, keep=False, now=SATURDAY)

    left = current_list(read).without_ingredients
    assert [r.name for r in left] == ["Spicy seitan sausage"]


def test_writing_ingredients_unticks_only_what_it_changes(read: Engine) -> None:
    sausage = recipe_id(read, "Spicy seitan sausage")
    plan(read, STEW, "Spicy seitan sausage")
    write(read, sausage, "1 garlic clove", "2 leeks")
    set_tick(read, item(read, "Garlic").ingredient_id, now=SATURDAY)
    set_tick(read, item(read, "Leeks").ingredient_id, now=SATURDAY)

    write(read, sausage, "9 garlic cloves", "2 leeks", "salt")

    assert not item(read, "Garlic").ticked
    assert item(read, "Leeks").ticked


def test_writing_ingredients_unticks_what_they_are_merged_into(read: Engine) -> None:
    sausage = recipe_id(read, "Spicy seitan sausage")
    plan(read, STEW, "Spicy seitan sausage")
    shown = merge_ingredient(read, item(read, "Garlic").ingredient_id, "Garlic cloves")
    set_tick(read, shown, now=SATURDAY)

    write(read, sausage, "1 garlic clove")

    assert not item(read, "Garlic cloves").ticked


def test_writing_ingredients_unticks_nothing_for_an_unplanned_recipe(
    read: Engine,
) -> None:
    plan(read, STEW)
    set_tick(read, item(read, "Garlic").ingredient_id, now=SATURDAY)

    write(read, recipe_id(read, "Spicy seitan sausage"), "1 garlic clove")

    assert item(read, "Garlic").ticked


def test_writing_a_singular_uses_the_plural_already_known(read: Engine) -> None:
    sausage = recipe_id(read, "Spicy seitan sausage")
    write(read, sausage, "2 leeks")

    write(read, sausage, "1 leek")
    plan(read, "Spicy seitan sausage")

    assert item(read, "Leeks").amount == "1"


def test_an_optional_ingredient_another_recipe_needs_counts_only_the_need() -> None:
    """Not from the data: the same thing optional in one recipe, needed in
    another."""
    needed = line(2)
    extra = ShoppingLine(**{**needed.__dict__, "recipe_id": 2, "optional": True})

    [shown] = shopping_list([needed, extra], {}, [], [], []).items

    assert (shown.amount, shown.optional) == ("2", False)
    assert [use.amount for use in shown.recipes] == ["2", "2"]


def test_an_ingredient_only_optional_recipes_use_is_optional() -> None:
    """Not from the data."""
    extra = ShoppingLine(**{**line(1).__dict__, "optional": True})

    [shown] = shopping_list([extra], {}, [], [], []).items

    assert (shown.amount, shown.optional) == ("1", True)


def test_an_unknown_ingredient_is_refused(read: Engine) -> None:
    with pytest.raises(NoSuchIngredientError):
        set_tick(read, 9999)
    with pytest.raises(NoSuchIngredientError):
        merge_ingredient(read, 9999, "Garlic")


def line(
    amount: float | None,
    unit: Unit | None = None,
    *,
    top: float | None = None,
    size: float | None = None,
    size_unit: SizeUnit | None = None,
) -> ShoppingLine:
    """Not from the data: one recipe's line, for adding up."""
    return ShoppingLine(
        1,
        "A recipe",
        FRIDAY,
        1,
        "Thing",
        "Thing",
        amount,
        top,
        unit,
        size,
        size_unit,
        False,
    )


@pytest.mark.parametrize(
    ("lines", "written"),
    [
        ([line(2), line(1)], "3"),
        ([line(1, "tsp"), line(1, "tbsp")], "1⅓ tbsp"),
        ([line(1, "tsp"), line(0.5, "tsp")], "1½ tsp"),
        ([line(600, "g"), line(0.5, "kg")], "1.1 kg"),
        ([line(1, "dl"), line(50, "ml")], "150 ml"),
        ([line(2, "cup"), line(100, "ml")], "2 cups + 100 ml"),
        ([line(2, "tbsp", top=3)], "2–3 tbsp"),
        ([line(1, "bunch"), line(1, "bunch")], "2 bunches"),
        ([line(1, "lb")], "454 g"),
        (
            [line(1, "tin", size=400, size_unit="g"), line(1, "tin")],
            "1 tin (400 g) + 1 tin",
        ),
        ([line(None), line(None, "tsp")], ""),
        ([line(None), line(2)], "2"),
    ],
)
def test_amounts_are_added_up(lines: list[ShoppingLine], written: str) -> None:
    assert added_up(lines) == written
