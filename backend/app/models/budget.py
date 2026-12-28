import uuid
from datetime import date

from sqlalchemy import (
    CHAR,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models._base import IdMixin, TimestampMixin


class BudgetBucket(Base, IdMixin, TimestampMixin):
    """Bolsillo: agrupa topes personales y les pone una meta como porcentaje del
    ingreso (50/30/20). Dos niveles: bolsillo -> topes. Solo mide y ordena; no
    mueve plata. `percent` en puntos basicos (5000 = 50%)."""

    __tablename__ = "budget_buckets"

    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    percent: Mapped[int] = mapped_column(Integer, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    # Bolsillo de ahorro: cuenta lo que se pasa a cuentas fuera del presupuesto.
    savings: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))

    __table_args__ = (
        CheckConstraint("percent BETWEEN 0 AND 10000", name="budget_buckets_percent_chk"),
    )


class Budget(Base, IdMixin, TimestampMixin):
    """Asignacion mensual a un sobre (categoria) para un mes (period_start = dia
    1). Los sobres son mensuales; el arrastre vive en la categoria (rollover) y
    la asignacion recurrente en budget_rules. Ver ESPECIFICACION 3.6 y 0004."""

    __tablename__ = "budgets"

    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id"))
    # Un tope es de una categoria (sobre) O de una etiqueta (solo mide, no reserva
    # plata): exactamente una de las dos (budgets_destino_chk).
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("categories.id"))
    tag_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tags.id"))
    bucket_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("budget_buckets.id"))
    # Si viene, el tope es un % (puntos basicos) de la meta de su bolsillo y `amount`
    # se ignora: el cliente lo calcula con el ingreso del mes.
    percent: Mapped[int | None] = mapped_column(Integer)
    # Primer dia del mes.
    period_start: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(CHAR(3), nullable=False)

    __table_args__ = (
        # Unico parcial (respeta borrado logico, ver 0003) y NULLS NOT DISTINCT:
        # con group_id NULL (fase 1) un unique comun no deduplicaria.
        #
        # `currency` es parte de la clave: el sobre es categoria + moneda + mes
        # (ver 0005). `Viaje 2027` puede tener sobre en pesos para lo local y en
        # dolares para los pasajes, y son dos sobres distintos.
        Index(
            "budgets_uniq",
            "owner_id",
            "group_id",
            "category_id",
            "currency",
            "period_start",
            unique=True,
            postgresql_where=text("deleted_at IS NULL AND category_id IS NOT NULL"),
            postgresql_nulls_not_distinct=True,
        ),
        # Lo mismo para los topes por etiqueta (category_id NULL no los deduplicaria).
        Index(
            "budgets_tag_uniq",
            "owner_id",
            "group_id",
            "tag_id",
            "currency",
            "period_start",
            unique=True,
            postgresql_where=text("deleted_at IS NULL AND tag_id IS NOT NULL"),
            postgresql_nulls_not_distinct=True,
        ),
        CheckConstraint("(category_id IS NULL) <> (tag_id IS NULL)", name="budgets_destino_chk"),
        CheckConstraint("percent BETWEEN 0 AND 10000", name="budgets_percent_chk"),
    )


class BudgetRule(Base, IdMixin, TimestampMixin):
    """Asignacion recurrente a un sobre: cada mes, el sistema crea la fila de
    budgets del mes con este monto si todavia no existe una (no pisa lo asignado
    a mano). Reemplaza al viejo default_budget; se aplica desde /recurring/run.
    Ver ESPECIFICACION 3.6 y decision 0004."""

    __tablename__ = "budget_rules"

    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id"))
    category_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("categories.id"))
    tag_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tags.id"))
    bucket_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("budget_buckets.id"))
    percent: Mapped[int | None] = mapped_column(Integer)
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(CHAR(3), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))

    __table_args__ = (
        # Una regla por (sobre) y el sobre incluye la moneda (ver 0005): un mismo
        # sobre puede tener asignacion recurrente en pesos y en dolares. Unico
        # parcial que respeta el borrado logico y NULLS NOT DISTINCT por el
        # group_id NULL de fase 1 (ver 0003).
        Index(
            "budget_rules_uniq",
            "owner_id",
            "group_id",
            "category_id",
            "currency",
            unique=True,
            postgresql_where=text("deleted_at IS NULL AND category_id IS NOT NULL"),
            postgresql_nulls_not_distinct=True,
        ),
        Index(
            "budget_rules_tag_uniq",
            "owner_id",
            "group_id",
            "tag_id",
            "currency",
            unique=True,
            postgresql_where=text("deleted_at IS NULL AND tag_id IS NOT NULL"),
            postgresql_nulls_not_distinct=True,
        ),
        CheckConstraint(
            "(category_id IS NULL) <> (tag_id IS NULL)", name="budget_rules_destino_chk"
        ),
        CheckConstraint("percent BETWEEN 0 AND 10000", name="budget_rules_percent_chk"),
    )


class Goal(Base, IdMixin, TimestampMixin):
    __tablename__ = "goals"

    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    group_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("groups.id"))
    name: Mapped[str] = mapped_column(Text, nullable=False)
    target_amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(CHAR(3), nullable=False)
    target_date: Mapped[date | None] = mapped_column(Date)
    account_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("accounts.id"))
    archived: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
