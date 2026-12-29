"""quitar de la bandeja un auto-aceptado (0038)

Aditivo (0012): una columna opcional.

Revision ID: e2b5f8c13d74
Revises: d1a4e7b25c93
Create Date: 2026-12-29 19:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e2b5f8c13d74"
down_revision: str | None = "d1a4e7b25c93"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "transactions", sa.Column("inbox_dismissed_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("transactions", "inbox_dismissed_at")
