"""add my own shopping items, and what undoing needs

Revision ID: b3d7c1e9a502
Revises: aa050194fec7
Create Date: 2026-12-23 10:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "b3d7c1e9a502"
down_revision: str | Sequence[str] | None = "aa050194fec7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

VERDICTS = (
    "verdict_before IN ('regularly', 'once_in_a_while', 'special_occasion', "
    "'with_changes', 'not_again')"
)


def upgrade() -> None:
    op.create_table(
        "shopping_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("amount", sa.String(), nullable=False),
        sa.Column("added_at", sa.DateTime(), nullable=False),
        sa.Column("ticked_at", sa.DateTime(), nullable=True),
        sa.Column("kept_at", sa.DateTime(), nullable=True),
        sa.Column("done_at", sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_shopping_items")),
    )
    with op.batch_alter_table("shopping_ticks", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_shopping_ticks_state"), type_="check")
        batch_op.drop_column("state")
    with op.batch_alter_table("plan_recipes", schema=None) as batch_op:
        batch_op.add_column(sa.Column("verdict_before", sa.String(), nullable=True))
        batch_op.create_check_constraint(
            op.f("ck_plan_recipes_verdict_before"), VERDICTS
        )
    # What a recipe cooked already had before isn't known, so its verdict now stands
    # in: marking it not cooked then loses nothing.
    op.execute(
        "UPDATE plan_recipes SET verdict_before = (SELECT verdict FROM recipe_ratings "
        "WHERE recipe_ratings.recipe_id = plan_recipes.recipe_id) "
        "WHERE cooked_at IS NOT NULL"
    )


def downgrade() -> None:
    with op.batch_alter_table("plan_recipes", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_plan_recipes_verdict_before"), type_="check")
        batch_op.drop_column("verdict_before")
    with op.batch_alter_table("shopping_ticks", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("state", sa.String(), nullable=False, server_default="bought")
        )
        batch_op.create_check_constraint(
            op.f("ck_shopping_ticks_state"), "state IN ('have', 'bought')"
        )
    op.drop_table("shopping_items")
