"""star recipes to make next

Revision ID: 05ddf2271a5a
Revises: c419bf50f6f1
Create Date: 2026-12-13 21:11:42.247055
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "05ddf2271a5a"
down_revision: str | Sequence[str] | None = "c419bf50f6f1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("recipe_ratings", schema=None) as batch_op:
        # Every recipe starts unstarred.
        batch_op.add_column(
            sa.Column(
                "starred", sa.Boolean(), server_default=sa.false(), nullable=False
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("recipe_ratings", schema=None) as batch_op:
        batch_op.drop_column("starred")
