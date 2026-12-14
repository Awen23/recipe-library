"""Where fetched videos and pages, the recipes worked out from them, and my ratings
are kept. All database access goes through this package."""

from recipes.storage.fetched import (
    SaveSummary,
    save_details,
    save_pages,
    save_playlist,
    save_recipes,
    videos_to_build,
    videos_to_fetch_pages,
    videos_to_fill,
)
from recipes.storage.finding import find_recipes, get_recipe
from recipes.storage.ratings import set_interest, set_notes, set_starred, set_verdict
from recipes.storage.stats import library_stats
from recipes.storage.tables import (
    INTERESTS,
    PYPROJECT,
    VERDICTS,
    NoSuchRecipeError,
    channels,
    chapters,
    create_engine,
    creator_comments,
    metadata,
    needs_migrating,
    recipe_links,
    recipe_ratings,
    recipes,
    videos,
)

__all__ = [
    "INTERESTS",
    "PYPROJECT",
    "VERDICTS",
    "NoSuchRecipeError",
    "SaveSummary",
    "channels",
    "chapters",
    "create_engine",
    "creator_comments",
    "find_recipes",
    "get_recipe",
    "library_stats",
    "metadata",
    "needs_migrating",
    "recipe_links",
    "recipe_ratings",
    "recipes",
    "save_details",
    "save_pages",
    "save_playlist",
    "save_recipes",
    "set_interest",
    "set_notes",
    "set_starred",
    "set_verdict",
    "videos",
    "videos_to_build",
    "videos_to_fetch_pages",
    "videos_to_fill",
]
