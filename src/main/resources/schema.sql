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
