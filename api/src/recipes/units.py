"""The units an ingredient's amount can be in."""

from typing import Literal

# Counted ones last. A plain count ("2 onions") has none.
type Unit = Literal[
    "g", "kg", "ml", "dl", "l", "tsp", "tbsp", "cup", "fl oz", "oz", "lb",
    "clove", "head", "bunch", "sprig", "stick", "slice", "tin", "jar", "pack",
    "pinch", "handful",
]  # fmt: skip

# The units a tin's or pack's size can be in.
type SizeUnit = Literal["g", "kg", "ml", "l", "oz", "lb", "fl oz"]
