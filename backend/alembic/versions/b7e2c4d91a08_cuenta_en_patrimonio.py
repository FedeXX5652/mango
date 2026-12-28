"""cuenta en patrimonio

Revision ID: b7e2c4d91a08
Revises: a023bd83fab1
Create Date: 2026-12-28 16:00:00.000000

"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b7e2c4d91a08"
down_revision: str | None = "a023bd83fab1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Aditiva (0012). Hasta aca `off_budget` sacaba la cuenta del presupuesto Y
    # del patrimonio (plata de terceros); ahora son dos preguntas. Las que ya
    # estaban afuera siguen afuera del patrimonio: no cambian de comportamiento.
    op.add_column(
        "accounts",
        sa.Column("in_net_worth", sa.Boolean(), server_default=sa.text("true"), nullable=False),
    )
    op.execute("UPDATE accounts SET in_net_worth = false WHERE off_budget")


def downgrade() -> None:
    op.drop_column("accounts", "in_net_worth")
