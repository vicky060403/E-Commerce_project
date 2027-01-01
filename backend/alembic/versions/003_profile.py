"""Optional customer profile details."""

import sqlalchemy as sa

from alembic import op

revision = "003_profile"
down_revision = "002_returns"


def upgrade():
    op.add_column("users", sa.Column("mobile", sa.Text()))
    op.add_column("users", sa.Column("gender", sa.Text()))


def downgrade():
    op.drop_column("users", "gender")
    op.drop_column("users", "mobile")
