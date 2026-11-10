# Hades — School Events & Notification Center

Team **Hades** submission for aiBEST 2026. A full-stack school events platform where organizers publish events with capacity limits, students register or join a FIFO waitlist, and a separate worker delivers asynchronous email and in-app notifications.

## Problem and solution

School events are often managed manually, updates are easy to miss, and attendance tracking is slow. Hades centralizes event lifecycle management, automatic waitlist promotion, and notification delivery in one system with a web/desktop client.

## Repository layout

```text
school-events-app/
  api/          ASP.NET Core REST API (producer)
  worker/       Background notification consumer
  shared/       Shared realtime contracts
  client/       Next.js web app + Tauri desktop/mobile shell
docs/           Architecture diagrams and presentation deck
```

## Roles and access control

| Role | Capabilities |
|------|----------------|
| **Student** | Browse published events, register/cancel own bookings, view own registrations and waitlist position |
| **Organizer** | Create/edit/publish/cancel own events, view registrations and waitlist for own events |
| **SuperAdmin** | Bootstrap account (seeded), promote users to Organizer |

**Organizer bootstrap:** Public registration always creates a **Student**. Configure `SuperAdminSeed__Email` / `SuperAdminSeed__Password` in `.env`, start the API once to seed SuperAdmin, then promote users via `POST /api/admin/users/promote`.

## Business rules (documented for grading)

### Event visibility
- **Students and anonymous callers** see only `Published` events (enforced server-side on `GET /api/events` and `GET /api/events/{id}`).
- **Organizers** see their own drafts plus all published events.
- **SuperAdmin** sees all events.

### Registration
- Registering for a published event yields **Confirmed** when capacity is available, otherwise **Waitlisted** with FIFO ordering by `created_at`.
- At most **one active registration** per user per event (unique partial index).
- **No overbooking:** a PostgreSQL trigger plus application checks prevent more confirmed seats than capacity, including under concurrent requests.

### Student cancellation
- Students may cancel their own registration at any time **except after check-in** (`Attended` status).
- Cancelling a confirmed seat **automatically promotes** the oldest waitlisted student in the same database transaction.

### Event cancellation
- When an organizer cancels an event: status becomes `Cancelled`, check-in closes, **new registrations are blocked**.
- Existing confirmed/waitlisted registrations remain unchanged; affected users receive `EventCancelled` notifications via the worker.

## Architecture

The API and worker are **separate processes** sharing PostgreSQL and Redis:

1. HTTP handler validates auth and mutates business state inside a DB transaction.
2. Notification jobs are inserted into `notification_jobs` in the **same transaction** (transactional outbox).
3. Transaction commits; API returns quickly.
4. Worker consumes pending jobs, sends email (Brevo SMTP API) and writes in-app inbox + delivery logs.

See [docs/architecture.md](docs/architecture.md) and the diagrams in `docs/`:

- `Concurrency Controls & Overbooking Defenses.png`
- `Asynchronous Notification Engine Topology.png`
- `Real-Time Security & Role Revocation Side-Channel.png`

Presentation deck: [docs/Team Hades.pdf](docs/Team%20Hades.pdf)

## Domain events (notification job types)

At least these types flow end-to-end (API → outbox → worker → email/inbox):

- `RegistrationConfirmed`
- `RegistrationWaitlisted`
- `WaitlistPromoted`
- `RegistrationCancelled`
- `EventPublished`
- `EventCancelled`

Jobs use **idempotency keys** and delivery logs so retries do not duplicate user-visible notifications.

## Running locally

### Prerequisites
- Docker + Docker Compose
- PostgreSQL reachable via `DB_*` variables in `school-events-app/.env`
- External Docker network `shared-network` (or adjust `docker-compose.yml`)

### Start API + worker + Redis

```bash
cd school-events-app
docker compose up --build
```

- API: `http://localhost:8080`
- Swagger (Development): `http://localhost:8080/swagger`
- Health: `GET /health`, readiness: `GET /ready`

### Client

```bash
cd school-events-app/client
npm install
npm run dev
```

Environment variables: [docs/auth-env-vars.md](docs/auth-env-vars.md)

## Core REST surface

All routes are prefixed with `/api`.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/auth/register` | Register student account |
| POST | `/auth/login` | Login, returns JWT |
| GET | `/users/me` | Current user profile |
| PUT | `/users/me` | Update display name |
| GET | `/events` | List events (role-filtered) |
| GET | `/events/{id}` | Event details |
| POST | `/events` | Organizer: create event |
| PUT | `/events/{id}` | Organizer: update own event |
| POST | `/events/{id}/publish` | Draft → Published |
| POST | `/events/{id}/cancel` | Cancel event |
| POST | `/events/{id}/registrations` | Student: register |
| DELETE | `/registrations/{id}` | Student: cancel own registration |
| GET | `/registrations/me` | Student: own registrations |
| GET | `/events/{id}/registrations` | Organizer: confirmed list |
| GET | `/events/{id}/waitlist` | Organizer: FIFO waitlist |

Example requests: [school-events-app/api/api.http](school-events-app/api/api.http)

## Demo script (presentation)

1. Organizer logs in, creates a **draft**, opens **student preview**, publishes.
2. Student registers → **confirmed** notification appears in inbox/email.
3. Fill capacity; next student is **waitlisted** with position.
4. Confirmed student **cancels** → next waitlisted student is **promoted** (`WaitlistPromoted` job).
5. Show `notification_jobs` / delivery logs / in-app inbox to prove async worker processing.

## Security notes

- Passwords stored with ASP.NET `IPasswordHasher` (slow hash, not reversible encryption).
- EF Core parameterized queries; DTO validation on input.
- Authorization checks role and ownership on every sensitive read/write.
- Event management re-validates current role via HybridCache/Redis to support role revocation.

## Team

Eugene Voronko, Александър Петров, Станимир Кирязов, Пресиян Танчев, Александър Георгиев, Георги Димов, Олександр Виниченко
