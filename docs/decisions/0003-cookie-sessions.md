# 0003: Cookie sessions instead of JWTs

**Status:** accepted, December 2026

## Context

The web app and the API are served from the same origin. Users must be able to log out everywhere, for example after losing a phone.

## Decision

A login creates a 256-bit random token, sent as an `httpOnly`, `SameSite=Lax` cookie. The database stores only the token's SHA-256 hash, with an expiry of 30 days. Each request looks up the session.

## Why not JWTs

A JWT cannot be revoked before it expires without a server-side deny list, which brings back the database lookup a JWT is meant to avoid. Storing a JWT where JavaScript can read it also exposes it to XSS. For a single-origin app, a session cookie is simpler and safer.

## Consequences

- One indexed primary-key lookup per request, negligible at this scale.
- Logout deletes the session row; deleting all of a user's rows logs them out everywhere.
- `SameSite=Lax` blocks cross-site POSTs, which covers CSRF for the JSON API.
