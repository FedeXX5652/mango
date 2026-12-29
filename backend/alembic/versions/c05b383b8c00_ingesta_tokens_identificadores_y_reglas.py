"""ingesta: tokens de servicio, identificadores de cuenta y reglas (0038)

Aditivo (0012): tabla nueva, columnas opcionales y `category_rules.category_id`
que pasa a admitir NULL (aflojar).

Revision ID: c05b383b8c00
Revises: b7e2c4d91a08
Create Date: 2026-12-29 12:34:37.760279

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c05b383b8c00"
down_revision: str | None = "b7e2c4d91a08"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "service_tokens",
        sa.Column("owner_id", sa.UUID(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("token_hash", sa.Text(), nullable=False),
        sa.Column("last_used_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("deleted_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )

    op.add_column("accounts", sa.Column("debit_last4", sa.Text(), nullable=True))
    op.add_column("accounts", sa.Column("cbu", sa.Text(), nullable=True))
    op.add_column("accounts", sa.Column("alias", sa.Text(), nullable=True))
    op.create_check_constraint(
        "accounts_debit_last4_chk", "accounts", "debit_last4 IS NULL OR debit_last4 ~ '^[0-9]{4}$'"
    )
    op.create_check_constraint("accounts_cbu_chk", "accounts", "cbu IS NULL OR cbu ~ '^[0-9]{22}$'")

    op.add_column(
        "category_rules",
        sa.Column("rule_type", sa.Text(), server_default=sa.text("'merchant'"), nullable=False),
    )
    op.add_column("category_rules", sa.Column("payee", sa.Text(), nullable=True))
    op.add_column("category_rules", sa.Column("group_id", sa.UUID(), nullable=True))
    op.add_column("category_rules", sa.Column("set_kind", sa.Text(), nullable=True))
    op.add_column("category_rules", sa.Column("transfer_account_id", sa.UUID(), nullable=True))
    op.add_column("category_rules", sa.Column("tag_ids", postgresql.JSONB(none_as_null=True), nullable=True))
    op.add_column("category_rules", sa.Column("reminder_id", sa.UUID(), nullable=True))
    op.add_column(
        "category_rules",
        sa.Column("ignore", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.alter_column("category_rules", "category_id", existing_type=sa.UUID(), nullable=True)
    op.create_foreign_key("category_rules_group_id_fkey", "category_rules", "groups", ["group_id"], ["id"])
    op.create_foreign_key(
        "category_rules_transfer_account_id_fkey", "category_rules", "accounts", ["transfer_account_id"], ["id"]
    )
    op.create_foreign_key(
        "category_rules_reminder_id_fkey", "category_rules", "reminders", ["reminder_id"], ["id"]
    )
    op.create_check_constraint(
        "category_rules_type_chk",
        "category_rules",
        "rule_type IN ('merchant','counterparty','debit_text')",
    )
    op.create_check_constraint(
        "category_rules_kind_chk",
        "category_rules",
        "set_kind IS NULL OR set_kind IN ('expense','income','transfer')",
    )

    op.add_column("transactions", sa.Column("applied_rule_id", sa.UUID(), nullable=True))
    op.create_foreign_key(
        "transactions_applied_rule_id_fkey", "transactions", "category_rules", ["applied_rule_id"], ["id"]
    )


def downgrade() -> None:
    op.drop_constraint("transactions_applied_rule_id_fkey", "transactions", type_="foreignkey")
    op.drop_column("transactions", "applied_rule_id")

    op.drop_constraint("category_rules_kind_chk", "category_rules", type_="check")
    op.drop_constraint("category_rules_type_chk", "category_rules", type_="check")
    op.drop_constraint("category_rules_reminder_id_fkey", "category_rules", type_="foreignkey")
    op.drop_constraint("category_rules_transfer_account_id_fkey", "category_rules", type_="foreignkey")
    op.drop_constraint("category_rules_group_id_fkey", "category_rules", type_="foreignkey")
    # Una regla sin categoria no cabe en el esquema viejo: se descartan.
    op.execute("DELETE FROM category_rules WHERE category_id IS NULL")
    op.alter_column("category_rules", "category_id", existing_type=sa.UUID(), nullable=False)
    for col in ("ignore", "reminder_id", "tag_ids", "transfer_account_id", "set_kind", "group_id", "payee", "rule_type"):
        op.drop_column("category_rules", col)

    op.drop_constraint("accounts_cbu_chk", "accounts", type_="check")
    op.drop_constraint("accounts_debit_last4_chk", "accounts", type_="check")
    for col in ("alias", "cbu", "debit_last4"):
        op.drop_column("accounts", col)

    op.drop_table("service_tokens")
