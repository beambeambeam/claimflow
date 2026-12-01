-- Receipt Files (SDS §2.2, F-11 contract §4). The bytes live in the S3 bucket under object_key; this table holds what
-- the claim module needs to check, attach, and serve them (ADR-0002). IDs are UUIDv7, generated in Go.

-- +goose Up
CREATE TYPE receipt_file_state AS ENUM ('UPLOADING', 'READY');

CREATE TABLE receipt_files (
    id           UUID PRIMARY KEY,
    object_key   VARCHAR(64)        NOT NULL UNIQUE,
    uploader_id  UUID               NOT NULL REFERENCES "user" (id),
    filename     VARCHAR(255)       NOT NULL,
    content_type VARCHAR(50)        NOT NULL
        CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
    size_bytes   INTEGER            NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
    state        receipt_file_state NOT NULL DEFAULT 'UPLOADING',
    -- An edit replaces a claim's line items, so the module detaches kept files before it deletes the old rows and
    -- attaches them to the new ones. SET NULL only covers a line item deleted some other way.
    line_item_id UUID REFERENCES line_items (id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ        NOT NULL,
    CHECK (line_item_id IS NULL OR state = 'READY')
);

CREATE INDEX receipt_files_line_item_id_idx ON receipt_files (line_item_id);
CREATE INDEX receipt_files_uploader_id_created_at_idx ON receipt_files (uploader_id, created_at);

-- +goose Down
DROP TABLE receipt_files;
DROP TYPE receipt_file_state;
