-- Enforce the no-overbooking rule inside PostgreSQL.
-- This is required because Event.Capacity versus confirmed booking count is a cross-row,
-- cross-table invariant that cannot be expressed as a plain CHECK or UNIQUE constraint.

CREATE OR REPLACE FUNCTION prevent_confirmed_booking_over_capacity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    event_capacity integer;
    confirmed_count integer;
BEGIN
    IF NEW."Status" <> 'Confirmed' THEN
        RETURN NEW;
    END IF;

    SELECT "Capacity"
    INTO event_capacity
    FROM events
    WHERE "Id" = NEW."EventId"
    FOR UPDATE;

    SELECT COUNT(*)
    INTO confirmed_count
    FROM bookings
    WHERE "EventId" = NEW."EventId"
      AND "Status" = 'Confirmed'
      AND "Id" <> NEW."Id";

    IF confirmed_count >= event_capacity THEN
        RAISE EXCEPTION 'Event % is already full', NEW."EventId"
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_capacity_guard ON bookings;

CREATE TRIGGER trg_bookings_capacity_guard
BEFORE INSERT OR UPDATE OF "Status", "EventId"
ON bookings
FOR EACH ROW
EXECUTE FUNCTION prevent_confirmed_booking_over_capacity();
