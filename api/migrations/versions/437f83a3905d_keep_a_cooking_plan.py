"""keep a cooking plan

Revision ID: 437f83a3905d
Revises: 05ddf2271a5a
Create Date: 2026-12-15 17:33:39.154682
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "437f83a3905d"
down_revision: str | Sequence[str] | None = "05ddf2271a5a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "plan_recipes",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("recipe_id", sa.Integer(), nullable=False),
        sa.Column("added_at", sa.DateTime(), nullable=False),
        sa.Column("cooked_at", sa.DateTime(), nullable=True),
        sa.Column("cleared_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(
            ["recipe_id"],
            ["recipes.id"],
            name=op.f("fk_plan_recipes_recipe_id_recipes"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_plan_recipes")),
    )
    # A recipe is on the plan once at a time: unique among the rows not cleared.
    with op.batch_alter_table("plan_recipes", schema=None) as batch_op:
        batch_op.create_index(
            "ix_plan_recipes_recipe_id_on_plan",
            ["recipe_id"],
            unique=True,
            sqlite_where=sa.text("cleared_at IS NULL"),
            postgresql_where=sa.text("cleared_at IS NULL"),
        )


def downgrade() -> None:
    with op.batch_alter_table("plan_recipes", schema=None) as batch_op:
        batch_op.drop_index(
            "ix_plan_recipes_recipe_id_on_plan",
            sqlite_where=sa.text("cleared_at IS NULL"),
            postgresql_where=sa.text("cleared_at IS NULL"),
        )

    op.drop_table("plan_recipes")
