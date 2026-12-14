"""store my notes on recipes

Revision ID: c419bf50f6f1
Revises: 3565c0d9566b
Create Date: 2026-12-13 17:13:41.958979
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "c419bf50f6f1"
down_revision: str | Sequence[str] | None = "3565c0d9566b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("recipe_ratings", schema=None) as batch_op:
        batch_op.add_column(sa.Column("notes", sa.Text(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("recipe_ratings", schema=None) as batch_op:
        batch_op.drop_column("notes")
