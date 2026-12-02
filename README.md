# Ampus — Campus Innovation Platform

> A full-stack college management platform for tracking student achievements, events, team formations, and accreditation analytics. Built for Indian engineering institutions.

---

## Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Database Models](#database-models)
- [Background Jobs](#background-jobs)
- [Client Pages & Routes](#client-pages--routes)
- [Role-Based Access](#role-based-access)
- [Feature Modules (F-0 → F-10)](#feature-modules)
- [Deployment](#deployment)
- [What's Pending](#whats-pending)

---

## Overview

Ampus is a monorepo containing:

| Workspace | Stack | Port |
|---|---|---|
| `Implementation/server` | Node.js · Express · TypeScript · MongoDB | `5000` |
| `Implementation/client` | React · TypeScript · Vite · TailwindCSS | `5173` |

The platform serves four user roles — **student**, **faculty**, **dept_head**, **admin** — each with a distinct set of screens and API access rights.

---

## Tech Stack

### Server
| Layer | Choice |
|---|---|
| Runtime | Node.js 22 + TypeScript 5.5 |
| Framework | Express 4 |
| Database | MongoDB via Mongoose 8 |
| Auth | JWT in `httpOnly` cookie + bcryptjs |
| Validation | Zod |
| AI Extraction | Google Generative AI (Gemini) |
| File uploads & storage | Multer + Cloudinary |
| Email / OTP | Nodemailer |
| CSV import | csv-parse |
| Caching | node-cache |
| Cron jobs | node-cron |
| Rate limiting | express-rate-limit |
| Security & perf | Helmet, CORS, Compression |
| Logging | Morgan (structured JSON in prod) |
| Testing | Vitest + Supertest + mongodb-memory-server |

### Client
| Layer | Choice |
|---|---|
| Framework | React 18 + TypeScript |
| Build tool | Vite + `vite-plugin-pwa` (PWA) |
| Routing | React Router v7 (lazy code-split) |
| Server state | TanStack Query v5 (React Query) |
| Validation | Zod |
| Charts | Recharts |
| Styling | Tailwind CSS + Material Symbols Outlined |
| HTTP client | Axios (`apiClient` wrapper) |

---

## Project Structure

```
Ampus/
├── Implementation/
│   ├── server/
│   │   ├── src/
│   │   │   ├── app.ts               # Express factory
│   │   │   ├── server.ts            # Entry point, DB connect, cron registration
│   │   │   ├── routes.ts            # Central route mounting (F-0 → F-10)
│   │   │   ├── config/              # env, db
│   │   │   ├── models/              # 19 Mongoose models
│   │   │   ├── modules/             # 20 feature modules (routes · service · schema)
│   │   │   ├── jobs/                # 6 background cron jobs
│   │   │   ├── services/            # Shared services (email, AI extraction)
│   │   │   └── shared/              # Middleware (auth, rate-limit, error handler)
│   │   ├── uploads/                 # Proof-of-credential files (dev only)
│   │   └── .env.example
│   └── client/
│       └── src/
│           ├── app/                 # Router + providers
│           ├── features/            # Feature slices (events, teams, credentials…)
│           ├── pages/               # Auth + profile pages
│           ├── components/          # Shared UI (AppBar, BottomNav, Badge…)
│           └── lib/                 # apiClient, hooks
├── UI desktop View and Code/        # Figma reference screens (S1–S12)
└── Documentations/                  # QA walkthrough, API notes
```

---

## Getting Started

### Prerequisites
- Node.js ≥ 18
- MongoDB (local or Atlas)
- A Google AI Studio API key (for Paste-to-Post extraction)

### Server

```bash
cd Implementation/server
cp .env.example .env          # fill in values (see below)
npm install
npm run dev                   # tsx watch — hot reload on port 5000
```

### Client

```bash
cd Implementation/client
npm install
npm run dev                   # Vite HMR on port 5173
```

Open `http://localhost:5173`. The API is proxied to `http://localhost:5000`.

---

## Environment Variables

All variables live in `Implementation/server/.env`. See `.env.example` for the full list.

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret for signing JWTs (≥ 32 chars) |
| `JWT_EXPIRES_IN` | Token lifetime e.g. `30d` |
| `PORT` | Server port (default `5000`) |
| `CLIENT_URL` | Client origin for CORS e.g. `http://localhost:5173` |
| `CLOUDINARY_URL` | Cloudinary connection URL for proof & banner uploads |
| `LLM_API_KEY` | Gemini / Groq API key for Paste-to-Post AI extraction |
| `LLM_MODEL` | Model identifier e.g. `gemini-3.5-flash-lite` |
| `EMAIL_HOST / EMAIL_PORT / EMAIL_USER / EMAIL_PASS / EMAIL_FROM` | Nodemailer SMTP config for OTP & notifications |
| `VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_EMAIL` | Web Push VAPID keys for PWA push notifications |
| `NODE_ENV` | `development` \| `production` \| `test` |

---

## API Reference

Base path: `http://localhost:5000/api/v1`

All endpoints return `{ data: … }` on success and `{ error: { code, message } }` on failure.  
Auth is via `httpOnly` cookie (`token`). Protected routes return `401` if not authenticated.

### F-1 · Auth & Users

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Create account with enrollmentNo + collegeId |
| `POST` | `/auth/verify-otp` | Public | Verify email OTP, receive JWT cookie |
| `POST` | `/auth/resend-otp` | Public | Resend OTP to registered email |
| `POST` | `/auth/login` | Public | Login with enrollmentNo + password |
| `POST` | `/auth/logout` | Auth | Clear JWT cookie |
| `GET` | `/users/me` | Auth | Get own full profile |
| `PUT` | `/users/me` | Auth | Update skills, phone, phoneVisible, allowInvites |
| `GET` | `/users/:id` | Auth | Get public profile (no phone/email) |
| `POST` | `/roster/import` | Admin | Bulk-import students from CSV |

### F-2 · Events

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/events` | Auth | Paginated event feed (cursor-based) with filters |
| `GET` | `/events/my` | Faculty+ | Faculty's own posted events |
| `GET` | `/events/:id` | Auth | Event detail |
| `POST` | `/events` | Faculty+ | Create new event |
| `PUT` | `/events/:id` | Faculty+ | Full update of own event |
| `PATCH` | `/events/:id/publish` | Faculty+ | Publish draft event |
| `PATCH` | `/events/:id/close` | Faculty+ | Close event early |
| `DELETE` | `/events/:id` | Faculty+ | Delete own event |
| `POST` | `/events/:id/bookmark` | Student | Toggle bookmark |
| `GET` | `/proposals` | Auth | List proposals (own for students; all for faculty+) |
| `POST` | `/proposals` | Auth | Submit an event proposal |
| `PATCH` | `/proposals/:id/status` | Faculty+ | Update proposal status (`pending`, `under_review`, `approved`, `declined`) |
| `POST` | `/proposals/:id/comments` | Auth | Add discussion comment on a proposal |

### F-3 · AI Paste-to-Post

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/events/extract` | Faculty+ | Extract structured event fields from pasted WhatsApp/email text using Gemini. Falls back to regex if LLM fails. Returns `{ extracted, uncertainFields, usedFallback }` |

### F-4 · Team Finder

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/events/:id/teams` | Auth | List team posts for an event |
| `GET` | `/teams/my` | Auth | Current user's active team posts |
| `POST` | `/teams` | Student | Create team post for an event |
| `PATCH` | `/teams/:id` | Student | Update/close own team post |
| `GET` | `/links?box=in\|out` | Auth | Inbox / sent link requests |
| `POST` | `/links` | Student | Send join-link to a teammate |
| `PATCH` | `/links/:id` | Auth | Accept / decline a link request |

### F-5 · People, Looking & Safety

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/people` | Auth | Search users by `skills`, `branch`, `year`, `eventId` |
| `PUT` | `/events/:id/looking` | Student | Toggle "looking for team" flag |
| `GET` | `/events/:id/looking` | Auth | List users looking for team on an event |
| `GET` | `/blocks` | Auth | List blocked users |
| `POST` | `/blocks` | Auth | Block a user |
| `DELETE` | `/blocks/:blockedUserId` | Auth | Unblock a user |
| `POST` | `/reports` | Auth | Submit safety / harassment report |

### F-6 · Registrations

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/events/:id/registrations` | Student | Register for an event (solo or team) |
| `GET` | `/registrations/mine` | Student | All registrations for logged-in student |
| `PATCH` | `/registrations/:id` | Student | Update own registration |
| `PATCH` | `/registrations/:id/members/:uid` | Student | Confirm / decline team member |
| `POST` | `/events/:id/tracking` | Student | Track event interest without registering |
| `GET` | `/events/:id/registrations` | Faculty+ | Roster of all registrations for an event |
| `GET` | `/events/:id/registrations/export` | Faculty+ | Download roster as CSV |

### F-7 · Credentials & Participations

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/courses` | Auth | Search course catalogue (NPTEL, AWS, etc.) |
| `POST` | `/courses` | Admin | Add course to catalogue |
| `PATCH` | `/courses/:id/aliases` | Admin | Map unrecognised alias to canonical course |
| `POST` | `/credentials` | Auth | Submit achievement / certificate |
| `GET` | `/credentials/me` | Auth | All own credentials |
| `GET` | `/credentials/pending` | Faculty+ | Pending verification queue |
| `PATCH` | `/credentials/:id` | Auth | Edit/resubmit own credential |
| `PATCH` | `/credentials/:id/verify` | Faculty+ | Approve / reject credential |
| `POST` | `/participations` | Student | Log event participation |
| `PATCH` | `/participations/:id/verify` | Faculty+ | Verify participation record |

### F-8 · Analytics

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/analytics/me` | Auth | Logged-in user's activity points summary |
| `GET` | `/analytics/timeseries` | Auth | Activity points time-series |
| `GET` | `/analytics/leaderboard` | Auth | Institute-wide leaderboard |
| `GET` | `/analytics/department-ranking` | Faculty+ | Ranked list of departments by activity points, participation, credentials |
| `GET` | `/analytics/breakdown/:deptId` | Faculty+ | Per-department breakdown by category and tier (own dept for faculty/dept_head) |
| `GET` | `/analytics/summary` | Admin | College-wide summary (enrolled, verified, points) |
| `GET` | `/analytics/export` | Admin | Export analytics as CSV |

### F-9 · Home Feed & Notifications

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/home` | Auth | Personalised home feed (closing-soon events, bookmarks, squads) |
| `GET` | `/notifications` | Auth | Paginated notification list |
| `PATCH` | `/notifications/:id/read` | Auth | Mark notification read |

### F-10 · Admin & Settings

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/admin/users` | Admin | Paginated user list with status/role filter |
| `PATCH` | `/admin/users/:id/approve` | Admin | Approve pending student account |
| `PATCH` | `/admin/users/:id/suspend` | Admin | Suspend active account |
| `GET` | `/admin/courses/queue` | Admin | Course alias mapping queue |
| `PATCH` | `/admin/courses/queue/:credId` | Admin | Resolve alias mapping |
| `GET` | `/admin/reports` | Admin | Safety reports with status filter |
| `PATCH` | `/admin/reports/:id` | Admin | Update report status (resolved / dismissed) |
| `GET` | `/admin/audit` | Admin | Paginated immutable audit log |
| `GET` | `/settings` | Admin | Get platform-wide settings |
| `PUT` | `/settings` | Admin | Update platform settings |

---

## Database Models

19 Mongoose models in `server/src/models/`:

| Model | Purpose |
|---|---|
| `User` | Students, faculty, dept heads, admins. Stores role, department, skills, phone, OTP status |
| `Dept` | Department master list (code, name) |
| `Roster` | Admin-imported enrolment records (enrollmentNo → collegeId mapping) |
| `Otp` | Time-limited OTP codes for email verification |
| `Event` | Event document — title, type, eligibility, deadline, coordinators, postedBy, counters |
| `EventProposal` | Student/club event proposals with review status and discussion comments |
| `Bookmark` | User ↔ Event bookmark junction |
| `TeamPost` | Squad formation post for an event — required skills, size, status |
| `TeamLink` | Join request between two students — status: pending / accepted / declined / expired |
| `LookingFlag` | "I'm looking for a team" flag — User ↔ Event, expires at event deadline |
| `Registration` | Student/team registration for an event — members, status, OD pass |
| `Course` | Course catalogue (NPTEL, AWS, etc.) with canonical name and aliases |
| `Credential` | Student achievement submission — course, tier, proof file, verification status |
| `Participation` | Event participation record — linked to event, verified by faculty |
| `Block` | User A blocked User B — enforced in people search & links |
| `Report` | Safety / harassment report — reporter, target, type, status |
| `Notification` | Push notification — userId, type, payload, read flag |
| `Setting` | Key-value platform settings (singleton) — managed by admin |
| `AuditLog` | Immutable log of all admin actions (userId, action, target, timestamp) |

---

## Background Jobs

6 cron jobs registered in `server.ts` using `node-cron`:

| Job | Schedule | What it does |
|---|---|---|
| `closeEvents` | Daily 00:05 | Auto-close published events whose `deadline` has passed |
| `closeTeamPosts` | Daily 00:05 | Mark team posts as `closed` when their event closes |
| `expireLinks` | Daily 00:10 | Expire pending team link requests older than 7 days |
| `lockRegistrations` | Daily 00:15 | Lock `submitted` registrations once the event deadline passes |
| `spotCheck` | 1st of month 03:00 | Randomly spot-checks ~10% of verified credentials for anti-tamper audit |
| `deadlineReminders` | Hourly | Send push notifications at 48h and 4h before each event deadline |

---

## Client Pages & Routes

All pages are lazy-loaded (code-split per route). Auth is enforced by `<ProtectedRoute>`.

| Route | Page | Roles |
|---|---|---|
| `/login` | LoginPage | Public |
| `/register` | RegisterPage | Public |
| `/verify` | OtpPage | Public |
| `/profile` | ProfilePage | All |
| `/home` | HomePage | All |
| `/events` | EventFeedPage | All |
| `/events/new` | FacultyPostEventPage | Faculty+ |
| `/events/my` | MyEventsPage | Faculty+ |
| `/events/paste` | PasteToPostPage | Faculty+ |
| `/events/:id` | EventDetailPage | All |
| `/events/:id/edit` | FacultyEditEventPage | Faculty+ |
| `/events/:id/teams` | TeamPostsPage | Student |
| `/events/:id/looking` | LookingListPage | Student |
| `/events/:id/roster` | FacultyRosterPage | Faculty+ |
| `/teams` | TeamFinderPage | All |
| `/teams/requests` | TeamCommandHubPage | All |
| `/teams/inbox` | LinkInboxPage | Student |
| `/teams/people` | PeopleSearchPage | Student |
| `/badges` | MyAchievementsPage | All |
| `/achievements/add` | AddAchievementPage | All |
| `/participations/add` | AddParticipationPage | Student |
| `/verify` | FacultyVerificationQueuePage | Faculty+ |
| `/analytics` | DepartmentRankingPage | Dept Head+ |
| `/analytics/:deptId` | BreakdownPage | Dept Head+ |
| `/dept/dashboard` | DepartmentDashboardPage | Dept Head+ |
| `/leaderboard` | CollegeLeaderboardPage | Admin |
| `/notifications` | NotificationsPage | All |
| `/admin` | AdminDashboardPage | Admin |
| `/admin/users` | UserManagementPage | Admin |
| `/admin/courses/queue` | CourseAliasQueuePage | Admin |
| `/admin/settings` | SettingsPage | Admin |
| `/admin/reports` | SafetyReportsPage | Admin |
| `/admin/audit` | AuditLogPage | Admin |

---

## Role-Based Access

| Role | Who | Key Permissions |
|---|---|---|
| `student` | Enrolled students | Browse events, register, form teams, submit credentials |
| `faculty` | Teaching staff | Post events, verify credentials, view roster |
| `dept_head` | HOD-level faculty | All faculty permissions + analytics for own department |
| `admin` | Platform administrator | Full access — user management, settings, audit log, college leaderboard |

---

## Feature Modules

| Module | Status | Notes |
|---|---|---|
| **F-0** Health | ✅ Done | `GET /api/v1/health` |
| **F-1** Auth & Profiles | ✅ Done | Register → OTP → Login → JWT cookie. Profile edit. CSV roster import |
| **F-2** Events | ✅ Done | Full CRUD, feed with cursor pagination, bookmarks, home feed |
| **F-3** AI Paste-to-Post | ✅ Done | Gemini extraction with regex fallback, uncertainty flags |
| **F-4** Team Finder | ✅ Done | Team posts, join-link requests (inbox/sent), command hub |
| **F-5** People, Looking, Safety | ✅ Done | Skill/branch/year search, looking flags, blocks, reports |
| **F-6** Registrations | ✅ Done | Solo & team registration, member confirmation, faculty roster + CSV export |
| **F-7** Credentials & Achievements | ✅ Done | Certificate upload (multer), course catalogue, faculty verification queue, activity points |
| **F-8** Analytics | ✅ Done | Department ranking, breakdown, `/me`, `/timeseries`, `/leaderboard`, summary & CSV export |
| **F-9** Notifications & Home Feed | ✅ Done | Paginated notifications, home feed API |
| **F-10** Admin | ✅ Done | User approve/suspend, audit log, course alias queue, safety reports, platform settings |

---

## Deployment

- **Client (PWA):** Deployed on **Vercel** (`Implementation/client/vercel.json` rewrites `/api/*` to `https://ampus-api.whymanas.tech/api/*` and falls back to `/index.html`).
- **Server (REST API):** Deployed on **Render** (`ampus-api.whymanas.tech`), connected to **MongoDB Atlas** and **Cloudinary** for media storage.

---

## What's Pending

Optional / future department-cohort analytics endpoints (if needed beyond `/analytics/department-ranking`, `/analytics/breakdown/:deptId`, `/analytics/leaderboard`, and `/analytics/timeseries`):

| Endpoint | Feeds |
|---|---|
| `GET /analytics/dept/:id/summary` | KPIs (verified certs, participation rate, activity points) |
| `GET /analytics/dept/:id/by-track` | Track-wise participation breakdown |
| `GET /analytics/dept/:id/monthly-points` | Activity points time-series for sparkline |
| `GET /analytics/dept/:id/cohorts` | Enrolment by year cohort (SE/TE/BE) |
| `GET /analytics/college/leaderboard` | Full department leaderboard for admin |
| `GET /analytics/college/summary` | College-wide KPIs for admin overview |
| `GET /credentials/faculty-stats` | Queue KPIs for faculty verification page |
| `GET /teams/my` (extended) | Squad memberships for profile & home page |
| `GET /teams/:id/applications` | Applicants for Team Command Hub |
