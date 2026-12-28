"""bolsillo de ahorro

Revision ID: a3c51d7e9b20
Revises: 7ea90affb1a4
Create Date: 2026-12-28 15:00:00.000000

"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a3c51d7e9b20"
down_revision: str | None = "7ea90affb1a4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Aditiva (0012): columna opcional con default.
    op.add_column(
        "budget_buckets",
        sa.Column("savings", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("budget_buckets", "savings")
