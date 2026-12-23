"""read ingredient lines into ingredients

Revision ID: 179bcc55872b
Revises: 437f83a3905d
Create Date: 2026-12-19 16:35:15.803571
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "179bcc55872b"
down_revision: str | Sequence[str] | None = "437f83a3905d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UNITS = (
    "'g', 'kg', 'ml', 'dl', 'l', 'tsp', 'tbsp', 'cup', 'fl oz', 'oz', 'lb', 'clove',"
    " 'head', 'bunch', 'sprig', 'stick', 'slice', 'tin', 'jar', 'pack', 'pinch',"
    " 'handful'"
)


def upgrade() -> None:
    op.create_table(
        "ingredients",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ingredients")),
        sa.UniqueConstraint("name", name=op.f("uq_ingredients_name")),
    )
    op.create_table(
        "recipe_ingredients",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("recipe_id", sa.Integer(), nullable=False),
        sa.Column("line", sa.Integer(), nullable=False),
        sa.Column("ingredient_id", sa.Integer(), nullable=False),
        sa.Column("amount", sa.Float(), nullable=True),
        sa.Column("max_amount", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(), nullable=True),
        sa.Column("size", sa.Float(), nullable=True),
        sa.Column("size_unit", sa.String(), nullable=True),
        sa.Column("optional", sa.Boolean(), nullable=False),
        sa.Column("set_by", sa.String(), nullable=False),
        sa.CheckConstraint(
            "set_by IN ('code', 'ai', 'hand')",
            name=op.f("ck_recipe_ingredients_set_by"),
        ),
        sa.CheckConstraint(
            "size_unit IN ('g', 'kg', 'ml', 'l', 'oz', 'lb', 'fl oz')",
            name=op.f("ck_recipe_ingredients_size_unit"),
        ),
        sa.CheckConstraint(
            f"unit IN ({UNITS})", name=op.f("ck_recipe_ingredients_unit")
        ),
        sa.ForeignKeyConstraint(
            ["ingredient_id"],
            ["ingredients.id"],
            name=op.f("fk_recipe_ingredients_ingredient_id_ingredients"),
        ),
        sa.ForeignKeyConstraint(
            ["recipe_id"],
            ["recipes.id"],
            name=op.f("fk_recipe_ingredients_recipe_id_recipes"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_recipe_ingredients")),
    )
    with op.batch_alter_table("recipe_ingredients", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_recipe_ingredients_ingredient_id"),
            ["ingredient_id"],
            unique=False,
        )
        batch_op.create_index(
            batch_op.f("ix_recipe_ingredients_recipe_id"), ["recipe_id"], unique=False
        )

    # Added in place, not by copying the table as batch mode would: SQLite can't drop
    # `recipes` to copy it while ratings and the plan refer to it.
    op.execute(
        "ALTER TABLE recipes ADD COLUMN ingredients_read_by VARCHAR"
        " CONSTRAINT ck_recipes_ingredients_read_by"
        " CHECK (ingredients_read_by IN ('code', 'ai', 'hand'))"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE recipes DROP COLUMN ingredients_read_by")

    with op.batch_alter_table("recipe_ingredients", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_recipe_ingredients_recipe_id"))
        batch_op.drop_index(batch_op.f("ix_recipe_ingredients_ingredient_id"))

    op.drop_table("recipe_ingredients")
    op.drop_table("ingredients")
