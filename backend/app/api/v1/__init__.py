from fastapi import APIRouter

from app.api.v1.accounts import router as accounts_router
from app.api.v1.attachments import router as attachments_router
from app.api.v1.auth import router as auth_router
from app.api.v1.budget_buckets import router as budget_buckets_router
from app.api.v1.budget_rules import router as budget_rules_router
from app.api.v1.budgets import router as budgets_router
from app.api.v1.categories import router as categories_router
from app.api.v1.debts import router as debts_router
from app.api.v1.exchange_rates import router as exchange_rates_router
from app.api.v1.goals import router as goals_router
from app.api.v1.groups import router as groups_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.payment_methods import router as payment_methods_router
from app.api.v1.payment_methods import router_pma as payment_method_accounts_router
from app.api.v1.push import router as push_router
from app.api.v1.recurring import router as recurring_router
from app.api.v1.reminders import router as reminders_router
from app.api.v1.reminders import router_acciones as reminder_actions_router
from app.api.v1.reminders import router_ciclos as reminder_cycles_router
from app.api.v1.rules import router as rules_router
from app.api.v1.servicio import router as servicio_router
from app.api.v1.settlements import router as settlements_router
from app.api.v1.sync import router as sync_router
from app.api.v1.tags import router as tags_router
from app.api.v1.tags import router_tt as transaction_tags_router
from app.api.v1.templates import router as templates_router
from app.api.v1.transaction_payers import router as transaction_payers_router
from app.api.v1.transaction_payers import router_acciones as payment_actions_router
from app.api.v1.transaction_splits import router as transaction_splits_router
from app.api.v1.transactions import router as transactions_router
from app.api.v1.users import router as users_router

# Router raiz de la v1. Cada recurso registra el suyo aca (ver skill nuevo-endpoint).
api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(accounts_router)
api_router.include_router(categories_router)
api_router.include_router(payment_methods_router)
api_router.include_router(payment_method_accounts_router)
api_router.include_router(transactions_router)
api_router.include_router(servicio_router)
api_router.include_router(rules_router)
api_router.include_router(budgets_router)
api_router.include_router(budget_rules_router)
api_router.include_router(budget_buckets_router)
api_router.include_router(exchange_rates_router)
api_router.include_router(groups_router)
api_router.include_router(tags_router)
api_router.include_router(transaction_tags_router)
api_router.include_router(transaction_splits_router)
api_router.include_router(transaction_payers_router)
api_router.include_router(payment_actions_router)
api_router.include_router(settlements_router)
api_router.include_router(notifications_router)
api_router.include_router(templates_router)
api_router.include_router(recurring_router)
api_router.include_router(reminders_router)
api_router.include_router(reminder_cycles_router)
api_router.include_router(reminder_actions_router)
api_router.include_router(goals_router)
api_router.include_router(debts_router)
api_router.include_router(attachments_router)
api_router.include_router(users_router)
api_router.include_router(sync_router)
api_router.include_router(push_router)
