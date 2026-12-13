"""store when each video was added to the playlist

Revision ID: 7dcc2a6ce465
Revises: e96aec76c6f5
Create Date: 2026-12-12 16:24:39.557616
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# Alembic reads these to put the migrations in order.
revision: str = "7dcc2a6ce465"
down_revision: str | Sequence[str] | None = "e96aec76c6f5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("videos", schema=None) as batch_op:
        batch_op.add_column(sa.Column("added_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("videos", schema=None) as batch_op:
        batch_op.drop_column("added_at")
