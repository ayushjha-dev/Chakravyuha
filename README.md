# Chakravyuha

<p align="center">
  <strong>Serverless Jeopardy-style CTF platform for modern competitions</strong><br/>
  Built for organizers who want speed, reliability, and clean operations without managing traditional servers.
</p>

<p align="center">
  <img alt="Node" src="https://img.shields.io/badge/Node.js-18%2B-111111?logo=node.js&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-18-111111?logo=react&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-5-111111?logo=vite&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-111111?logo=supabase&logoColor=white" />
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-Serverless-111111?logo=vercel&logoColor=white" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-111111" />
</p>

<p align="center">
  <a href="#overview">Overview</a> |
  <a href="#feature-matrix">Feature Matrix</a> |
  <a href="#architecture">Architecture</a> |
  <a href="#quick-start">Quick Start</a> |
  <a href="#deployment">Deployment</a> |
  <a href="#api-reference-summary">API</a> |
  <a href="#security-and-hardening">Security</a> |
  <a href="#operations-runbook">Operations</a>
</p>

## Overview
Chakravyuha is a production-ready CTF platform centered around one idea: run strong competitions with minimal platform friction.

- Fast onboarding with SQL-first setup
- No persistent backend server to maintain
- SQL-first provisioning with reproducible migrations
- Integrated player, team, scoring, hint, and admin workflows
- Strong baseline auth and authorization model with role checks
- Practical local setup for rapid testing and iteration

## Positioning

Use this project when you need:

- Fast setup for hackathons, internal security training, or formal CTF events
- Clear API boundaries between player and admin operations
- A flexible serverless architecture that can scale with event traffic

## Feature Matrix

| Domain | Included | Notes |
|---|---|---|
| Authentication | Yes | Supabase email/password auth with JWT-backed sessions |
| Challenge lifecycle | Yes | Category-linked challenge records with visibility control |
| Flag validation | Yes | Server-side checking with per-user per-challenge rate limiting |
| Hints economy | Yes | Unlock-based hints with configurable point costs |
| Team mode | Yes | Team creation and join by invite token |
| Leaderboards | Yes | Users and teams through dedicated DB views |
| Admin tools | Yes | Challenges, hints, announcements, settings, users, and event stats |
| Serverless deployment | Yes | Vercel for API and static frontend delivery |

## Architecture

### Stack Layers

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 18 + Vite | Player and admin interface |
| API | Node.js serverless handlers | Auth validation, business logic, privileged data operations |
| Auth | Supabase Auth | User registration, login, token issuance |
| Database | Supabase PostgreSQL | Core entities, scoring triggers, leaderboard views |
| Hosting | Vercel | API execution and frontend distribution |

### Runtime Request Flow

```mermaid
sequenceDiagram
  participant U as User Browser
  participant F as React Frontend
  participant A as API Handler
  participant S as Supabase Auth
  participant D as Supabase PostgreSQL

  U->>F: Login and open challenge board
  F->>S: Authenticate user
  S-->>F: Access token
  F->>A: API request with bearer token
  A->>S: Validate token and resolve user
  A->>D: Read or mutate CTF data
  D-->>A: Result
  A-->>F: JSON response
  F-->>U: Updated UI state
```

### Project Topology

```text
.
|-- api/
|   |-- admin.js
|   |-- challenges.js
|   |-- hints.js
|   |-- profile.js
|   |-- scoreboard.js
|   `-- submit.js
|-- frontend/
|   |-- src/
|   |   |-- App.jsx
|   |   `-- main.jsx
|   |-- .env.example
|   |-- index.html
|   |-- package.json
|   `-- vite.config.js
|-- supabase/
|   `-- migrations/
|       |-- 001_schema.sql
|       `-- 002_functions.sql
|-- dev-server.js
|-- DOCUMENTATION.md
|-- package.json
`-- vercel.json
```

## Local Development

### Prerequisites

- Node.js 18+
- npm
- Supabase project with API credentials
- Vercel account for production deploys

### Environment Files

Frontend file at frontend/.env.local:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

Root file at .env:

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
```

### Database Provisioning

Run both migrations in Supabase SQL Editor in this order:

1. supabase/migrations/001_schema.sql
2. supabase/migrations/002_functions.sql

### Install Dependencies

```bash
npm install
cd frontend && npm install
```

### Start in Two Terminals

Terminal A for API server:

```bash
npm run dev
```

Terminal B for frontend dev server:

```bash
cd frontend && npm run dev
```

Default local endpoints:

- Frontend: http://localhost:5173
- API: http://localhost:3000

Vite proxies /api requests to port 3000 during development.

## Quick Start

1. Create Supabase project.
2. Run both SQL migrations.
3. Configure .env and frontend/.env.local.
4. Start API and frontend servers.
5. Register first user account.
6. Promote admin role using make_admin SQL function.
7. Create categories/challenges and begin event testing.

## Admin Bootstrap

After creating the first account, promote it in Supabase SQL Editor:

```sql
SELECT make_admin('you@example.com');
```

Log out and sign in again to refresh role-based frontend state.

## Deployment

### Vercel Build Behavior

This repository is configured to:

- Build frontend with: cd frontend && npm install && npm run build
- Publish static output from: frontend/dist
- Rewrite /api/* to serverless handlers and route remaining paths to index.html

### Required Vercel Environment Variables

- SUPABASE_URL
- SUPABASE_SERVICE_KEY
- VITE_SUPABASE_URL
- VITE_SUPABASE_ANON_KEY

### Deploy Commands

```bash
vercel
vercel --prod
```

## API Reference Summary

All endpoints are mounted under /api and require Authorization: Bearer <access_token>.

| Endpoint | Method | Purpose |
|---|---|---|
| /api/challenges | GET | Return challenge list with solved markers |
| /api/submit | POST | Validate and persist flag submissions |
| /api/hints | GET | Fetch hints for a challenge with lock status |
| /api/hints | POST | Unlock hint and return its content |
| /api/scoreboard | GET | Return leaderboard where type=users\|teams |
| /api/profile | GET | Return player profile and team metadata |
| /api/profile | POST | Create team or join team by token |
| /api/admin | GET/POST/PATCH/DELETE | Admin resource operations by query resource |

## Security And Hardening

### Current Security Controls

- Token verification on protected API routes
- Role verification for all admin operations
- Challenge visibility checks before submissions
- Rate limiting for flag attempts in submit handler
- Server-side points updates through database functions and triggers

### Production Hardening Recommendations

- Replace in-memory rate limiting with Redis or another distributed store
- Restrict CORS origins from wildcard to explicit frontend domains
- Hash or encrypt stored flags if threat model requires DB secrecy
- Add structured request logging and alerting for abuse patterns
- Rotate service credentials regularly and isolate environments

## Operations Runbook

### Pre-Event Checklist

1. Verify all migrations are applied in target environment.
2. Validate admin role assignment for organizer accounts.
3. Confirm challenge visibility and point values.
4. Test hint unlock and score deduction behavior.
5. Validate both user and team leaderboards.
6. Confirm environment variables in production are correct.

### During Event

1. Monitor submission volume and API latency.
2. Use announcements to broadcast schedule and fixes.
3. Keep challenge visibility staged if releasing waves.
4. Track suspicious brute-force behavior in logs.

### Post-Event

1. Export or snapshot leaderboard and submission history.
2. Archive event announcements and settings.
3. Rotate service credentials if environment was widely accessed.
4. Review logs for operational improvements.

## Troubleshooting

| Symptom | Likely Cause | Action |
|---|---|---|
| Invalid token response | Missing or expired session token | Re-authenticate user and retry request |
| Frontend cannot reach API in dev | API server not running on port 3000 | Start npm run dev at repository root |
| Empty challenge board | Challenges not visible or no seeded data | Set is_visible and verify category mapping |
| Hint unlock does not affect score | RPC or trigger migration missing | Re-run 002_functions.sql and verify DB objects |
| Admin panel unavailable | User role not set to admin | Execute make_admin and sign in again |

## Documentation

For deeper technical and schema-level details, see DOCUMENTATION.md.

## Tech Stack

- React 18
- Vite 5
- Node.js serverless style handlers
- Supabase Auth and PostgreSQL
- Vercel hosting and serverless runtime

## License

MIT
