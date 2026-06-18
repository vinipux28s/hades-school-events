# Authentication environment variables

Use these values in `school-events-app/.env` or your deployment environment.

```env
DB_HOST=localhost
DB_NAME=school_events
DB_USER=postgres
DB_PASS=postgres

Authentication__PublicOrigin=https://api.example.com
Authentication__WebCallbackUrl=https://hades-aibest-2026.vercel.app/callback
Authentication__AppCallbackUrl=hades-app://auth
Authentication__OAuthStateLifetimeMinutes=10

Authentication__Jwt__Issuer=school-events-api
Authentication__Jwt__Audience=school-events-client
Authentication__Jwt__SigningKey=replace-with-a-random-32-byte-minimum-secret
Authentication__Jwt__AccessTokenLifetimeMinutes=60

Authentication__Google__ClientId=
Authentication__Google__ClientSecret=

Authentication__GitHub__ClientId=
Authentication__GitHub__ClientSecret=
```

Provider redirect URIs:

```text
{Authentication__PublicOrigin}/api/auth/callback/google
{Authentication__PublicOrigin}/api/auth/callback/github
```

Client env for the React app:

```env
VITE_API_BASE_URL=https://api.example.com
VITE_AUTH_PLATFORM=web
```

For Tauri desktop builds, use:

```env
VITE_AUTH_PLATFORM=desktop
```
