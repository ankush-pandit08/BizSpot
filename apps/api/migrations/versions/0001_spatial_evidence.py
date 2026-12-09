from alembic import op

revision = "0001_spatial_evidence"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    op.execute("""
        CREATE TABLE data_sources (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            name text NOT NULL,
            url text NOT NULL UNIQUE,
            license text NOT NULL
        )
    """)
    op.execute("""
        CREATE TABLE source_observations (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            source_id bigint NOT NULL REFERENCES data_sources(id),
            external_id text NOT NULL,
            category text NOT NULL,
            location geometry(Point, 4326) NOT NULL,
            dataset_timestamp timestamptz NOT NULL,
            retrieved_at timestamptz NOT NULL,
            observed_on date,
            UNIQUE (source_id, external_id, dataset_timestamp)
        )
    """)
    op.execute("""
        CREATE INDEX source_observations_location_gist
        ON source_observations USING GIST (location)
    """)


def downgrade() -> None:
    op.drop_table("source_observations")
    op.drop_table("data_sources")
