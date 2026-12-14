"""The types the app passes between its parts. They hold no database or web code:
`storage` fills them from the database, and `details` and `building` work with them
to work out recipes.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from recipes.ai import VideoText
from recipes.recipe_data import PageRecipe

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
    again: int  # recipes cooked that I'd make again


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
class WaitingRecipe:
    """A recipe I want to cook and haven't."""

    id: int
    name: str
    video_title: str
    thumbnail_url: str
    added_at: datetime | None  # when its video was added to the playlist, UTC


@dataclass(frozen=True)
class CountedRecipe:
    id: int
    name: str
    verdict: Verdict | None


@dataclass(frozen=True)
class CookedVideo:
    """A video I've cooked from, with the recipes in it I mean to cook."""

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
    waiting: list[WaitingRecipe]  # saved longest ago first
    cooked_videos: list[CookedVideo]  # most cooked first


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
