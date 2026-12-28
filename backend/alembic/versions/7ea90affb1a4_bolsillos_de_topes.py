"""bolsillos de topes

Revision ID: 7ea90affb1a4
Revises: f420687f4d55
Create Date: 2026-12-28 12:01:42.111384

"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "7ea90affb1a4"
down_revision: str | None = "f420687f4d55"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Aditiva (0012): tabla nueva y dos columnas opcionales.
    op.create_table(
        "budget_buckets",
        sa.Column("owner_id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("percent", sa.Integer(), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("deleted_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.CheckConstraint("percent BETWEEN 0 AND 10000", name="budget_buckets_percent_chk"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    for tabla in ("budgets", "budget_rules"):
        op.add_column(tabla, sa.Column("bucket_id", sa.UUID(), nullable=True))
        op.create_foreign_key(
            f"{tabla}_bucket_id_fkey", tabla, "budget_buckets", ["bucket_id"], ["id"]
        )


def downgrade() -> None:
    for tabla in ("budget_rules", "budgets"):
        op.drop_constraint(f"{tabla}_bucket_id_fkey", tabla, type_="foreignkey")
        op.drop_column(tabla, "bucket_id")
    op.drop_table("budget_buckets")
