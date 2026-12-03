"""add engine_used to jobs

Revision ID: c8d4e2f1a305
Revises: b7c2d9e4a110
Create Date: 2026-12-03 21:56:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "c8d4e2f1a305"
down_revision: Union[str, None] = "b7c2d9e4a110"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("jobs", sa.Column("engine_used", sa.String(length=40), nullable=True))


def downgrade() -> None:
    op.drop_column("jobs", "engine_used")
