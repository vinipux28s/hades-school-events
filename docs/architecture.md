# Architecture — School Events & Notification Center

## System overview

Hades uses a **modular monolith** split into two runnable processes:

| Process | Responsibility |
|---------|----------------|
| **API** (`school-events-app/api`) | REST endpoints, auth, business transactions, outbox producer |
| **Worker** (`school-events-app/worker`) | Notification consumer, email delivery, in-app inbox writes |

Both share:

- **PostgreSQL** — users, events, bookings, notification jobs, delivery logs, inbox
- **Redis** — role cache (HybridCache L2), SSE fan-out, realtime pub/sub

This satisfies the grading requirement for producer/consumer separation without microservice overhead.

## Request flow (registration example)

```text
Client POST /api/events/{id}/registrations
  → JWT auth + student role check
  → BEGIN TRANSACTION
  → INSERT booking (Confirmed or Waitlisted)
  → INSERT notification_jobs row (RegistrationConfirmed / RegistrationWaitlisted)
  → COMMIT
  → pg_notify('outbox_inserted') wakes worker
  → HTTP 201 returned (no email SMTP call in request thread)

Worker
  → SELECT pending jobs (batch size 50)
  → Mark Processing → send Brevo email + write inbox + delivery log
  → Mark Sent (or Failed with retry/backoff, max 5 attempts)
```

## Transactional outbox

Notification jobs are staged in the **same EF Core transaction** as business writes (registrations, cancellations, publish/cancel). If the transaction rolls back, no orphaned jobs are emitted.

After commit, the API signals the worker via `pg_notify` on channel `outbox_inserted`. The worker also polls on an interval and recovers stale `Processing` jobs.

## Concurrency and overbooking defenses

Three layers prevent confirmed-seat overbooking:

1. **Application logic** — counts confirmed + attended seats before assigning status.
2. **Partial unique index** — one active booking per `(event_id, user_id)` for Confirmed/Waitlisted/Attended.
3. **PostgreSQL trigger** `trg_bookings_capacity_guard` — raises if confirmed count would exceed event capacity on insert/update.

Waitlist promotion on cancel runs in the **same transaction** as the cancellation update so freed seats are reassigned immediately.

Capacity decreases on published events use a **Serializable** transaction with `LOCK TABLE bookings IN ACCESS EXCLUSIVE MODE` before demoting excess confirmed students.

See: [Concurrency Controls & Overbooking Defenses.png](Concurrency%20Controls%20%26%20Overbooking%20Defenses.png)

## Database design and performance

### Core tables
- `users`, `user_identities` — auth and roles
- `events` — draft/published/cancelled lifecycle, capacity, organizer ownership
- `bookings` — registration state machine
- `notification_jobs` — outbox queue with status, attempts, idempotency key
- `notification_delivery_logs` — per-channel delivery audit trail
- `notification_inbox_messages` — in-app notification history

### Indexes (hot paths)
- Bookings by `(event_id, status, created_at, id)` — FIFO waitlist reads and promotion
- Bookings by `(user_id, status, created_at)` — `/registrations/me`
- Notification jobs by status/process time — worker polling
- Unique filtered index on active booking per user/event

Migrations live under `api/Data/Migrations/`.

## Notification reliability

| Concern | Implementation |
|---------|----------------|
| Job states | `Pending` → `Processing` → `Sent` / `Failed` |
| Retries | Exponential backoff, max 5 attempts |
| Idempotency | Unique `idempotency_key` on jobs; delivery dedupe in `notification_delivery_logs` |
| Failure visibility | `LastError` on jobs + structured worker logs |

See: [Asynchronous Notification Engine Topology.png](Asynchronous%20Notification%20Engine%20Topology.png)

## Real-time and security

Role-sensitive operations re-fetch the user's role from HybridCache (Redis-backed) so demoted organizers lose access without waiting for JWT expiry.

In-app notifications stream to clients over SSE (`/api/notifications/stream`) with Redis pub/sub fan-out.

See: [Real-Time Security & Role Revocation Side-Channel.png](Real-Time%20Security%20%26%20Role%20Revocation%20Side-Channel.png)

## Scalability considerations

- **API instances** are stateless; scale horizontally behind a load balancer.
- **Worker instances** can run multiple consumers if job claiming uses row-level locking (current implementation uses status transitions + stale recovery).
- **PostgreSQL** remains the source of truth; connection pooling recommended at scale.
- **Redis** reduces repeated role lookups and powers realtime delivery without polling the database per client.

For the course scope, a single API + single worker deployment meets requirements while demonstrating production-oriented patterns.

## Health checks

- `GET /health` — process liveness
- `GET /ready` — verifies PostgreSQL connectivity and Redis ping

## Optional extensions implemented

- Event search/filter (title, category, date range)
- In-app notification inbox + SSE stream
- OAuth (Google/GitHub) and Tauri desktop/mobile client
- QR check-in and attendance tickets
- Cloudinary event images
