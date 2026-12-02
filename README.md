# Notes & Chocolates: College Notes Sharing Platform

> Code lives in two repositories: **[Notes_SH-Backend](https://github.com/avirag26/Notes_SH-Backend)** (Express API) and **[Notes_SH-Frontend](https://github.com/avirag26/Notes_SH-Frontend)** (Next.js app). Clone both side by side as `backend/` and `frontend/` to follow this guide.

A community notes library where **students and teachers** register with email OTP verification, upload study material, discover notes with rich filters, and thank creators through a **"Buy Me a Chocolate"** feature backed by a **simulated UPI payment flow**.

> **All payments are simulated.** No bank, UPI app or payment gateway is ever contacted. Chocolate balances and earnings are demo values with no withdrawal or payout functionality.

---

## Contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Folder structure](#folder-structure)
- [Quick start (no MongoDB install needed)](#quick-start-no-mongodb-install-needed)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment setup](#environment-setup)
- [MongoDB setup](#mongodb-setup)
- [Running the backend](#running-the-backend)
- [Running the frontend](#running-the-frontend)
- [Seed data & demo accounts](#seed-data--demo-accounts)
- [Demo authentication (development OTP mode)](#demo-authentication-development-otp-mode)
- [How the mock payment works](#how-the-mock-payment-works)
- [Testing](#testing)
- [API reference](#api-reference)
- [Architecture & key decisions](#architecture--key-decisions)
- [Security](#security)
- [Deploying to Vercel + Render](#deploying-to-vercel--render)
- [Extending the platform](#extending-the-platform)

---

## Features

| Area | What you get |
| --- | --- |
| **Auth** | Registration with student/teacher-specific fields, 6-digit email OTP (5-min expiry, 60 s resend cooldown, 5 attempts max), JWT access + refresh tokens in HTTP-only cookies, forgot/reset password, change password, sign out everywhere |
| **Notes** | Drag-and-drop upload (PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, TXT, JPG, PNG; max 20 MB) with progress bar and local preview, public/private visibility, edit, replace file, soft delete. Only owners can modify their notes |
| **Discovery** | Search by title or subject; filters for student/teacher uploads, department, course, academic year, semester, subject and file type; sort by newest, most downloaded, most supported or top rated; pagination; shareable URL state |
| **Note page** | Secure in-browser preview (PDF/TXT/images), download, creator card, related notes, Buy Me a Chocolate |
| **Reviews** | 1–5 star ratings with an optional comment, one review per user per note (edit or delete anytime), rating summary with distribution, sort reviews by newest/highest/lowest, ratings shown on note cards, "Top rated" sort using a confidence-weighted score. Creators can't review their own notes |
| **Chocolates** | Presets ₹10/20/30/50/100 (1/2/3/5/10 chocolates) or a custom amount in ₹10 steps, optional message, "DemoPay UPI" checkout with Pay Now, Simulate Success, Simulate Failure and Cancel |
| **Dashboards** | Overview (notes, downloads, chocolates, earnings, recent activity, monthly chart), My Chocolates (totals, monthly earnings chart, recent supporters, transaction table), Transactions (sent/received with status filter) |
| **Profiles** | Editable profile with avatar upload; public creator pages at `/creators/[id]` with stats, notes, supporters and a support button |
| **Landing page** | Hero, How it works, live Explore section, For students, For teachers, Buy Me a Chocolate, live community stats, footer |

## Technology stack

**Frontend** (`frontend/`): Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Base UI primitives), Lucide icons, React Hook Form + Zod, Axios, Recharts, Sonner toasts, date-fns.

**Backend** (`backend/`): Node.js 20+, Express 4, TypeScript, MongoDB + Mongoose 8, JWT (`jsonwebtoken`), bcrypt (`bcryptjs`, 12 rounds), Multer 2, Zod 4, Nodemailer (SMTP), Helmet, CORS, express-rate-limit, cookie-parser.

**Dev tooling**: `tsx` (watch mode), `mongodb-memory-server` (embedded MongoDB replica set for zero-install development and tests).

## Folder structure

The two apps are fully independent: separate `package.json`, separate env files, and no shared code.

```
.
├── backend/
│   ├── src/
│   │   ├── config/        env validation (zod), constants, database connection
│   │   ├── controllers/   thin HTTP handlers (auth, notes, payments, dashboard, creators, users)
│   │   ├── middlewares/   auth (JWT + RBAC), validation, uploads (multer), rate limits, errors
│   │   ├── models/        User, Note, Transaction (immutable), Otp, Review
│   │   ├── routes/        REST routers mounted under /api
│   │   ├── services/      business logic: auth, otp, email, token, note, payment, dashboard, storage
│   │   ├── validators/    zod request schemas
│   │   ├── utils/         ApiError, response envelope, crypto, pagination, PDF writer, logger
│   │   ├── types/         Express request augmentation, token payloads
│   │   ├── scripts/       seed.ts, seedData.ts, e2e.ts
│   │   ├── app.ts         Express app factory
│   │   ├── server.ts      production / dev entry point
│   │   └── dev-memory.ts  zero-install dev entry (embedded MongoDB + auto-seed)
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── app/
│   │   ├── (auth)/        login, register, verify-otp, forgot-password, reset-password
│   │   ├── (app)/         dashboard, explore, notes/[id], notes/[id]/edit, upload, my-uploads,
│   │   │                  chocolates, transactions, profile, settings, creators/[id]
│   │   ├── layout.tsx     fonts, AuthProvider, toasts
│   │   └── page.tsx       landing page
│   ├── components/
│   │   ├── ui/            shadcn/ui primitives
│   │   ├── common/        UserAvatar, StatCard, EmptyState, LoadingSkeleton, ConfirmDialog, Pagination…
│   │   ├── layout/        Sidebar, Header, AppShell, RequireAuth, PublicNavbar, Footer
│   │   ├── notes/         NoteCard, NoteFilters, UploadDropzone, NoteForm, FilePreview
│   │   ├── payments/      ChocolateSupportModal, PaymentModal, SupportButton, TransactionTable
│   │   ├── reviews/       StarDisplay, StarInput, ReviewSection
│   │   ├── dashboard/     EarningsChart, ActivityList
│   │   └── auth/          OtpInput, PasswordInput, DevOtpNotice
│   ├── hooks/             use-auth (session context), use-api, use-debounce, use-countdown
│   ├── lib/               API client (axios + silent refresh), validations, formatting, constants
│   ├── services/          typed API calls per domain
│   ├── types/             shared TypeScript types
│   ├── utils/             file-type metadata, blob download helper
│   ├── styles/            globals.css (design tokens)
│   ├── public/
│   ├── .env.example
│   └── package.json
├── README.md
└── .gitignore
```

## Quick start (no MongoDB install needed)

```bash
# Terminal 1: API on http://localhost:5000
cd backend
npm install
cp .env.example .env            # then set JWT_SECRET and JWT_REFRESH_SECRET (see below)
npm run dev:memory              # embedded MongoDB replica set, auto-seeds on first run

# Terminal 2: web app on http://localhost:3000
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 and sign in with `aarav.sharma@example.com` / `Password@123`.

> `npm run dev:memory` downloads a MongoDB binary (~70 MB) the first time and stores data in `backend/.mongo-data/`, so it survives restarts. Delete that folder to start fresh.

## Prerequisites

- **Node.js 20 or newer** (tested with Node 24) and npm
- **MongoDB 6+** for normal development: local, Docker or Atlas. Optional if you use `npm run dev:memory`.
- Optional: an SMTP account (Gmail app password, Mailtrap, SES, Brevo…) for real OTP emails

## Installation

```bash
cd backend && npm install
cd ../frontend && npm install
```

## Environment setup

### Backend: `backend/.env`

Copy `backend/.env.example` to `backend/.env`.

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | | `development` (default), `production` or `test` |
| `PORT` | | API port, default `5000` |
| `MONGODB_URI` | ✓ | e.g. `mongodb://127.0.0.1:27017/college-notes` (ignored by `dev:memory`) |
| `JWT_SECRET` | ✓ | Access-token signing secret, at least 16 characters. Also peppers OTP hashes |
| `JWT_REFRESH_SECRET` | ✓ | Refresh-token secret, different from `JWT_SECRET` |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | | Defaults `15m` / `7d` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | prod | SMTP settings. Leave `SMTP_HOST` empty in development for OTP console mode. `SMTP_PASS` is accepted as an alias for `SMTP_PASSWORD` |
| `SMTP_SECURE` | | `true` for implicit TLS (port 465). Defaults to `true` on 465, otherwise STARTTLS |
| `EMAIL_FROM` | | Sender, e.g. `"Notes & Chocolates <no-reply@yourdomain>"`. `SMTP_FROM` is accepted as an alias. With Gmail, use your Gmail address |
| `FRONTEND_URL` | ✓ | Allowed CORS origin(s), comma-separated |
| `TRUST_PROXY` | | Reverse proxies in front of the app, for correct client IPs in rate limiting. `1` locally, `2` on Render behind the Vercel rewrite |
| `AUTO_SEED` | | `true` seeds demo data on startup when the database has no users (first deploy) |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` | | `true` behind HTTPS. Use `none` when frontend and API are on different sites |
| `DEV_OTP_IN_RESPONSE` | | Development only: also return the OTP in API responses so the UI can show it. Ignored when SMTP is configured or in production |
| `RATE_LIMIT_AUTH_MAX` / `RATE_LIMIT_GLOBAL_MAX` | | Requests per 15 min per IP |

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The server validates its environment at startup and refuses to start with missing or weak secrets. In production it also refuses to start without SMTP.

### Frontend: `frontend/.env.local`

| Variable | Description |
| --- | --- |
| `NEXT_API_URL` | Backend origin without `/api`, e.g. `http://localhost:5000` |

## MongoDB setup

Pick one option:

1. **Embedded (zero install)**: `npm run dev:memory`. Runs a single-node replica set, so transactions work.
2. **Docker**:
   ```bash
   docker run -d --name cn-mongo -p 27017:27017 mongo:7 --replSet rs0
   docker exec cn-mongo mongosh --eval "rs.initiate()"
   # MONGODB_URI=mongodb://127.0.0.1:27017/college-notes?replicaSet=rs0&directConnection=true
   ```
3. **MongoDB Atlas**: create a free cluster and paste the `mongodb+srv://…` URI into `MONGODB_URI`. Atlas is always a replica set.
4. **Local standalone `mongod`**: works too. Payments then use the atomic conditional-update fallback instead of multi-document transactions (see [payments](#how-the-mock-payment-works)).

## Running the backend

```bash
cd backend
npm run dev          # watch mode against MONGODB_URI
npm run dev:memory   # watch-free run with embedded MongoDB + auto-seed
npm run seed         # (re)seed MONGODB_URI with demo data (drops users, notes, transactions, OTPs)
npm run typecheck    # tsc --noEmit
npm run build        # compile to dist/
npm start            # run compiled build (NODE_ENV=production requires SMTP)
npm run test:e2e     # full end-to-end API test (self-contained)
npm run verify:smtp  # check SMTP login from .env (sends nothing)
```

Health check: `GET http://localhost:5000/api/health`

## Running the frontend

```bash
cd frontend
npm run dev          # http://localhost:3000
npm run build        # production build
npm start            # serve the production build
```

## Seed data & demo accounts

`npm run seed` (or the first `dev:memory` start) creates fictional demo data:

- **8 users** at the fictional *Riverside Institute of Technology*: 5 students and 3 teachers
- **20 notes** across Computer Science, Electronics & Communication, Mechanical Engineering, Commerce and Mathematics, years 1–4, semesters 1–7. Each note has a **real, viewable file** (generated PDFs and TXT files) stored in MongoDB GridFS
- **34 mock transactions** (26 successful, 5 failed, 3 cancelled) spread over six months. Creator balances and note chocolate counts are derived from the successful ones
- **45 reviews** (0–4 per note, mostly positive) with rating aggregates computed from them

All accounts use the password **`Password@123`**.

| Name | Email | Role | Department |
| --- | --- | --- | --- |
| Aarav Sharma | `aarav.sharma@example.com` | Student, B.Tech CSE, 3rd Year | Computer Science |
| Priya Nair | `priya.nair@example.com` | Student, B.Tech ECE, 2nd Year | Electronics & Communication |
| Rohan Verma | `rohan.verma@example.com` | Student, B.Tech ME, 4th Year | Mechanical Engineering |
| Sneha Iyer | `sneha.iyer@example.com` | Student, B.Com (Hons), 1st Year | Commerce |
| Kabir Singh | `kabir.singh@example.com` | Student, BCA, 2nd Year | Computer Science |
| Dr. Meera Krishnan | `meera.krishnan@example.com` | Teacher, Associate Professor | Computer Science |
| Prof. Arjun Mehta | `arjun.mehta@example.com` | Teacher, Assistant Professor | Electronics & Communication |
| Dr. Kavita Rao | `kavita.rao@example.com` | Teacher, Professor & HoD | Mathematics |

The login page also has one-click "Demo accounts" buttons.

## Demo authentication (development OTP mode)

When `SMTP_HOST` is empty and `NODE_ENV` is not `production`, the backend uses a **development email provider**. Every email, including the 6-digit OTP, is printed to the backend terminal in a clearly marked block:

```
================================================================
  DEVELOPMENT EMAIL (not sent - configure SMTP_* to deliver real email)
================================================================
  To:      you@example.com
  Subject: Verify your email - Notes & Chocolates
  ...
  Your code: 482913
```

The OTP screens show a yellow "Development OTP mode" notice. If you also set `DEV_OTP_IN_RESPONSE=true`, the API returns the code and the UI shows it as a click-to-fill button, which is handy for demos. This option is ignored when SMTP is configured or in production, so OTPs are never exposed in real deployments.

**To send real email**, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `EMAIL_FROM` (port 465 uses implicit TLS, 587 uses STARTTLS). For Gmail use `smtp.gmail.com`, port `587` and a 16-character [App Password](https://myaccount.google.com/apppasswords). The server checks the SMTP login at startup and logs whether it worked. Run `npm run verify:smtp` to check your settings without sending anything. When SMTP is configured, OTPs go only by email and are never shown in the UI or API. The email layer is an `EmailProvider` interface (`backend/src/services/email.service.ts`), so swapping in SES, Resend or SendGrid touches only that file.

## How the mock payment works

```
Supporter                        Frontend                         Backend
   │  choose 3 chocolates  ─────►  ChocolateSupportModal
   │                               POST /payments/create ───────► validate note, block self-support,
   │                                                              price = qty × ₹10 (server-side),
   │                                                              create PENDING txn (15-min expiry)
   │  DemoPay UPI screen   ◄─────  PaymentModal (amount, payee, name@demo-upi [DEMO], ref DEMO-UPI-…)
   │  Pay Now / Simulate ─────►    POST /payments/:id/simulate-success ──►
   │                                                              re-verify amount; in ONE transaction:
   │                                                                findOneAndUpdate({status: PENDING})→SUCCESS
   │                                                                $inc creator chocolateBalance & totalEarnings
   │                                                                $inc note chocolateCount
   │  "Chocolates delivered!" ◄──  success receipt
```

Guarantees, all covered by the e2e test:

- **Never credit before confirmation.** Balances change only inside the success handler, after the PENDING→SUCCESS transition.
- **No double processing.** The transition is a single conditional `findOneAndUpdate({ paymentStatus: 'PENDING' })`, so only one request can win it. The test fires 8 concurrent success calls: exactly one succeeds and the creator is credited once. Repeats return `409 ALREADY_PROCESSED`.
- **Atomicity.** On a replica set (Atlas, Docker `--replSet`, `dev:memory`) the status change and both credits run in a MongoDB multi-document transaction. On a standalone server the conditional update still guarantees single processing.
- **Server-side amounts.** The client may send a quantity and/or an amount. The server recomputes `quantity × ₹10`, rejects mismatches and non-multiples of ₹10, and re-verifies before crediting.
- **No self-support**, no support for private or deleted notes, and only the supporter can complete, fail or cancel their own transaction.
- **Immutable history.** Mongoose guards reject any update to a transaction unless the query targets `paymentStatus: 'PENDING'`, and block deletes entirely. Snapshots of names and note title keep history readable after edits or deletions.
- **Clearly simulated.** `isSimulated: true`, `paymentMethod: 'DEMO_UPI'`, `DEMO-UPI-…` references, `…@demo-upi` payee IDs, and demo badges throughout the UI.

Statuses: `PENDING → SUCCESS | FAILED | CANCELLED | EXPIRED`. Closing the checkout while pending cancels the transaction.

## Testing

`npm run test:e2e` (backend) boots an isolated in-memory replica set, seeds it, starts the API on a random port and runs **133 checks** over real HTTP with cookie-based sessions:

- the full journey from the brief: student registers → OTP → login → uploads a PDF → a second student filters by department + year → previews and downloads → sends 3 chocolates (₹30) → creator balance, dashboard, monthly chart and both histories update
- teacher registration and upload, Teacher-uploads filter
- direct file transfers: upload/download with only a short-lived file token, file token rejected elsewhere, GridFS avatar storage and cleanup, `Cache-Control: no-store`
- failed, cancelled, expired, duplicate and **concurrent** payments; amount tampering; self-support
- unauthorized access (anonymous, non-owner edit/delete, private/deleted file downloads, other users' transactions)
- file validation (bad type, extension/MIME mismatch, >20 MB, missing file)
- OTP attempts, reuse and resend cooldown; forgot/reset/change password and refresh-token revocation
- transaction immutability at the model layer
- reviews: create/update (one per user), self-review blocked, validation, aggregates and distribution, sorting, private-note visibility, deletion

Both apps also pass `tsc --noEmit`, and `next build` produces a production build.

## API reference

Base URL `http://localhost:5000/api`. Every response uses one envelope:

```jsonc
// success
{ "success": true, "message": "optional", "data": { ... }, "meta": { "page": 1, "limit": 12, "total": 42, "totalPages": 4, "hasNextPage": true } }
// error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Title must be at least 3 characters", "details": [{ "field": "title", "message": "..." }] } }
```

Auth uses HTTP-only cookies (`cn_access`, 15 min; `cn_refresh`, 7 days, scoped to `/api/auth`). `Authorization: Bearer <token>` is also accepted. 🔒 = requires auth.

### Auth

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/auth/register` | Create (or update an unverified) account and send the OTP. Students: `course`, `academicYear`, `admissionYear`. Teachers: `position`, optional `teachingExperience` |
| POST | `/auth/verify-otp` | `{ email, otp }`. Activates the account and signs in |
| POST | `/auth/resend-otp` | `{ email, purpose? }`. 60 s cooldown (`429` with `retryAfterSeconds`) |
| POST | `/auth/login` | `{ email, password }`. Unverified accounts get `403 EMAIL_NOT_VERIFIED` and a fresh code |
| POST | `/auth/refresh` | Rotate tokens using the refresh cookie |
| POST | `/auth/logout` | Clear cookies and revoke all refresh tokens |
| POST | `/auth/forgot-password` | `{ email }`. Same response whether or not the account exists |
| POST | `/auth/reset-password` | `{ email, otp, password, confirmPassword }`. Revokes sessions |
| GET 🔒 | `/auth/me` | Current user |

### Notes

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/notes` | Public list. Query: `q` (title/subject), `subject`, `department`, `course`, `academicYear`, `semester`, `fileType`, `uploaderType=all\|student\|teacher`, `sort=newest\|oldest\|downloads\|supported\|rating`, `page`, `limit` (≤50) |
| GET | `/notes/filters` | Distinct values for filter dropdowns |
| GET | `/notes/:id` | Note + related notes + `isOwner`. Private notes are visible to the owner only |
| POST 🔒 | `/notes` | `multipart/form-data`: `file` + `title`, `description`, `subject`, `department`, `course`, `academicYear`, `semester?`, `status?` |
| PUT 🔒 | `/notes/:id` | Owner only. Any subset of fields, optional new `file` |
| DELETE 🔒 | `/notes/:id` | Owner only. Soft delete, file removed from disk |
| GET 🔒 | `/notes/my-uploads` | `status=all\|published\|private`, `q`, pagination |
| GET 🔒 | `/notes/:id/download` | Streams the file as an attachment and counts the download (non-owners) |
| GET 🔒 | `/notes/:id/preview` | Inline stream for PDF/TXT/JPG/PNG |
| GET | `/notes/:id/reviews` | Reviews + `summary` (average, count, 1–5 distribution) + the viewer's `myReview`. Query: `sort=newest\|highest\|lowest`, `page`, `limit` |
| POST 🔒 | `/notes/:id/reviews` | `{ rating: 1-5, comment? }`. Creates your review (201) or updates it (200). Not allowed on your own note |
| DELETE 🔒 | `/notes/:id/reviews/me` | Delete your review |

### Creators

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/creators/:id` | Public profile + stats (no email) |
| GET | `/creators/:id/notes` | Creator's published notes |
| GET | `/creators/:id/earnings` | Chocolates, supporters, recent supporters. Rupee totals and monthly data only for the creator themself |

### Payments (simulated)

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/payments/options` | Unit price and presets |
| POST 🔒 | `/payments/create` | `{ noteId, chocolateQuantity?, amount?, message? }` → PENDING transaction |
| POST 🔒 | `/payments/:id/simulate-success` | Verify and credit (once) |
| POST 🔒 | `/payments/:id/simulate-failure` | `{ reason? }` → FAILED |
| POST 🔒 | `/payments/:id/cancel` | → CANCELLED |
| GET 🔒 | `/payments/:id` | A transaction you're party to (Mongo id or `TXN-…`) |
| GET 🔒 | `/payments/my-transactions` | Sent. `status=all\|SUCCESS\|FAILED\|…`, pagination |
| GET 🔒 | `/payments/received` | Received (successful only), pagination |

### Dashboard

| Method | Endpoint | Description |
| --- | --- | --- |
| GET 🔒 | `/dashboard/overview` | Totals + recent activity |
| GET 🔒 | `/dashboard/earnings` | Totals, 12-month series (zero-filled), recent supporters |
| GET 🔒 | `/dashboard/activity` | `limit` ≤ 50 |
| GET | `/dashboard/community` | Public community stats for the landing page |

### Users / profile

| Method | Endpoint | Description |
| --- | --- | --- |
| GET 🔒 | `/users/profile` | Profile + stats |
| PUT 🔒 | `/users/profile` | `multipart/form-data`: profile fields + optional `avatar` (JPG/PNG/WebP ≤ 2 MB) |
| DELETE 🔒 | `/users/profile/avatar` | Remove the profile picture |
| PUT 🔒 | `/users/change-password` | `{ currentPassword, newPassword, confirmPassword }`. Signs out other sessions |
| GET | `/users/avatars/:file` | Public avatar image |

## Architecture & key decisions

- **Layered backend.** Routes → validation middleware (Zod) → thin controllers → services (business rules) → Mongoose models. Controllers never touch business rules, and services never touch `req`/`res`, so a webhook or job can reuse them.
- **Fail-fast config.** `config/env.ts` validates every variable with Zod and prints names, never values.
- **Cookie sessions with silent refresh.** Short-lived access tokens plus refresh tokens carrying a `tokenVersion`. Logout, password reset and password change bump the version, which revokes every outstanding refresh token. The frontend Axios client refreshes once (single-flight) on `TOKEN_EXPIRED` and retries.
- **Files live in MongoDB GridFS** (buckets `notes` and `avatars`), so the API is stateless and runs on hosts with ephemeral disks such as Render. Files are streamed only through authenticated endpoints with a canonical `Content-Type` and `nosniff`. The frontend fetches previews as Blobs, so file URLs are never exposed.
- **Same-origin API via a Next.js rewrite.** The browser calls `/api/*` on the frontend's own domain and Next.js proxies it to the backend, so auth cookies are first-party even when the two apps are on different domains (Safari and Firefox block third-party cookies). Large file uploads and downloads skip the proxy: the frontend gets a 5-minute **file token** (`POST /api/auth/file-token`) and talks to the backend directly. File tokens are only accepted on file routes.
- **Soft delete.** Deleting a note removes the file but keeps the record, so transaction history and creator totals stay consistent.
- **Denormalised creator snapshot on notes** (`creatorName`, `creatorDesignation`) makes the student/teacher filter a single indexed query. Profile name changes propagate.
- **Indexes** for text search and every filter/sort combination (`status + createdAt/downloadCount/chocolateCount`, department/year/semester, designation, subject, file type, owner).
- **Client-rendered app pages** with a small `useApi` hook. Data is user-specific and cookie-authenticated against a separate API origin, so client fetching keeps the two apps independent. Route protection happens in the UI (`RequireAuth`) and is enforced again by the API.
- **Next.js 16 specifics.** Cache Components and partial prerendering are on by default. URL-reading components sit inside `Suspense` boundaries so dynamic routes still prerender their shell.
- **Design system.** OKLCH tokens in `styles/globals.css`: light surfaces, deep-navy ink, an indigo primary, and a cocoa accent reserved for the chocolate feature. Type is Plus Jakarta Sans for text and Bricolage Grotesque for display. The earnings chart is single-series with its colour validated for contrast and lightness, and it includes a table view for accessibility.

## Security

- bcrypt (12 rounds) for passwords. Constant-time-ish login for unknown emails.
- OTPs: CSPRNG, HMAC-SHA256 hashed with a server pepper, 5-min TTL (plus a Mongo TTL index), 5 attempts with atomic counting, single use, 60 s resend cooldown.
- JWT in HTTP-only, `SameSite` cookies (`Secure` configurable). Refresh cookie scoped to `/api/auth`.
- Zod validation on every body, query and param. Regex search input is escaped.
- Ownership checks on note edit/delete/private access. Participant checks on transactions. `requireRole` middleware for future admin routes.
- Multer limits (20 MB, one file, extension and MIME allow-lists that must agree).
- Helmet, strict CORS allow-list with credentials, global, auth, payment and upload rate limits.
- Centralised error handler: no stack traces or internals in responses. The logger never receives passwords, OTPs or tokens. `toJSON` transforms strip `password`, `tokenVersion` and `storageKey`.
- No account enumeration on forgot-password or resend-OTP.

## Deploying to Vercel + Render

The frontend runs on **Vercel**, the API on **Render** (free plan works), and the database and uploaded files on **MongoDB Atlas** (free M0). Render's disk is wiped on every deploy, so files are stored in MongoDB GridFS.

```
Browser ──► Vercel (Next.js) ── /api/* rewrite ──► Render (Express API) ──► MongoDB Atlas (data + files)
   └──────── direct file uploads/downloads (5-min file token) ──────┘
```

### 1. Repositories

The two apps deploy from their own GitHub repos: **Notes_SH-Backend** to Render, **Notes_SH-Frontend** to Vercel. Each repo's `.gitignore` keeps `.env` files, `node_modules`, builds and local database data out of Git.

### 2. MongoDB Atlas

1. Create a free **M0** cluster at [cloud.mongodb.com](https://cloud.mongodb.com).
2. **Database Access** → add a database user with a strong password.
3. **Network Access** → add `0.0.0.0/0`. Render's free plan has no fixed outbound IPs, so access is controlled by the password.
4. **Connect → Drivers** → copy the `mongodb+srv://…` string and insert your password and a database name, e.g. `…mongodb.net/college-notes?retryWrites=true&w=majority`.

### 3. Render (API)

1. Render dashboard → **New → Blueprint** → select **Notes_SH-Backend**. Render reads `render.yaml` from the repo root.
2. Fill in the prompted values:
   - `MONGODB_URI`: the Atlas string from step 2
   - `FRONTEND_URL`: leave as `https://example.com` for now and update it in step 5
   - `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`: your Gmail address, its App Password, and e.g. `Notes & Chocolates <you@gmail.com>`
   - `JWT_SECRET` and `JWT_REFRESH_SECRET` are generated automatically
3. Deploy. When it's live, open `https://<your-service>.onrender.com/api/health` and check for `"status":"ok"`. The logs should show `SMTP connection verified`. With `AUTO_SEED=true` the first boot also seeds the demo accounts.

### 4. Vercel (frontend)

1. Vercel → **Add New → Project** → import **Notes_SH-Frontend**. Leave Root Directory as the repo root; Next.js is detected automatically.
2. Add the environment variable **`NEXT_API_URL`** = `https://<your-service>.onrender.com` (no trailing slash, no `/api`).
3. Deploy and note your URL, e.g. `https://notes-chocolates.vercel.app`.

> `NEXT_API_URL` is read at **build time** (it configures the `/api` rewrite). If you change it, redeploy the frontend.

### 5. Connect them

On Render, set **`FRONTEND_URL`** to your Vercel URL and save (Render redeploys). To allow Vercel preview deployments too, add a wildcard entry:

```
https://notes-chocolates.vercel.app,https://notes-chocolates-*.vercel.app
```

Then open the Vercel URL, sign in with `aarav.sharma@example.com` / `Password@123`, and try an upload.

### 6. After the first deploy

- Set `AUTO_SEED=false` on Render once you no longer want the demo data recreated on an empty database. Seeding never runs on a database that already has users.
- To reseed from your machine: put the Atlas URI in `backend/.env` as `MONGODB_URI` and run `npm run seed`. **This wipes all users, notes, transactions, reviews and files.**
- Custom domains: add them in Vercel, then include them in `FRONTEND_URL`.

### Things to know

- **Free Render plan sleeps** after 15 minutes without traffic. The first request afterwards takes about 30–60 s. The frontend waits up to 75 s and shows a "waking up" message if the server can't be reached.
- **Storage limit.** Atlas M0 has 512 MB for data and files combined, roughly 100+ typical PDF notes. Upgrade the cluster or switch storage to S3/R2 when needed (see below).
- **Production checks.** The API refuses to start without SMTP settings or with short JWT secrets. OTPs are only ever sent by email in production.
- **Environment summary**

  | Where | Variable | Value |
  | --- | --- | --- |
  | Vercel | `NEXT_API_URL` | `https://<service>.onrender.com` |
  | Render | `MONGODB_URI` | Atlas connection string |
  | Render | `FRONTEND_URL` | Vercel URL(s), comma-separated, wildcard allowed |
  | Render | `SMTP_USER` / `SMTP_PASSWORD` / `EMAIL_FROM` | Gmail address / App Password / sender |
  | Render | preset by `render.yaml` | `NODE_ENV=production`, `TRUST_PROXY=2`, `COOKIE_SECURE=true`, `SMTP_HOST=smtp.gmail.com`, `AUTO_SEED=true`, generated JWT secrets |

## Extending the platform

- **Real payments (Razorpay/UPI).** Replace `simulate-success` with an order-creation call plus a signature-verified webhook that calls the same PENDING→SUCCESS transition in `payment.service.ts`. The model already stores `paymentMethod`, `paymentReference` and status history.
- **Payouts.** Add a `Payout` ledger that debits `totalEarnings` inside the same transaction pattern.
- **Admin moderation.** `role: 'admin'` and `requireRole('admin')` already exist. Add a `flagged` note status and an admin router.
- **College communities.** Add a `College` model, reference it from users and notes, and add a filter.
- **Comments, AI summaries, recommendations.** Add new models and services (reviews are already in place). `noteService.getById` is the hook for related or recommended notes, and file text can be extracted at upload time for summarisation.
- **Object storage.** When the database outgrows the Atlas free tier, re-implement the four functions in `services/storage.service.ts` (`save`, `exists`, `open`, `remove`) for S3 or Cloudflare R2. Nothing else changes.
