# ShortyLinks

A URL shortener with per-link analytics. Paste a long URL to get a short link and a QR code, then see how many clicks it gets, when they happen and where they come from.

No accounts and no sign-up: anyone can shorten a link, and anyone who has the short code can see its stats.

## Screenshots

![Link analytics dashboard](screenshots/02-analytics-dark.png)

| Shorten a link | My Links |
| --- | --- |
| ![Shorten page with the new short link and QR code](screenshots/01-shorten-success-light.png) | ![My Links history with status filters](screenshots/03-my-links-light.png) |

| Light theme | Mobile |
| --- | --- |
| ![Link analytics in the light theme](screenshots/02-analytics-light.png) | <img src="screenshots/05-mobile-analytics-dark.png" alt="Link analytics on a phone" width="260"> |

*The screenshots use demo data.*

## Features

- **Short links**: a random 6-character code, or a custom alias you choose
- **Optional expiry**: quick picks (1 hour, 1 day, 7 days, 30 days) or any date and time
- **QR code** for every link, generated in the browser and downloadable as a PNG
- **Analytics**: total clicks, clicks today, peak hour, clicks per day and per hour, top referrers, and the last 10 clicks with browser, OS and referrer
- **My Links**: a history of the links created in this browser, with search, status filters (Active, Expired, Deleted, Unavailable), copy, open and delete
- **Lookup**: paste a short code or a full short URL to see its stats
- **Rate limiting** per IP (2 links per minute, 10 per hour), with a live countdown in the UI
- **Light and dark themes** and a responsive layout down to phone width

## Tech stack

| Part     | Technology                                              |
| -------- | ------------------------------------------------------- |
| Backend  | Java 25, Spring Boot 4.2 (Web MVC, Validation), Lombok  |
| Cache    | Redis (redirect cache and rate-limit counters)          |
| Frontend | Angular 22 (standalone components, signals), plain CSS  |
| Build    | Gradle wrapper, Angular CLI / npm                       |

## Project structure

```
shortylinks/
├── backend/                     Spring Boot API (port 8080)
│   └── src/main/java/com/shortylinks/shortylinks/
│       ├── controllers/         REST endpoints
│       ├── services/            URL shortening, analytics, rate limiting
│       ├── dto/  models/        Request/response and domain types
│       ├── configs/             CORS, Redis, scheduled cleanup
│       └── exceptions/          Consistent { "error": ... } responses
└── frontend/shortylinks/        Angular app (port 4200)
    └── src/app/
        ├── core/                API client, link history, rate limit, QR encoder
        ├── shared/              Icons, toasts, dialogs, badges, QR component
        └── pages/               Shorten, My Links, Lookup, Analytics
```

## Getting started

### Prerequisites

- **JDK 25**
- **Node.js 22+** and npm
- **Redis** on `localhost:6379` (optional, see below)

The easiest way to run Redis is Docker:

```bash
docker run -d --name shortylinks-redis -p 6379:6379 redis:7
```

The app still works without Redis: redirects are served from memory and the rate limiter falls back to an in-memory store. You will see warnings in the backend log.

### 1. Start the backend

```bash
cd backend
./gradlew bootRun        # on Windows: gradlew.bat bootRun
```

The API runs at `http://localhost:8080/api`.

### 2. Start the frontend

```bash
cd frontend/shortylinks
npm install
npm start
```

Open `http://localhost:4200`.

## Configuration

Backend settings live in `backend/src/main/resources/application.yaml`:

| Key                                         | Default                 | Meaning                                    |
| ------------------------------------------- | ----------------------- | ------------------------------------------ |
| `server.port`                               | `8080`                  | API port                                   |
| `spring.data.redis.host` / `port`           | `localhost` / `6379`    | Redis connection                           |
| `shortyLink.base-url`                       | `http://localhost:8080` | Used to build the short URLs               |
| `shortyLink.short-code.length`              | `6`                     | Length of generated codes                  |
| `shortyLink.rate-limit.requests-per-minute` | `2`                     | Links one IP can create per minute         |
| `shortyLink.rate-limit.requests-per-hour`   | `10`                    | Links one IP can create per hour           |
| `shortyLink.cache.ttl-minutes`              | `30`                    | How long a redirect stays cached in Redis  |
| `shortyLink.cleanup.interval-minuites`      | `5`                     | How often expired links are deactivated    |

The frontend's API address is set in `frontend/shortylinks/src/app/core/config.ts`. Allowed CORS origins are in `backend/.../configs/WebConfig.java`.

## API

Base URL: `http://localhost:8080/api`. Dates are ISO local date-times without a timezone, e.g. `2026-12-14T10:15:30`. Errors are always returned as `{ "error": "..." }`.

| Method   | Path                  | Description                                                   |
| -------- | --------------------- | ------------------------------------------------------------- |
| `POST`   | `/shorten`            | Create a short link                                           |
| `GET`    | `/{code}`             | Redirect (302) to the original URL and record the click       |
| `GET`    | `/stats/{code}`       | Status and click count for one link                           |
| `POST`   | `/stats/batch`        | Stats for up to 100 codes at once                             |
| `GET`    | `/analytics/{code}`   | Full analytics: clicks by day, hour and referrer, recent clicks |
| `DELETE` | `/delete/{code}`      | Deactivate a link (its analytics stay readable)               |
| `GET`    | `/rate-limit`         | The caller's remaining quota                                  |

### Examples

Create a link:

```bash
curl -X POST http://localhost:8080/api/shorten \
  -H "Content-Type: application/json" \
  -d '{"originalUrl": "https://angular.dev/guide/signals", "customAlias": "signals", "expiresAt": "2026-12-31T23:59:00"}'
```

```json
{
  "shortUrl": "http://localhost:8080/api/signals",
  "shortCode": "signals",
  "originalUrl": "https://angular.dev/guide/signals",
  "createdAt": "2026-12-14T10:15:30.123",
  "expiresAt": "2026-12-31T23:59:00"
}
```

`customAlias` and `expiresAt` are optional. An alias must be 3–32 letters, numbers, `-` or `_`.

Stats for several links:

```bash
curl -X POST http://localhost:8080/api/stats/batch \
  -H "Content-Type: application/json" \
  -d '{"shortCodes": ["signals", "aB3xY9"]}'
```

Each result includes `status`: `ACTIVE`, `EXPIRED` or `DELETED`. Codes the server doesn't know are left out.

When the rate limit is hit, `POST /shorten` returns `429` with a `Retry-After` header:

```json
{
  "error": "Rate limit exceeded",
  "rateLimit": { "minuteLimit": 2, "minuteRemaining": 0, "hourLimit": 10, "hourRemaining": 8, "retryAfterSeconds": 42 }
}
```

## Known limitations

- **Links are stored in memory.** Restarting the backend clears all links and analytics; Redis only caches redirects. Links in a browser's history then show as *Unavailable*.
- **No user accounts.** "My Links" is kept in the browser's local storage, so it's per device and per browser.
- **Country and city** fields exist on click events but are not filled in yet.

## Author

Made by **Malay Jogi**.
