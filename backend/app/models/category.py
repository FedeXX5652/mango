import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models._base import IdMixin, TimestampMixin


class Category(Base, IdMixin, TimestampMixin):
    __tablename__ = "categories"

    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id"))
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("categories.id"))
    name: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    color: Mapped[str | None] = mapped_column(Text)
    icon: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    archived: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))

    # Ajuste de sobre (el sobre ES la categoria, ver 3.6 / 0004).
    # rollover: el saldo arrastra al mes siguiente (sobre de ahorro). La
    # asignacion recurrente va por el sistema de recurrentes, no aca.
    rollover: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))

    # Categoria del sistema (0026, etapa 3): la crea el servidor y la app la
    # reconoce por esta clave, no por el nombre (se puede renombrar). No se
    # borra ni se archiva. NULL = una categoria comun.
    system_key: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        CheckConstraint("kind IN ('expense','income')", name="categories_kind_chk"),
        # Una por usuario y clave, entre las vigentes.
        Index(
            "categories_owner_system_key_uniq",
            "owner_id",
            "system_key",
            unique=True,
            postgresql_where=text("system_key IS NOT NULL AND deleted_at IS NULL"),
        ),
    )


class CategoryRule(Base, IdMixin, TimestampMixin):
    """Regla de la ingesta (0038): que mira (`rule_type` + `match_type` +
    `pattern`) y que hace (las acciones, todas opcionales)."""

    __tablename__ = "category_rules"

    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), nullable=False)
    # Que campo del aviso mira: el comercio, la contraparte (nombre o CUIT) o el
    # texto del debito.
    rule_type: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'merchant'"))
    match_type: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'contains'"))
    pattern: Mapped[str] = mapped_column(Text, nullable=False)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("100"))
    source: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'user'"))

    # Acciones. Con la cuenta resuelta, si hay categoria (o es transferencia) el
    # movimiento se acepta solo.
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("categories.id"))
    payee: Mapped[str | None] = mapped_column(Text)
    # El gasto va a ese grupo, con su reparto por defecto.
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id"))
    # Cambia el tipo (el pago de la tarjeta es una transferencia a esa tarjeta).
    set_kind: Mapped[str | None] = mapped_column(Text)
    transfer_account_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("accounts.id"))
    tag_ids: Mapped[list[str] | None] = mapped_column(JSONB(none_as_null=True))
    # Marca pagado el vencimiento de ese recordatorio con este movimiento.
    reminder_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("reminders.id"))
    # Descarta el aviso: no crea nada.
    ignore: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))

    __table_args__ = (
        CheckConstraint(
            "rule_type IN ('merchant','counterparty','debit_text')",
            name="category_rules_type_chk",
        ),
        CheckConstraint(
            "match_type IN ('exact','contains','regex')", name="category_rules_match_chk"
        ),
        CheckConstraint("source IN ('user','learned','ai')", name="category_rules_source_chk"),
        CheckConstraint(
            "set_kind IS NULL OR set_kind IN ('expense','income','transfer')",
            name="category_rules_kind_chk",
        ),
    )
