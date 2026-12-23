"""The migrations in `migrations/`, run the way `alembic upgrade head` runs them."""

from datetime import datetime

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import func, insert, inspect, select, text
from sqlalchemy.exc import IntegrityError

from recipes.storage import (
    channels,
    chapters,
    create_engine,
    plan_recipes,
    recipe_ratings,
    recipes,
    videos,
)

TABLES = {
    "channels",
    "videos",
    "chapters",
    "creator_comments",
    "recipes",
    "recipe_links",
    "recipe_ratings",
    "plan_recipes",
    "ingredients",
    "recipe_ingredients",
    "shopping_ticks",
    "shopping_items",
    "ingredient_merges",
}


def test_upgrade_creates_the_tables(alembic_config: Config) -> None:
    command.upgrade(alembic_config, "head")

    # Alembic records which migrations have run in `alembic_version`.
    tables = set(inspect(create_engine()).get_table_names())
    assert tables == TABLES | {"alembic_version"}


def test_migrations_match_the_tables_in_storage(alembic_config: Config) -> None:
    command.upgrade(alembic_config, "head")

    # Fails if a table in storage/tables.py was changed without a migration to match.
    command.check(alembic_config)


def test_downgrade_removes_the_tables(alembic_config: Config) -> None:
    command.upgrade(alembic_config, "head")

    command.downgrade(alembic_config, "base")

    assert set(inspect(create_engine()).get_table_names()) == {"alembic_version"}


def test_a_chapter_needs_its_video_to_be_stored(alembic_config: Config) -> None:
    command.upgrade(alembic_config, "head")
    chapter = {"video_id": "whr7iOKRXTA", "position": 0, "start_seconds": 0}

    # No video has been stored, so the foreign key rejects this.
    with create_engine().begin() as connection, pytest.raises(IntegrityError):
        connection.execute(insert(chapters).values(**chapter, title="Intro"))


def test_a_recipe_says_who_set_each_field(alembic_config: Config) -> None:
    """Not from the data: checks the rule, with a made-up `_by`."""
    command.upgrade(alembic_config, "head")
    with create_engine().begin() as connection:
        connection.execute(insert(channels).values(id="UC1", title="A channel"))
        connection.execute(insert(videos).values(**VIDEO, channel_id="UC1"))
        recipe = {"video_id": VIDEO["id"], "position": 0, "name": "Mayak tofu"}

        with pytest.raises(IntegrityError):
            connection.execute(
                insert(recipes).values(**recipe, name_by="guess", start_by="code")
            )


def test_details_say_who_set_them(alembic_config: Config) -> None:
    """Not from the data: checks the rule added after the table, with a made-up
    `details_by`."""
    command.upgrade(alembic_config, "head")
    with create_engine().begin() as connection:
        connection.execute(insert(channels).values(id="UC1", title="A channel"))
        connection.execute(insert(videos).values(**VIDEO, channel_id="UC1"))
        recipe = {"video_id": VIDEO["id"], "position": 0, "name": "Mayak tofu"}

        with pytest.raises(IntegrityError):
            connection.execute(
                insert(recipes).values(
                    **recipe, name_by="code", start_by="code", details_by="guess"
                )
            )


def test_a_verdict_can_be_again_with_changes(alembic_config: Config) -> None:
    """Not from the data: checks the verdicts the database allows, since
    `alembic check` doesn't compare checks."""
    command.upgrade(alembic_config, "head")
    _store_a_rated_recipe(verdict="with_changes")

    with create_engine().begin() as connection, pytest.raises(IntegrityError):
        connection.execute(recipe_ratings.update().values(verdict="with_some_changes"))


def test_going_back_before_with_changes_keeps_the_verdict_nearest(
    alembic_config: Config,
) -> None:
    """Not from the data: one rated recipe, migrated down past "with_changes"."""
    command.upgrade(alembic_config, "3565c0d9566b")
    _store_a_rated_recipe(verdict="with_changes")

    command.downgrade(alembic_config, "7dcc2a6ce465")

    with create_engine().connect() as connection:
        verdict = connection.scalar(text("SELECT verdict FROM recipe_ratings"))
    assert verdict == "special_occasion"


def test_recipes_rated_before_stars_start_unstarred(alembic_config: Config) -> None:
    """Not from the data: one rated recipe, migrated up past stars."""
    command.upgrade(alembic_config, "c419bf50f6f1")
    _store_a_rated_recipe(verdict="regularly")

    command.upgrade(alembic_config, "head")

    with create_engine().connect() as connection:
        starred = connection.scalar(text("SELECT starred FROM recipe_ratings"))
    assert starred == 0  # false, as SQLite stores it


def test_a_recipe_is_on_the_plan_once_at_a_time(alembic_config: Config) -> None:
    """Not from the data: a recipe planned twice, then again after clearing."""
    command.upgrade(alembic_config, "head")
    _store_a_rated_recipe(verdict="regularly")
    planned = {"recipe_id": 1, "added_at": datetime(2026, 1, 1)}
    with create_engine().begin() as connection:
        connection.execute(insert(plan_recipes).values(**planned))

    with create_engine().begin() as connection, pytest.raises(IntegrityError):
        connection.execute(insert(plan_recipes).values(**planned))

    with create_engine().begin() as connection:
        connection.execute(
            plan_recipes.update().values(cleared_at=datetime(2026, 1, 2))
        )
        connection.execute(insert(plan_recipes).values(**planned))


def _store_a_rated_recipe(verdict: str) -> None:
    """Not from the data: one recipe, its video and channel, and its verdict."""
    with create_engine().begin() as connection:
        connection.execute(insert(channels).values(id="UC1", title="A channel"))
        connection.execute(insert(videos).values(**VIDEO, channel_id="UC1"))
        recipe = {"video_id": VIDEO["id"], "position": 0, "name": "Mayak tofu"}
        connection.execute(
            insert(recipes).values(**recipe, id=1, name_by="code", start_by="code")
        )
        connection.execute(
            insert(recipe_ratings).values(
                recipe_id=1, verdict=verdict, updated_at=datetime(2026, 1, 1)
            )
        )


# Not from the data: the fewest fields a stored video needs.
VIDEO = {
    "id": "vM3y-Wsxa24",
    "title": "A video",
    "description": "",
    "duration_seconds": 60,
    "published_at": datetime(2026, 1, 1),
    "thumbnail_url": "https://i.ytimg.com/vi/vM3y-Wsxa24/mqdefault.jpg",
    "embeddable": True,
    "first_seen_at": datetime(2026, 1, 1),
}


def test_a_rated_and_planned_recipe_is_kept_when_ingredients_arrive(
    alembic_config: Config,
) -> None:
    """Not from the data: one rated, planned recipe, migrated up past ingredients,
    which adds a column to `recipes` while other tables refer to it."""
    command.upgrade(alembic_config, "437f83a3905d")
    _store_a_rated_recipe(verdict="regularly")
    with create_engine().begin() as connection:
        connection.execute(
            insert(plan_recipes).values(recipe_id=1, added_at=datetime(2026, 1, 1))
        )

    command.upgrade(alembic_config, "head")

    with create_engine().connect() as connection:
        read_by = connection.scalars(select(recipes.c.ingredients_read_by)).all()
        planned = connection.scalar(select(func.count()).select_from(plan_recipes))
    assert (read_by, planned) == ([None], 1)


def test_a_recipe_says_who_read_its_ingredients(alembic_config: Config) -> None:
    """Not from the data: checks the rule on the column added to `recipes`."""
    command.upgrade(alembic_config, "head")
    _store_a_rated_recipe(verdict="regularly")

    with create_engine().begin() as connection, pytest.raises(IntegrityError):
        connection.execute(recipes.update().values(ingredients_read_by="guess"))


def test_a_recipe_cooked_before_the_migration_can_be_uncooked_safely(
    alembic_config: Config,
) -> None:
    """Not from the data: its earlier verdict wasn't kept, so the one it has is."""
    command.upgrade(alembic_config, "aa050194fec7")
    _store_a_rated_recipe(verdict="regularly")
    with create_engine().begin() as connection:
        connection.execute(
            text(
                "INSERT INTO plan_recipes (recipe_id, added_at, cooked_at) "
                "SELECT id, '2026-12-11 18:00:00', '2026-12-12 18:00:00' FROM recipes"
            )
        )

    command.upgrade(alembic_config, "head")

    with create_engine().connect() as connection:
        before = connection.scalar(text("SELECT verdict_before FROM plan_recipes"))
    assert before == "regularly"
