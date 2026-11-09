CREATE TABLE IF NOT EXISTS app_users (
    id UUID PRIMARY KEY,
    display_name VARCHAR(120) NOT NULL,
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255),
    role VARCHAR(40) NOT NULL,
    registered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE app_users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS phone VARCHAR(40) NOT NULL DEFAULT '';
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE app_users SET registered_at = CURRENT_TIMESTAMP WHERE registered_at IS NULL;

CREATE TABLE IF NOT EXISTS school_events (
    id UUID PRIMARY KEY,
    organizer_id UUID NOT NULL,
    title VARCHAR(120) NOT NULL,
    description VARCHAR(2000) NOT NULL,
    category VARCHAR(80) NOT NULL,
    starts_at TIMESTAMP NOT NULL,
    ends_at TIMESTAMP NOT NULL,
    location VARCHAR(160) NOT NULL,
    capacity INTEGER NOT NULL,
    ticket_price DECIMAL(10,2) NOT NULL DEFAULT 0,
    status VARCHAR(40) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_school_events_organizer
        FOREIGN KEY (organizer_id) REFERENCES app_users(id)
);

ALTER TABLE school_events ADD COLUMN IF NOT EXISTS ticket_price DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE school_events ADD COLUMN IF NOT EXISTS lock_version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE school_events ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL;
ALTER TABLE school_events ADD COLUMN IF NOT EXISTS deleted_by UUID NULL;
ALTER TABLE school_events ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMP NULL;

CREATE TABLE IF NOT EXISTS registrations (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    event_id UUID NOT NULL,
    status VARCHAR(40) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    confirmed_at TIMESTAMP,
    cancelled_at TIMESTAMP,
    CONSTRAINT fk_registrations_user
        FOREIGN KEY (user_id) REFERENCES app_users(id),
    CONSTRAINT fk_registrations_event
        FOREIGN KEY (event_id) REFERENCES school_events(id)
);

CREATE INDEX IF NOT EXISTS idx_registrations_user
    ON registrations(user_id);

CREATE INDEX IF NOT EXISTS idx_registrations_event
    ON registrations(event_id);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    event_id UUID NOT NULL,
    notification_type VARCHAR(60) NOT NULL,
    title VARCHAR(200) NOT NULL,
    body VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id) REFERENCES app_users(id),
    CONSTRAINT fk_notifications_event
        FOREIGN KEY (event_id) REFERENCES school_events(id)
);

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_notifications_user
    ON notifications(user_id);

CREATE TABLE IF NOT EXISTS online_meetings (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    room_name VARCHAR(100) NOT NULL UNIQUE,
    created_by UUID NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_online_meetings_event
        FOREIGN KEY (event_id) REFERENCES school_events(id),
    CONSTRAINT fk_online_meetings_creator
        FOREIGN KEY (created_by) REFERENCES app_users(id)
);

-- Audit history (task 02)
CREATE TABLE IF NOT EXISTS audit_log (
    id UUID PRIMARY KEY,
    occurred_at TIMESTAMP NOT NULL,
    actor_id UUID,
    actor_name VARCHAR(120) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id UUID,
    action VARCHAR(60) NOT NULL,
    details VARCHAR(4000) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log(actor_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity_type, entity_id);

-- Revision history (task 08)
CREATE TABLE IF NOT EXISTS event_revisions (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    revision_number BIGINT NOT NULL,
    snapshot VARCHAR(6000) NOT NULL,
    changed_by UUID,
    changed_by_name VARCHAR(120) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    note VARCHAR(200) NOT NULL,
    CONSTRAINT fk_revisions_event FOREIGN KEY (event_id) REFERENCES school_events(id)
);

CREATE INDEX IF NOT EXISTS idx_revisions_event ON event_revisions(event_id, revision_number);

-- Attachments (task 05)
CREATE TABLE IF NOT EXISTS attachments (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    uploader_id UUID NOT NULL,
    original_name VARCHAR(180) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    size_bytes BIGINT NOT NULL,
    stored_name VARCHAR(120) NOT NULL UNIQUE,
    uploaded_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_attachments_event FOREIGN KEY (event_id) REFERENCES school_events(id),
    CONSTRAINT fk_attachments_uploader FOREIGN KEY (uploader_id) REFERENCES app_users(id)
);

CREATE INDEX IF NOT EXISTS idx_attachments_event ON attachments(event_id);

-- Comments (task 12)
CREATE TABLE IF NOT EXISTS comments (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    author_id UUID NOT NULL,
    parent_id UUID,
    body VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    edited_at TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_comments_event FOREIGN KEY (event_id) REFERENCES school_events(id),
    CONSTRAINT fk_comments_author FOREIGN KEY (author_id) REFERENCES app_users(id)
);

CREATE INDEX IF NOT EXISTS idx_comments_event ON comments(event_id, created_at);

-- Favorites and collections (task 13)
CREATE TABLE IF NOT EXISTS event_favorites (
    user_id UUID NOT NULL,
    event_id UUID NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT pk_event_favorites PRIMARY KEY (user_id, event_id),
    CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES app_users(id),
    CONSTRAINT fk_favorites_event FOREIGN KEY (event_id) REFERENCES school_events(id)
);

CREATE TABLE IF NOT EXISTS event_collections (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL,
    name VARCHAR(120) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_collections_owner FOREIGN KEY (owner_id) REFERENCES app_users(id)
);

CREATE TABLE IF NOT EXISTS event_collection_items (
    collection_id UUID NOT NULL,
    event_id UUID NOT NULL,
    added_at TIMESTAMP NOT NULL,
    CONSTRAINT pk_collection_items PRIMARY KEY (collection_id, event_id),
    CONSTRAINT fk_items_collection FOREIGN KEY (collection_id) REFERENCES event_collections(id) ON DELETE CASCADE,
    CONSTRAINT fk_items_event FOREIGN KEY (event_id) REFERENCES school_events(id)
);

-- Workflow decision history (task 09)
CREATE TABLE IF NOT EXISTS event_decisions (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    actor_id UUID,
    actor_name VARCHAR(120) NOT NULL,
    from_status VARCHAR(40) NOT NULL,
    to_status VARCHAR(40) NOT NULL,
    decided_at TIMESTAMP NOT NULL,
    advanceable BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT fk_decisions_event FOREIGN KEY (event_id) REFERENCES school_events(id)
);

-- Reminder run log (task 10)
CREATE TABLE IF NOT EXISTS reminder_log (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    sent_at TIMESTAMP NOT NULL,
    notification_id UUID,
    runner VARCHAR(60) NOT NULL,
    CONSTRAINT fk_reminders_event FOREIGN KEY (event_id) REFERENCES school_events(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminders_event_once ON reminder_log(event_id);

-- Overdue event processing log (task 10)
CREATE TABLE IF NOT EXISTS overdue_log (
    event_id UUID PRIMARY KEY,
    processed_at TIMESTAMP NOT NULL,
    CONSTRAINT fk_overdue_event FOREIGN KEY (event_id) REFERENCES school_events(id)
);

-- Persisted user preferences (task 14)
CREATE TABLE IF NOT EXISTS user_preferences (
    user_id UUID PRIMARY KEY,
    theme VARCHAR(20) NOT NULL DEFAULT 'light',
    locale VARCHAR(10) NOT NULL DEFAULT 'en',
    page_size INT NOT NULL DEFAULT 10,
    notification_channel VARCHAR(30) NOT NULL DEFAULT 'IN_APP',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_preferences_user FOREIGN KEY (user_id) REFERENCES app_users(id)
);
