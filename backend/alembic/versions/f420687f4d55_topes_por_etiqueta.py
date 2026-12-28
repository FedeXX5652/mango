"""topes por etiqueta

Un tope (budgets / budget_rules) es de una categoria O de una etiqueta: el de
etiqueta solo mide el gasto, no reserva plata. `category_id` pasa a ser
opcional y `tag_id` es nuevo; un CHECK impone que haya exactamente uno.

Aditivo (0012): columna nueva opcional y validacion aflojada; un cliente viejo
sigue mandando category_id y no ve los topes de etiqueta (los lee como filas
sin categoria, que su pantalla ignora). Los indices unicos de categoria pasan a
excluir las filas de etiqueta: con category_id NULL y NULLS NOT DISTINCT dos
topes de etiqueta del mismo mes chocarian.

Revision ID: f420687f4d55
Revises: cc484544619a
Create Date: 2026-12-28 10:47:47.190878

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f420687f4d55"
down_revision: str | None = "cc484544619a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# tabla, indice de categoria, columnas del indice (sin la de destino) y chequeo
_TABLAS = [
    ("budgets", "budgets_uniq", "budgets_tag_uniq", ["currency", "period_start"]),
    ("budget_rules", "budget_rules_uniq", "budget_rules_tag_uniq", ["currency"]),
]


def _indice_categoria(tabla: str, nombre: str, resto: list[str], donde: str) -> None:
    op.create_index(
        nombre,
        tabla,
        ["owner_id", "group_id", "category_id", *resto],
        unique=True,
        postgresql_where=sa.text(donde),
        postgresql_nulls_not_distinct=True,
    )


def upgrade() -> None:
    for tabla, uniq, uniq_tag, resto in _TABLAS:
        op.add_column(tabla, sa.Column("tag_id", sa.UUID(), nullable=True))
        op.create_foreign_key(f"{tabla}_tag_id_fkey", tabla, "tags", ["tag_id"], ["id"])
        op.alter_column(tabla, "category_id", existing_type=sa.UUID(), nullable=True)
        op.drop_index(uniq, table_name=tabla)
        _indice_categoria(tabla, uniq, resto, "deleted_at IS NULL AND category_id IS NOT NULL")
        op.create_index(
            uniq_tag,
            tabla,
            ["owner_id", "group_id", "tag_id", *resto],
            unique=True,
            postgresql_where=sa.text("deleted_at IS NULL AND tag_id IS NOT NULL"),
            postgresql_nulls_not_distinct=True,
        )
        op.create_check_constraint(
            f"{tabla}_destino_chk", tabla, "(category_id IS NULL) <> (tag_id IS NULL)"
        )


def downgrade() -> None:
    # Las filas de etiqueta no caben en el esquema viejo: se borran.
    for tabla, uniq, uniq_tag, resto in reversed(_TABLAS):
        op.execute(f"DELETE FROM {tabla} WHERE tag_id IS NOT NULL")
        op.drop_constraint(f"{tabla}_destino_chk", tabla, type_="check")
        op.drop_index(uniq_tag, table_name=tabla)
        op.drop_index(uniq, table_name=tabla)
        _indice_categoria(tabla, uniq, resto, "deleted_at IS NULL")
        op.alter_column(tabla, "category_id", existing_type=sa.UUID(), nullable=False)
        op.drop_constraint(f"{tabla}_tag_id_fkey", tabla, type_="foreignkey")
        op.drop_column(tabla, "tag_id")
