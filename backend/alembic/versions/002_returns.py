"""Return inspection, provider tracking, invoice archive and delivery failures."""

import sqlalchemy as sa

from alembic import op

revision = "002_returns"
down_revision = "884c15dd6d0f"


def upgrade():
    op.add_column(
        "refunds",
        sa.Column(
            "item", sa.Integer, sa.ForeignKey("order_items.id", ondelete="RESTRICT")
        ),
    )
    op.create_index("ix_refunds_item", "refunds", ["item"])
    op.add_column("refunds", sa.Column("units", sa.Integer))
    op.add_column(
        "refunds",
        sa.Column("restock", sa.Boolean, nullable=False, server_default="false"),
    )
    op.add_column("refunds", sa.Column("provider_id", sa.Text, unique=True))
    op.create_check_constraint(
        "return_quantity",
        "refunds",
        "(item IS NULL AND units IS NULL) OR (item IS NOT NULL AND units IS NOT NULL AND units>0)",
    )
    op.add_column(
        "outbox_events",
        sa.Column("failures", sa.Integer, nullable=False, server_default="0"),
    )
    op.create_table(
        "invoices",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "order_id",
            sa.Integer,
            sa.ForeignKey("orders.id", ondelete="RESTRICT"),
            nullable=False,
            unique=True,
        ),
        sa.Column("content", sa.Text, nullable=False),
    )
    op.create_index("ix_invoices_order_id", "invoices", ["order_id"])


def downgrade():
    op.drop_table("invoices")
    op.drop_column("outbox_events", "failures")
    op.drop_constraint("return_quantity", "refunds", type_="check")
    for col in ["item", "units", "restock", "provider_id"]:
        op.drop_column("refunds", col)
