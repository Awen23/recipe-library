"""My own ratings, notes and stars on recipes."""

from datetime import datetime
from typing import Any

from sqlalchemy import Connection, Engine, select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from recipes.models import Interest, Ratings, Verdict
from recipes.storage.plan import cook_if_planned
from recipes.storage.tables import NoSuchRecipeError, recipe_ratings, recipes, utc_now


def set_interest(
    engine: Engine,
    recipe_id: int,
    interest: Interest | None,
    *,
    now: datetime | None = None,
) -> Ratings:
    """Set how interested I am in a recipe, or clear it with None. Returns its
    ratings."""
    return _rate(engine, recipe_id, {"interest": interest}, now or utc_now())


def set_verdict(
    engine: Engine,
    recipe_id: int,
    verdict: Verdict | None,
    *,
    now: datetime | None = None,
) -> Ratings:
    """Set what I thought of a recipe after cooking it, or clear it with None.
    Returns its ratings. A verdict also marks the recipe cooked if it's on the plan."""
    now = now or utc_now()
    with engine.begin() as connection:
        ratings = _rate_in(connection, recipe_id, {"verdict": verdict}, now)
        if verdict is not None:
            cook_if_planned(connection, recipe_id, now)
    return ratings


def set_notes(
    engine: Engine,
    recipe_id: int,
    notes: str | None,
    *,
    now: datetime | None = None,
) -> Ratings:
    """Set my notes on a recipe, or clear them with None or blank notes. Returns its
    ratings."""
    notes = (notes or "").strip() or None
    return _rate(engine, recipe_id, {"notes": notes}, now or utc_now())


def set_starred(
    engine: Engine,
    recipe_id: int,
    starred: bool,
    *,
    now: datetime | None = None,
) -> Ratings:
    """Star a recipe to make next, or take its star off. Returns its ratings."""
    return _rate(engine, recipe_id, {"starred": starred}, now or utc_now())


def _rate(
    engine: Engine, recipe_id: int, changes: dict[str, Any], now: datetime
) -> Ratings:
    with engine.begin() as connection:
        return _rate_in(connection, recipe_id, changes, now)


def _rate_in(
    connection: Connection, recipe_id: int, changes: dict[str, Any], now: datetime
) -> Ratings:
    """Change some of a recipe's ratings and leave the rest, adding its row if it has
    none yet: one "upsert", which SQLite and Postgres both write as
    `INSERT ... ON CONFLICT DO UPDATE`. Moving to Postgres swaps `sqlite_insert` for
    the same function from `sqlalchemy.dialects.postgresql`. See
    https://docs.sqlalchemy.org/en/21/dialects/sqlite.html#insert-on-conflict-upsert
    """
    found = connection.scalar(select(recipes.c.id).where(recipes.c.id == recipe_id))
    if found is None:
        raise NoSuchRecipeError(recipe_id)
    new_row = {
        "recipe_id": recipe_id,
        "interest": None,
        "verdict": None,
        "notes": None,
        "starred": False,
    }
    statement = sqlite_insert(recipe_ratings).values(
        {**new_row, **changes, "updated_at": now}
    )
    row = connection.execute(
        statement.on_conflict_do_update(
            index_elements=[recipe_ratings.c.recipe_id],
            set_={**changes, "updated_at": now},
        ).returning(
            recipe_ratings.c.interest,
            recipe_ratings.c.verdict,
            recipe_ratings.c.notes,
            recipe_ratings.c.starred,
            recipe_ratings.c.updated_at,
        )
    ).one()
    return Ratings(row.interest, row.verdict, row.notes, row.starred, row.updated_at)
