"""The cooking plan: the recipes I'm going to cook, and which I've cooked."""

from datetime import datetime

from sqlalchemy import Connection, Engine, func, select, update
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from recipes.models import PlannedRecipe
from recipes.storage.finding import summaries, to_summary
from recipes.storage.tables import (
    ON_PLAN,
    NoSuchRecipeError,
    NotOnPlanError,
    plan_recipes,
    recipe_ratings,
    recipes,
    utc_now,
)


def get_plan(engine: Engine) -> list[PlannedRecipe]:
    """The recipes on the plan, in the order they were added."""
    query = (
        summaries()
        .add_columns(
            plan_recipes.c.added_at,
            plan_recipes.c.cooked_at,
            plan_recipes.c.shopped_at,
        )
        .join(plan_recipes)
        .where(ON_PLAN)
        .order_by(plan_recipes.c.added_at, plan_recipes.c.id)
    )
    with engine.connect() as connection:
        rows = connection.execute(query).all()
    return [
        PlannedRecipe(to_summary(row), row.added_at, row.cooked_at, row.shopped_at)
        for row in rows
    ]


def add_to_plan(engine: Engine, recipe_id: int, *, now: datetime | None = None) -> None:
    """Put a recipe on the plan. One on it already stays as it is, unless it's
    cooked: then it's planned again, keeping the cooked row as history."""
    now = now or utc_now()
    with engine.begin() as connection:
        _check_stored(connection, recipe_id)
        connection.execute(
            update(plan_recipes)
            .where(
                plan_recipes.c.recipe_id == recipe_id,
                ON_PLAN,
                plan_recipes.c.cooked_at.is_not(None),
            )
            .values(cleared_at=now)
        )
        # The partial index is what conflicts, so it's named by its columns and where.
        connection.execute(
            sqlite_insert(plan_recipes)
            .values(recipe_id=recipe_id, added_at=now)
            .on_conflict_do_nothing(
                index_elements=[plan_recipes.c.recipe_id], index_where=ON_PLAN
            )
        )


def remove_from_plan(
    engine: Engine, recipe_id: int, *, now: datetime | None = None
) -> None:
    """Take a recipe off the plan, keeping its row as history. One that isn't on it
    is left alone."""
    with engine.begin() as connection:
        _check_stored(connection, recipe_id)
        connection.execute(
            update(plan_recipes)
            .where(plan_recipes.c.recipe_id == recipe_id, ON_PLAN)
            .values(cleared_at=now or utc_now())
        )


def restore_to_plan(engine: Engine, recipe_id: int) -> None:
    """Undo taking a recipe off the plan, so it's as it was, shopped for or not. One
    on it already is left alone. Raises `NotOnPlanError` if it never was."""
    with engine.begin() as connection:
        _check_stored(connection, recipe_id)
        mine = plan_recipes.c.recipe_id == recipe_id
        if connection.scalar(select(plan_recipes.c.id).where(mine, ON_PLAN)):
            return
        last = connection.scalar(select(func.max(plan_recipes.c.id)).where(mine))
        if last is None:
            raise NotOnPlanError(recipe_id)
        connection.execute(
            update(plan_recipes)
            .where(plan_recipes.c.id == last)
            .values(cleared_at=None)
        )


def set_cooked(
    engine: Engine, recipe_id: int, cooked: bool, *, now: datetime | None = None
) -> None:
    """Mark a recipe on the plan cooked, or not. One already cooked keeps when it was,
    and one that wasn't after all gets back the verdict it had before.
    Raises `NotOnPlanError` if it isn't on the plan."""
    now = now or utc_now()
    with engine.begin() as connection:
        _check_stored(connection, recipe_id)
        row = connection.execute(
            select(plan_recipes).where(plan_recipes.c.recipe_id == recipe_id, ON_PLAN)
        ).one_or_none()
        if row is None:
            raise NotOnPlanError(recipe_id)
        if cooked:
            cook_if_planned(connection, recipe_id, now)
        elif row.cooked_at is not None:
            connection.execute(
                update(plan_recipes)
                .where(plan_recipes.c.id == row.id)
                .values(cooked_at=None, verdict_before=None)
            )
            connection.execute(
                update(recipe_ratings)
                .where(recipe_ratings.c.recipe_id == recipe_id)
                .values(verdict=row.verdict_before, updated_at=now)
            )


def clear_cooked(engine: Engine, *, now: datetime | None = None) -> None:
    """Take every cooked recipe off the plan, keeping their rows as history."""
    with engine.begin() as connection:
        connection.execute(
            update(plan_recipes)
            .where(ON_PLAN, plan_recipes.c.cooked_at.is_not(None))
            .values(cleared_at=now or utc_now())
        )


def cook_if_planned(connection: Connection, recipe_id: int, now: datetime) -> None:
    """Mark a recipe cooked if it's on the plan and isn't yet, noting the verdict it
    has: call it before giving it a new one."""
    verdict = (
        select(recipe_ratings.c.verdict)
        .where(recipe_ratings.c.recipe_id == recipe_id)
        .scalar_subquery()
    )
    connection.execute(
        update(plan_recipes)
        .where(
            plan_recipes.c.recipe_id == recipe_id,
            ON_PLAN,
            plan_recipes.c.cooked_at.is_(None),
        )
        .values(cooked_at=now, verdict_before=verdict)
    )


def _check_stored(connection: Connection, recipe_id: int) -> None:
    found = connection.scalar(select(recipes.c.id).where(recipes.c.id == recipe_id))
    if found is None:
        raise NoSuchRecipeError(recipe_id)
