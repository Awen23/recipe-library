"""keep the shopping list's ticks and merges

Revision ID: aa050194fec7
Revises: 179bcc55872b
Create Date: 2026-12-19 17:02:20.400100
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "aa050194fec7"
down_revision: str | Sequence[str] | None = "179bcc55872b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ingredient_merges",
        sa.Column("ingredient_id", sa.Integer(), nullable=False),
        sa.Column("into_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["ingredient_id"],
            ["ingredients.id"],
            name=op.f("fk_ingredient_merges_ingredient_id_ingredients"),
        ),
        sa.ForeignKeyConstraint(
            ["into_id"],
            ["ingredients.id"],
            name=op.f("fk_ingredient_merges_into_id_ingredients"),
        ),
        sa.PrimaryKeyConstraint("ingredient_id", name=op.f("pk_ingredient_merges")),
    )
    op.create_table(
        "shopping_ticks",
        sa.Column("ingredient_id", sa.Integer(), nullable=False),
        sa.Column("state", sa.String(), nullable=False),
        sa.Column("ticked_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(
            "state IN ('have', 'bought')", name=op.f("ck_shopping_ticks_state")
        ),
        sa.ForeignKeyConstraint(
            ["ingredient_id"],
            ["ingredients.id"],
            name=op.f("fk_shopping_ticks_ingredient_id_ingredients"),
        ),
        sa.PrimaryKeyConstraint("ingredient_id", name=op.f("pk_shopping_ticks")),
    )
    with op.batch_alter_table("plan_recipes", schema=None) as batch_op:
        batch_op.add_column(sa.Column("shopped_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("plan_recipes", schema=None) as batch_op:
        batch_op.drop_column("shopped_at")

    op.drop_table("shopping_ticks")
    op.drop_table("ingredient_merges")
