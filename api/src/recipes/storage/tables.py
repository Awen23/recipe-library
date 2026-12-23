"""The tables, and connecting to the database.

The database is SQLite, at `data/recipes.db` unless `DATABASE_URL` says otherwise.
Its tables are created by the migrations in `migrations/`: run `alembic upgrade head`.
"""

import os
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, get_args

import sqlalchemy
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    and_,
    event,
    false,
)

from recipes.models import Interest, Source, Verdict
from recipes.units import SizeUnit, Unit

DEFAULT_DATABASE_URL = "sqlite:///data/recipes.db"  # relative to the folder it runs in
PYPROJECT = Path(__file__).parents[3] / "pyproject.toml"  # holds Alembic's settings

# Every table. Alembic compares this with the database to write migrations.
metadata = MetaData(
    # Names for constraints and indexes, so a later migration can find one to change
    # or drop. SQLite would otherwise leave them unnamed. See
    # https://alembic.sqlalchemy.org/en/latest/naming.html
    naming_convention={
        "ix": "ix_%(column_0_label)s",
        "uq": "uq_%(table_name)s_%(column_0_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "pk": "pk_%(table_name)s",
    }
)

# JSON that stores None as SQL NULL, not as the JSON text "null", so `IS NULL` finds
# it.
_JSON = JSON(none_as_null=True)

# The tables below hold what the YouTube API returned, kept as it arrived, so recipes
# can be worked out from it again without fetching. IDs are YouTube's own. Times are
# UTC. Columns are NOT NULL unless they say otherwise.

channels = Table(
    "channels",
    metadata,
    Column("id", String, primary_key=True),
    Column("title", String, nullable=False),
)

videos = Table(
    "videos",
    metadata,
    Column("id", String, primary_key=True),
    Column(
        "channel_id",
        String,
        ForeignKey("channels.id"),
        nullable=False,
        index=True,  # for grouping by channel; SQLite doesn't index foreign keys
    ),
    Column("title", String, nullable=False),
    Column("description", Text, nullable=False),
    Column("duration_seconds", Integer, nullable=False),
    Column("published_at", DateTime, nullable=False),
    Column("thumbnail_url", String, nullable=False),
    Column("embeddable", Boolean, nullable=False),
    Column("first_seen_at", DateTime, nullable=False),
    # When it was added to the playlist. Empty for videos stored before this was kept,
    # until the next fetch.
    Column("added_at", DateTime, nullable=True),
    # Set when a fetch no longer finds the video, instead of deleting it, so its
    # recipes and their ratings are kept.
    Column("removed_at", DateTime, nullable=True),
)

# Parsed from the description when the video is first stored.
chapters = Table(
    "chapters",
    metadata,
    Column("video_id", String, ForeignKey("videos.id"), primary_key=True),
    Column("position", Integer, primary_key=True),  # 0, 1, 2… in description order
    Column("start_seconds", Integer, nullable=False),
    Column("title", String, nullable=False),
)

# Only the comments posted by the video's own channel.
creator_comments = Table(
    "creator_comments",
    metadata,
    Column("id", String, primary_key=True),
    Column("video_id", String, ForeignKey("videos.id"), nullable=False, index=True),
    Column("text", Text, nullable=False),
    Column("published_at", DateTime, nullable=False),
)

# One row per link in a video's description or creator comments that may lead to a
# written recipe (`links.find_links`), with what fetching it found. A video's links
# are fetched once.
recipe_links = Table(
    "recipe_links",
    metadata,
    Column("video_id", String, ForeignKey("videos.id"), primary_key=True),
    Column("url", String, primary_key=True),  # as written in the video
    Column("position", Integer, nullable=False),  # 0, 1, 2… in the order written
    Column("link_text", String, nullable=False),  # the words on the link's line
    Column("final_url", String, nullable=True),  # after redirects, if it answered
    Column("fetched_at", DateTime, nullable=False),
    Column("outcome", String, nullable=False),  # see `pages`, such as "recipe"
    # The page's first recipe, {"name", "ingredients", "method"}, when it has one.
    Column("recipe", _JSON, nullable=True),
    # The page's text, when it has no recipe data, for Claude to read the recipe from.
    # Only its text, without the page's markup or scripts.
    Column("page_text", Text, nullable=True),
)


# Who set a group of recipe fields: plain code, AI, or a correction by hand.
SET_BY = ("code", "ai", "hand")
# Where a recipe's written recipe was found.
SOURCES = get_args(Source.__value__)


def _one_of(column: str, allowed: Sequence[str]) -> CheckConstraint:
    values = ", ".join(f"'{value}'" for value in allowed)
    return CheckConstraint(f"{column} IN ({values})", name=column)


def _set_by(column: str) -> CheckConstraint:
    return _one_of(column, SET_BY)


# The tables below are worked out from the fetched ones, by code and by AI.

# One row per recipe. A video has one or more, in the order they appear in it. Rows
# are only ever added, so ratings and corrections stay attached. A recipe whose video
# has left the playlist is removed along with it (`videos.removed_at`).
recipes = Table(
    "recipes",
    metadata,
    # Never reused, even after a row is deleted, so links to a recipe stay right.
    Column("id", Integer, primary_key=True),
    Column("video_id", String, ForeignKey("videos.id"), nullable=False),
    Column("position", Integer, nullable=False),  # 0, 1, 2… within the video
    # The chapter the recipe starts in, if the video has chapters.
    Column("chapter_position", Integer, nullable=True),
    Column("name", String, nullable=False),
    Column("name_by", String, nullable=False),
    Column("name_confidence", Integer, nullable=True),  # 0-100, when AI named it
    # Where the recipe starts in the video. Null when it isn't known.
    Column("start_seconds", Integer, nullable=True),
    Column("start_by", String, nullable=False),
    # The written recipe, and where it came from. A build looks for them once, and
    # `details_by` says who looked. The rest stay null when nothing was found.
    # Lists of `models.Line`: {"text": "1 cup oats", "note": false}.
    Column("ingredients", _JSON, nullable=True),
    Column("method", _JSON, nullable=True),
    Column("source", String, nullable=True),  # "link", "description" or "comment"
    Column("source_url", String, nullable=True),  # the page, when it's from a link
    Column("details_by", String, nullable=True),
    Column("details_confidence", Integer, nullable=True),  # 0-100, how sure
    # Set once its ingredient lines have been read into `recipe_ingredients`, so a
    # recipe whose lines hold no ingredients isn't read again. "hand" when I wrote the
    # lines myself, which building leaves alone.
    Column("ingredients_read_by", String, nullable=True),
    UniqueConstraint("video_id", "position"),
    ForeignKeyConstraint(
        ["video_id", "chapter_position"], ["chapters.video_id", "chapters.position"]
    ),
    _set_by("name_by"),
    _set_by("start_by"),
    _set_by("details_by"),
    _set_by("ingredients_read_by"),
    _one_of("source", SOURCES),
    sqlite_autoincrement=True,  # what keeps `id`s from being reused
)

UNITS = get_args(Unit.__value__)
SIZE_UNITS = get_args(SizeUnit.__value__)

# Each thing to buy, named in UK English as it's bought ("Garlic").
ingredients = Table(
    "ingredients",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False, unique=True),
)

# What each of a recipe's ingredient lines was read as: one row per ingredient a line
# holds, so "salt + pepper" has two rows and a heading has none. `line` is the line's
# place in `recipes.ingredients`, which keeps the line as written.
recipe_ingredients = Table(
    "recipe_ingredients",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("recipe_id", Integer, ForeignKey("recipes.id"), nullable=False, index=True),
    Column("line", Integer, nullable=False),
    Column(
        "ingredient_id",
        Integer,
        ForeignKey("ingredients.id"),
        nullable=False,
        index=True,
    ),
    Column("amount", Float, nullable=True),  # null when the line gives none
    Column("max_amount", Float, nullable=True),  # the top of a range
    Column("unit", String, nullable=True),  # one of UNITS, or null for a plain count
    Column("size", Float, nullable=True),  # a tin's or pack's size
    Column("size_unit", String, nullable=True),  # one of SIZE_UNITS
    Column("optional", Boolean, nullable=False),
    Column("set_by", String, nullable=False),
    _one_of("unit", UNITS),
    _one_of("size_unit", SIZE_UNITS),
    _set_by("set_by"),
)

# The levels of each rating, from the types in `models`.
INTERESTS = get_args(Interest.__value__)
VERDICTS = get_args(Verdict.__value__)

# My own ratings, notes and stars on recipes, set by hand: one row per recipe I've
# rated, written notes on or starred. Building never reads or writes this table, so
# they survive it. A recipe with no row has no ratings, and is shown. One with only
# notes or a star is unrated.
recipe_ratings = Table(
    "recipe_ratings",
    metadata,
    Column("recipe_id", Integer, ForeignKey("recipes.id"), primary_key=True),
    # Before cooking it: one of INTERESTS, or null if I haven't decided.
    # "not_for_me" hides the recipe.
    Column("interest", String, nullable=True),
    # After cooking it: one of VERDICTS, or null if I haven't cooked it.
    Column("verdict", String, nullable=True),
    # What wasn't great, or what to change next time: null rather than blank.
    Column("notes", Text, nullable=True),
    # Whether I want to make it next.
    Column("starred", Boolean, nullable=False, server_default=false()),
    Column("updated_at", DateTime, nullable=False),
    _one_of("interest", INTERESTS),
    _one_of("verdict", VERDICTS),
)

# The cooking plan: one row each time I put a recipe on it. Clearing a row from the
# plan keeps it, as a record of what I planned and when I cooked it.
plan_recipes = Table(
    "plan_recipes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("recipe_id", Integer, ForeignKey("recipes.id"), nullable=False),
    Column("added_at", DateTime, nullable=False),
    Column("cooked_at", DateTime, nullable=True),  # null until I've cooked it
    Column("cleared_at", DateTime, nullable=True),  # null while it's on the plan
    # When "Done shopping" was tapped with it on the shopping list; null while it's
    # to shop for.
    Column("shopped_at", DateTime, nullable=True),
    # The verdict it had when it was marked cooked, to put back if it wasn't.
    Column("verdict_before", String, nullable=True),
    _one_of("verdict_before", VERDICTS),
)

# A recipe is on the plan once at a time: unique among the rows not cleared. SQLite and
# Postgres both have these partial indexes.
ON_PLAN = plan_recipes.c.cleared_at.is_(None)
Index(
    "ix_plan_recipes_recipe_id_on_plan",
    plan_recipes.c.recipe_id,
    unique=True,
    sqlite_where=ON_PLAN,
    postgresql_where=ON_PLAN,
)


# What's on the shopping list now: the planned recipes not shopped for or cooked.
TO_SHOP_FOR = and_(
    ON_PLAN, plan_recipes.c.shopped_at.is_(None), plan_recipes.c.cooked_at.is_(None)
)

# What I don't need to buy, by the ingredient the list shows. A tick from before the
# last "Done shopping", or older than a recipe that uses its ingredient, doesn't count.
shopping_ticks = Table(
    "shopping_ticks",
    metadata,
    Column("ingredient_id", Integer, ForeignKey("ingredients.id"), primary_key=True),
    Column("ticked_at", DateTime, nullable=False),
)

# What's on the shopping list besides its recipes' ingredients: what I add myself, and
# what "Done shopping" kept for next time.
shopping_items = Table(
    "shopping_items",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),  # as typed, or as the list showed it
    Column("amount", String, nullable=False),  # as the list showed it, or blank
    Column("added_at", DateTime, nullable=False),
    Column("ticked_at", DateTime, nullable=True),  # null while it's to buy
    Column("kept_at", DateTime, nullable=True),  # when "Done shopping" first kept it
    Column("done_at", DateTime, nullable=True),  # null while it's on the list
)

# An ingredient I've chosen to see as another on the shopping list: merged into it,
# or renamed, which merges it into an ingredient with the new name. What Claude read
# is left as it was, so the choice can be undone, or one day be one person's.
ingredient_merges = Table(
    "ingredient_merges",
    metadata,
    Column("ingredient_id", Integer, ForeignKey("ingredients.id"), primary_key=True),
    Column("into_id", Integer, ForeignKey("ingredients.id"), nullable=False),
)


def create_engine(url: str | None = None) -> Engine:
    """Connect to the database at `url`, or else `DATABASE_URL`, or else the
    default. For a SQLite file, its folder is made if it's missing."""
    url = url or os.environ.get("DATABASE_URL", DEFAULT_DATABASE_URL)
    engine = sqlalchemy.create_engine(url)
    if engine.dialect.name == "sqlite":
        if engine.url.database not in (None, "", ":memory:"):
            Path(engine.url.database).parent.mkdir(parents=True, exist_ok=True)
        event.listen(engine, "connect", _turn_on_foreign_keys)
    return engine


def _turn_on_foreign_keys(dbapi_connection: Any, _connection_record: Any) -> None:
    # SQLite ignores foreign keys unless each new connection turns them on.
    # https://docs.sqlalchemy.org/en/21/dialects/sqlite.html#foreign-key-support
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys = ON")
    cursor.close()


def needs_migrating(engine: Engine) -> bool:
    """Whether the database is missing any of the migrations in `migrations/`."""
    newest = ScriptDirectory.from_config(Config(toml_file=PYPROJECT)).get_heads()
    with engine.connect() as connection:
        # Read from the `alembic_version` table, which is empty before any have run.
        current = MigrationContext.configure(connection).get_current_heads()
    return set(current) != set(newest)


class NoSuchRecipeError(LookupError):
    """There's no recipe with this ID."""


class NotOnPlanError(LookupError):
    """The recipe with this ID isn't on the cooking plan."""


def utc_now() -> datetime:
    """Now, in UTC without a time zone, as the database keeps every time."""
    return datetime.now(UTC).replace(tzinfo=None)
