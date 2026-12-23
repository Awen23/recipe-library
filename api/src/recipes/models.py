"""The types the app passes between its parts. They hold no database or web code:
`storage` fills them from the database, and `details` and `building` work with them
to work out recipes.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from recipes.ai import VideoText
from recipes.recipe_data import PageRecipe
from recipes.units import SizeUnit, Unit

# How interested I am in a recipe before I've cooked it. "Not for me" hides it from
# the library.
type Interest = Literal["want_to_cook", "curious", "not_for_me"]

# What I thought after cooking a recipe: how often I'd make it again, best first.
# "with_changes" means again, but not as written.
type Verdict = Literal[
    "regularly", "once_in_a_while", "special_occasion", "with_changes", "not_again"
]

# Where a recipe's ingredients and method were found.
type Source = Literal["link", "description", "comment"]

# What a list of recipes can be sorted by.
type Sort = Literal["added", "name", "interest", "verdict"]


@dataclass(frozen=True)
class Ratings:
    """A recipe's ratings, as I set them by hand. `updated_at` is UTC."""

    interest: Interest | None
    verdict: Verdict | None
    notes: str | None  # what wasn't great, or what to change
    starred: bool  # to make next
    updated_at: datetime


@dataclass(frozen=True)
class RecipeSummary:
    """A recipe as a list shows it, without its written recipe."""

    id: int
    name: str
    video_id: str
    video_title: str
    channel: str
    thumbnail_url: str
    embeddable: bool  # whether the creator lets other sites play it
    start_seconds: int | None  # None when it isn't known
    recipes_in_video: int  # this one included
    interest: Interest | None
    verdict: Verdict | None
    starred: bool  # to make next
    notes: str | None  # my own notes on it
    has_ingredients: bool


@dataclass(frozen=True)
class PlannedRecipe:
    """A recipe on the cooking plan. Times are UTC."""

    summary: RecipeSummary
    added_at: datetime
    cooked_at: datetime | None  # None until I've cooked it since adding it
    shopped_at: datetime | None  # None while it's to shop for


@dataclass(frozen=True)
class InterestCount:
    interest: Interest
    count: int


@dataclass(frozen=True)
class VerdictCount:
    verdict: Verdict
    count: int


# A Short (3 minutes or less), or a longer video.
type VideoKind = Literal["short", "long"]


@dataclass(frozen=True)
class ChannelStats:
    channel: str
    videos: int  # in the playlist
    cooked: int  # recipes cooked


@dataclass(frozen=True)
class MonthCount:
    month: str  # "2026-03"
    videos: int  # added to the playlist


@dataclass(frozen=True)
class KindStats:
    kind: VideoKind
    counted: int  # recipes I mean to cook
    cooked: int


@dataclass(frozen=True)
class CountedRecipe:
    id: int
    name: str
    verdict: Verdict | None


@dataclass(frozen=True)
class TopVideo:
    """A video, with the recipes in it I mean to cook."""

    id: str
    title: str
    channel: str
    thumbnail_url: str
    recipes: list[CountedRecipe]  # in video order


@dataclass(frozen=True)
class LibraryStats:
    """Counts over the playlist. Apart from `recipes`, "not for me" recipes count
    only under their interest, as the library's filters leave them out elsewhere."""

    videos: int
    recipes: int  # every one, "not for me" too
    video_seconds: int  # how long all the videos are, together
    starred: int
    cooked: int  # recipes with a verdict
    counted: int  # the recipes I mean to cook, of which `cooked` are cooked
    interests: list[InterestCount]  # every level, in order
    unrated: int  # with neither an interest nor a verdict
    verdicts: list[VerdictCount]  # every level, in order, cooked only
    channels: list[ChannelStats]  # by name
    saved_by_month: list[MonthCount]  # oldest first, months with none included
    kinds: list[KindStats]  # Shorts, then long videos
    top_videos: list[TopVideo]  # those with the most I mean to cook, most first


@dataclass(frozen=True)
class Line:
    """One line of a written recipe: an ingredient or a step, or a note the creator
    wrote among them, like "*soaked overnight". Stored as JSON, as
    `{"text": ..., "note": ...}`, in the order written, so a note shows where it was
    written."""

    text: str
    note: bool = False


@dataclass(frozen=True)
class RecipeDetails:
    """A recipe with its written recipe. `ingredients` and `method` are None when
    none were found, and `source_url` is the page they came from, or the page to
    look at when they couldn't be read."""

    summary: RecipeSummary
    ingredients: list[Line] | None
    method: list[Line] | None
    source: Source | None
    source_url: str | None
    ingredients_by_me: bool  # whether I wrote `ingredients` myself


@dataclass(frozen=True)
class RecipeName:
    id: int
    name: str


@dataclass(frozen=True)
class StoredPage:
    """A fetched link, as working out details needs it."""

    url: str  # where it led, or as written when it didn't answer
    link_text: str
    outcome: str
    recipe: PageRecipe | None
    text: str | None  # the page's text, when it has no recipe data


@dataclass(frozen=True)
class VideoToFill:
    """A video with recipes whose details haven't been looked for, with what it
    holds."""

    id: str
    text: VideoText
    recipes: list[RecipeName]  # every recipe in the video, in order
    to_fill: set[int]  # the IDs of those whose details haven't been looked for
    pages: list[StoredPage]  # in the order the links are written


@dataclass(frozen=True)
class Details:
    """What looking for a recipe's written recipe found. All but `by` are None when
    nothing was found."""

    by: str  # who looked: "code" or "ai"
    source: Source | None = None
    source_url: str | None = None  # the page, when it's from a link
    ingredients: list[Line] | None = None  # None for a page that's a place to look
    method: list[Line] | None = None
    confidence: int | None = None  # 0-100, when AI decided


@dataclass(frozen=True)
class IngredientReading:
    """One ingredient a recipe's ingredient line was read as. A line can hold
    several ("salt + pepper"), or none (a heading)."""

    line: int  # its place in the recipe's `ingredients`
    name: str  # in UK English, as it's bought: "Garlic", not "minced garlic"
    amount: float | None = None
    max_amount: float | None = None  # the top of a range: "2-3 tbsp"
    unit: Unit | None = None
    size: float | None = None  # a tin's or pack's: "1 x 400 g tin"
    size_unit: SizeUnit | None = None
    optional: bool = False  # "to serve", "for garnish"


@dataclass(frozen=True)
class RecipeToRead:
    """A recipe whose ingredient lines haven't been read yet."""

    id: int
    name: str
    lines: list[Line]


@dataclass(frozen=True)
class ShoppingLine:
    """One ingredient of a recipe to shop for, as the shopping list adds it up."""

    recipe_id: int
    recipe_name: str
    added_at: datetime  # when the recipe was planned
    ingredient_id: int  # the one the list shows it as, merged or not
    name: str  # that one's name
    read_as: str  # the name it was read as, which differs once it's merged
    amount: float | None
    max_amount: float | None
    unit: Unit | None
    size: float | None
    size_unit: SizeUnit | None
    optional: bool


@dataclass(frozen=True)
class RecipeUse:
    """How much of an ingredient one recipe needs."""

    recipe_id: int
    name: str
    amount: str  # as written on the list, "3 cloves"; blank when the line gives none


@dataclass(frozen=True)
class ShoppingItem:
    """One line of the shopping list: an ingredient, with every recipe's amount
    added up."""

    ingredient_id: int
    name: str
    amount: str  # "7 cloves", "1 tin (400 g) + 200 g"; blank when none is given
    optional: bool  # every recipe that uses it says it's optional
    ticked: bool
    recipes: list[RecipeUse]
    merged: list[str]  # the names merged into it, as they were read


@dataclass(frozen=True)
class OwnItem:
    """Something on the shopping list that isn't from a recipe on it."""

    id: int
    name: str
    amount: str  # what a kept ingredient's was; blank for what I typed
    ticked: bool
    kept: bool  # left from the last shop


@dataclass(frozen=True)
class ShoppingList:
    """What to buy: for the planned recipes not shopped for or cooked yet, and what
    I've added myself."""

    items: list[ShoppingItem]  # by name
    own_items: list[OwnItem]  # by name
    recipes: list[RecipeName]  # the recipes it's for
    without_ingredients: list[RecipeName]  # those with no ingredient lines read
