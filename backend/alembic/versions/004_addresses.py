"""Keep structured delivery details alongside the checkout address."""

import sqlalchemy as sa

from alembic import op

revision = "004_addresses"
down_revision = "003_profile"


def upgrade():
    op.add_column("addresses", sa.Column("details", sa.JSON()))


def downgrade():
    op.drop_column("addresses", "details")
