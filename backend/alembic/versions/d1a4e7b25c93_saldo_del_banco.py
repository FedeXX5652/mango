"""saldo que informa el banco por cuenta (0038)

Aditivo (0012): dos columnas opcionales.

Revision ID: d1a4e7b25c93
Revises: c05b383b8c00
Create Date: 2026-12-29 18:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d1a4e7b25c93"
down_revision: str | None = "c05b383b8c00"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("accounts", sa.Column("bank_balance", sa.BigInteger(), nullable=True))
    op.add_column("accounts", sa.Column("bank_balance_at", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("accounts", "bank_balance_at")
    op.drop_column("accounts", "bank_balance")
