"""add the verdict again with changes

Revision ID: 3565c0d9566b
Revises: 7dcc2a6ce465
Create Date: 2026-12-13 17:08:21.523367
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "3565c0d9566b"
down_revision: str | Sequence[str] | None = "7dcc2a6ce465"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


BEFORE = ("regularly", "once_in_a_while", "special_occasion", "not_again")
AFTER = (
    "regularly",
    "once_in_a_while",
    "special_occasion",
    "with_changes",
    "not_again",
)


def upgrade() -> None:
    _allow_verdicts(AFTER)


def downgrade() -> None:
    # The nearest verdict that was allowed before.
    ratings = sa.table("recipe_ratings", sa.column("verdict"))
    op.execute(
        ratings.update()
        .where(ratings.c.verdict == "with_changes")
        .values(verdict="special_occasion")
    )
    _allow_verdicts(BEFORE)


def _allow_verdicts(verdicts: Sequence[str]) -> None:
    """SQLite can't change a check, so batch mode copies the table with the new one."""
    values = ", ".join(f"'{verdict}'" for verdict in verdicts)
    with op.batch_alter_table("recipe_ratings") as batch_op:
        batch_op.drop_constraint(op.f("ck_recipe_ratings_verdict"), type_="check")
        batch_op.create_check_constraint(
            op.f("ck_recipe_ratings_verdict"), f"verdict IN ({values})"
        )
