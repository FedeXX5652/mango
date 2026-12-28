"""tope en porcentaje del bolsillo

Revision ID: a023bd83fab1
Revises: a3c51d7e9b20
Create Date: 2026-12-28 12:32:36.115065

"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a023bd83fab1"
down_revision: str | None = "a3c51d7e9b20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Aditiva (0012): columna opcional con su CHECK.
    for tabla in ("budgets", "budget_rules"):
        op.add_column(tabla, sa.Column("percent", sa.Integer(), nullable=True))
        op.create_check_constraint(f"{tabla}_percent_chk", tabla, "percent BETWEEN 0 AND 10000")


def downgrade() -> None:
    for tabla in ("budget_rules", "budgets"):
        op.drop_constraint(f"{tabla}_percent_chk", tabla, type_="check")
        op.drop_column(tabla, "percent")
