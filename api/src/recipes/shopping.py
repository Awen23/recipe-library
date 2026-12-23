"""Works out the shopping list from the planned recipes' ingredients: one line per
ingredient, with its amounts added up."""

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import Engine

from recipes import storage
from recipes.models import (
    OwnItem,
    RecipeName,
    RecipeUse,
    ShoppingItem,
    ShoppingLine,
    ShoppingList,
)
from recipes.units import KINDS, number_text, unit_text

_PACKED = {"tin", "jar", "pack"}


def current_list(engine: Engine) -> ShoppingList:
    """The shopping list: what the planned recipes not yet shopped for or cooked
    need, and what I've added."""
    every, without = storage.recipes_to_shop_for(engine)
    return shopping_list(
        storage.shopping_lines(engine),
        storage.get_ticks(engine),
        storage.get_own_items(engine),
        every,
        without,
    )


def done_shopping(
    engine: Engine, *, keep: bool, now: datetime | None = None
) -> datetime:
    """Finish the shop. With `keep`, what isn't ticked stays for next time, apart from
    optional ingredients. Returns when, to undo it by."""
    left = [
        (item.name, item.amount)
        for item in current_list(engine).items
        if not item.ticked and not item.optional
    ]
    return storage.done_shopping(engine, left if keep else None, now=now)


@dataclass
class _Total:
    low: float = 0
    high: float = 0


def shopping_list(
    lines: Sequence[ShoppingLine],
    ticks: Mapping[int, datetime],
    own_items: Iterable[OwnItem],
    recipes: list[RecipeName],
    without_ingredients: list[RecipeName],
) -> ShoppingList:
    """The list, by name. `ticks` is when each was ticked. A tick counts only if it's
    later than every recipe that uses its ingredient was planned: planning another
    one unticks it."""
    by_ingredient: dict[int, list[ShoppingLine]] = defaultdict(list)
    for line in lines:
        by_ingredient[line.ingredient_id].append(line)
    items = []
    for ingredient_id, used in by_ingredient.items():
        needed = [line for line in used if not line.optional] or used
        ticked_at = ticks.get(ingredient_id)
        latest = max(line.added_at for line in used)
        items.append(
            ShoppingItem(
                ingredient_id=ingredient_id,
                name=used[0].name,
                amount=added_up(needed),
                optional=all(line.optional for line in used),
                ticked=ticked_at is not None and ticked_at > latest,
                recipes=_uses(used),
                merged=sorted({line.read_as for line in used} - {used[0].name}),
            )
        )
    items.sort(key=lambda item: item.name.lower())
    own = sorted(own_items, key=lambda item: item.name.lower())
    return ShoppingList(items, own, recipes, without_ingredients)


def added_up(lines: Iterable[ShoppingLine]) -> str:
    """The lines' amounts added up, as "7 cloves" or "1 tin (400 g) + 200 g". Units
    of a kind add up together; tins, jars and packs add up by their size. Blank when
    no line gives an amount."""
    totals: dict[tuple[str | None, float | None, str | None], _Total] = {}
    for line in lines:
        if line.amount is None:
            continue
        unit: str | None = line.unit
        factor = 1.0
        size, size_unit = None, None
        if unit in KINDS:
            unit, factor = KINDS[unit]
        elif unit in _PACKED:
            size, size_unit = line.size, line.size_unit
        total = totals.setdefault((unit, size, size_unit), _Total())
        total.low += line.amount * factor
        total.high += (line.max_amount or line.amount) * factor
    return " + ".join(
        _written(total, unit, size, size_unit)
        for (unit, size, size_unit), total in totals.items()
    )


def _written(
    total: _Total, unit: str | None, size: float | None, size_unit: str | None
) -> str:
    low, high = total.low, total.high
    if unit in ("g", "ml") and low >= 1000:
        unit, low, high = ("kg" if unit == "g" else "l"), low / 1000, high / 1000
    elif unit == "tsp" and low >= 3:
        unit, low, high = "tbsp", low / 3, high / 3
    number = number_text(low)
    if high > low:
        number += f"–{number_text(high)}"
    plural = high > 1
    words = number if unit is None else f"{number} {unit_text(unit, plural)}"
    if size is not None and size_unit is not None:
        words += f" ({number_text(size)} {size_unit})"
    return words


def _uses(lines: Sequence[ShoppingLine]) -> list[RecipeUse]:
    """Each recipe's own amount, in the order they were planned."""
    by_recipe: dict[int, list[ShoppingLine]] = defaultdict(list)
    for line in lines:
        by_recipe[line.recipe_id].append(line)
    return [
        RecipeUse(recipe_id, used[0].recipe_name, added_up(used))
        for recipe_id, used in by_recipe.items()
    ]
