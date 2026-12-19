"""The units an ingredient's amount can be in, and how they add up and are written."""

from typing import Literal

# Counted ones last. A plain count ("2 onions") has none.
type Unit = Literal[
    "g", "kg", "ml", "dl", "l", "tsp", "tbsp", "cup", "fl oz", "oz", "lb",
    "clove", "head", "bunch", "sprig", "stick", "slice", "tin", "jar", "pack",
    "pinch", "handful",
]  # fmt: skip

# The units a tin's or pack's size can be in.
type SizeUnit = Literal["g", "kg", "ml", "l", "oz", "lb", "fl oz"]

# Units that add up with others of their kind, as (the kind's unit, how many of it
# one is). A UK tablespoon is 15 ml, three teaspoons. Cups aren't here: a recipe's cup
# may be US, metric or imperial, so cups only add up with cups.
KINDS: dict[str, tuple[str, float]] = {
    "g": ("g", 1),
    "kg": ("g", 1000),
    "oz": ("g", 28.35),
    "lb": ("g", 453.6),
    "ml": ("ml", 1),
    "dl": ("ml", 100),
    "l": ("ml", 1000),
    "fl oz": ("ml", 29.57),
    "tsp": ("tsp", 1),
    "tbsp": ("tsp", 3),
}

# Units that count things: one of them when a line gives no number ("a pinch of
# salt"), and written with an "s" when there's more than one.
COUNTED = {
    "tin", "jar", "pack", "pinch", "handful", "bunch", "head", "sprig", "stick",
    "slice", "clove",
}  # fmt: skip
_PLURALS = {"bunch": "bunches", "pinch": "pinches"}
_FRACTIONS = {0.25: "¼", 1 / 3: "⅓", 0.5: "½", 2 / 3: "⅔", 0.75: "¾"}


def number_text(number: float) -> str:
    """`number` as a recipe writes it: "1½", "⅓", "2", "2.4"."""
    whole = int(number)
    part = number - whole
    for value, sign in _FRACTIONS.items():
        if abs(part - value) < 0.02:
            return f"{whole or ''}{sign}"
    return f"{round(number, 1 if number < 10 else 0):g}"


def unit_text(unit: str | None, plural: bool) -> str:
    """`unit` as it follows a number: "g", "clove", "cloves", "bunches"."""
    if unit is None:
        return ""
    if plural and unit in _PLURALS:
        return _PLURALS[unit]
    if plural and (unit in COUNTED or unit == "cup"):
        return unit + "s"
    return unit
