<p align="center">
  <img src="client/public/favicon.svg" height="110" alt="HookReplay logo">
</p>
<h1 align="center">HookReplay</h1>
<p align="center">
  Capture webhooks, inspect them, and replay them until the receiving server accepts them.
</p>
<p align="center">
  <a href="#getting-started">🚀 Getting started</a> |
  <a href="#demo">🛒 Demo</a> |
  <a href="#architecture">🏗️ Architecture</a> |
  <a href="#testing">🧪 Testing</a> |
  <a href="#ai-development-experience">🤖 AI experience</a>
</p>
<p align="center">
  <a href="https://github.com/Apurvborhade/hookreplay/actions/workflows/ci.yml"><img src="https://github.com/Apurvborhade/hookreplay/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI status"></a>
  <img src="https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js 24">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript, strict mode">
  <img src="https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express 5">
  <img src="https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?logo=mongodb&logoColor=white" alt="MongoDB with Mongoose 9">
</p>

<p align="center">
  <img src="docs/screenshots/webhook.png" width="640" alt="A webhook that failed once and succeeded on the automatic retry">
</p>

## Table of contents

<details>
<summary>Expand contents</summary>

- [About](#about)
- [Features](#features)
- [Demo](#demo)
- [Technologies](#technologies)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Known limitations](#known-limitations)
- [AI development experience](#ai-development-experience)

</details>

## About

When a customer pays, a company such as Razorpay tells the shop by sending an automatic HTTP request, called a webhook.

> If the shop's server is down at that moment, the customer has paid, but the order still says "unpaid".

The developer often cannot see what was sent, and cannot test a fix without repeating the payment.

HookReplay sits in between. It saves every webhook exactly as it arrived, forwards it to your server, and keeps trying if your server fails.

## Features

- **Exact capture** – Any method and content type, saved byte for byte, so signatures stay valid
- **Inspection** – Filter by method and date, and see the headers, query and body
- **Replay** – Send a saved webhook again to any URL, and see each attempt and its response
- **Auto-forward** – Send every new webhook to your server as it arrives
- **Automatic retries** – Up to 5 attempts, waiting 5 seconds, 30 seconds, 2 minutes and 10 minutes
- **Crash recovery** – A delivery interrupted by a server crash is picked up again
- **Live updates** – New webhooks and results appear without refreshing
- **Webhook URLs** – Create as many as you need, and rename, pause or delete them
- **Private accounts** – Each user sees only their own data
- **Safe targets** – Replays cannot reach private networks

## Demo

The repository includes a small shop that you can break and fix.

| 1. The shop is broken, so the paid order stays unpaid                            | 2. The shop is fixed, and the next retry marks it paid                        |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Order 42 is unpaid while the shop is broken](docs/screenshots/shop-unpaid.png) | ![Order 42 is paid after the automatic retry](docs/screenshots/shop-paid.png) |

```mermaid
sequenceDiagram
  participant P as Payment company
  participant H as HookReplay
  participant S as Shop
  P->>H: Webhook: order 42 is paid
  H->>H: Save the exact request
  H-->>P: 200, received
  H->>S: Attempt 1
  S-->>H: 500, the shop is broken
  Note over H: Wait 5 seconds
  Note over S: The shop is fixed
  H->>S: Attempt 2
  S-->>H: 200, the order is paid
```

Every webhook that arrives is listed at once:

<p align="center">
  <img src="docs/screenshots/endpoint.png" width="640" alt="The list of webhooks captured by an endpoint">
</p>

To run it yourself, see [Try the demo](#try-the-demo).

## Technologies

| Part     | Used                                                             |
| -------- | ---------------------------------------------------------------- |
| Client   | React 19, TypeScript, Vite, TanStack Query, React Router         |
| Server   | Node.js 24, Express 5, TypeScript, Zod, Pino                     |
| Database | MongoDB with Mongoose                                            |
| Tests    | Vitest, Supertest, Testing Library, Playwright, axe              |
| Tooling  | npm workspaces, ESLint, Prettier, Docker Compose, GitHub Actions |

## Architecture

```mermaid
flowchart LR
  sender["Sender, such as Razorpay"] -->|"POST /hooks/token"| api["Express API"]
  browser["React client"] -->|"/api"| api
  api -.->|"live updates"| browser
  api --> db[("MongoDB")]
  worker["Delivery worker"] -->|"claims due deliveries"| db
  worker -->|"sends, and retries"| target["Your server"]
```

The worker runs inside the server process. One request goes through these steps:

1. A webhook arrives at `/hooks/<token>`. The secret token identifies the endpoint.
2. The raw request is saved. Only then does the sender get a 200. If saving fails, it gets a 503, so it knows to try again.
3. With auto-forward on, a delivery is added to the queue. Replaying by hand does the same.
4. The worker takes the delivery, sends the original request, and records the result.
5. If the target failed for a reason that may go away, the next attempt is scheduled.

```text
client/      React app: pages, components, hooks, api
server/      routes -> controllers -> services -> models, and the worker
demo-shop/   the shop used in the demo
e2e/         browser tests
```

### Life of a delivery

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> processing: the worker takes it
  processing --> succeeded: 2xx
  processing --> pending: may work later
  processing --> failed: cannot work, or 5 attempts used
  succeeded --> [*]
  failed --> [*]
```

### Main decisions

| Decision                                | Reason                                                     | Trade-off                                       |
| --------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| Store the raw bytes                     | Signatures are calculated from the exact body              | It is parsed again for display                  |
| MongoDB as the job queue                | Deliveries survive a restart, with no extra service to run | Slower than a dedicated queue                   |
| Claim deliveries with one atomic update | Two workers can never take the same one                    | A crashed delivery waits for its 30-second lock |
| Server-Sent Events                      | Updates only travel from server to browser                 | Supports one server instance                    |
| One application, not microservices      | Simple to run, test and explain                            | The worker cannot be scaled separately          |

### Which failures are retried

| Result                                      | Action                                              |
| ------------------------------------------- | --------------------------------------------------- |
| `2xx`                                       | Succeeded                                           |
| Timeout, network error, `408`, `429`, `5xx` | Retried, up to 5 attempts                           |
| Redirects and other `4xx`                   | Failed at once, because trying again would not help |
| Private or reserved address                 | Blocked                                             |

### Security

- Passwords are hashed with bcrypt, and the login cookie cannot be read by scripts.
- Every query for private data includes the user's id. Another user's data answers 404.
- Replays cannot reach private networks (SSRF). The address that was checked is the one connected to, and redirects are not followed.
- The login cookie is removed from captured requests, so an endpoint's owner cannot steal a visitor's login.
- Login, registration, capture and replay have rate limits.
- Webhook contents are shown as plain text, and are never logged.

## Getting started

### Install

You need [Node.js 24](https://nodejs.org) or newer, and MongoDB: either [Docker](https://www.docker.com) or a [MongoDB Atlas](https://www.mongodb.com/atlas) database.

```bash
git clone https://github.com/Apurvborhade/hookreplay.git
cd hookreplay
npm ci
cp .env.example .env
```

Then edit `.env`:

1. Set `JWT_SECRET`. This command prints a suitable value:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

2. To replay to your own computer, as the demo does, set `ALLOW_PRIVATE_TARGETS=true`. Never do this on a public server.
3. If you use Atlas, set `MONGODB_URI` to its connection string.

`.env.example` explains every setting.

### Run

Start the database, unless you use Atlas:

```bash
docker compose up -d
```

Start the server and client, then open <http://localhost:5173>:

```bash
npm run dev
```

### Try the demo

1. Register, create an endpoint, and copy its webhook URL.
2. Put that URL in `.env` as `DEMO_HOOK_URL`.
3. In a second terminal, start the shop and open <http://localhost:4000>:

   ```bash
   npm run demo
   ```

4. On the endpoint's page, turn on auto-forward to `http://localhost:4000/webhook`, and save.
5. In the shop, select **Break the shop**, then **Pay**. The order stays UNPAID, and HookReplay shows "Retrying".
6. Select **Fix the shop**. The next retry changes the order to PAID.

If port 4000 is in use, set `DEMO_PORT` in `.env`.

### Run the production build

In `.env`, set `NODE_ENV=production` and `PUBLIC_URL=http://localhost:3000`. Express then serves the pages as well:

```bash
npm run build
npm start
```

Open <http://localhost:3000> in Chrome or Firefox. Safari does not keep secure cookies on a page without HTTPS, so logging in does not work there.

## Testing

| Command                                                     | Checks                                                                             |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `npm test`                                                  | Server, client and demo shop, using a real MongoDB process that it downloads       |
| `npm run e2e`                                               | The production build in Chrome, including accessibility. Run `npm run build` first |
| `npm run lint`, `npm run typecheck`, `npm run format:check` | Code quality                                                                       |

GitHub Actions runs all of them on every push.

## Known limitations

- A target can receive a webhook twice if HookReplay crashes after sending it. Both carry the same `X-HookReplay-Delivery-Id`, so the target can ignore the repeat.
- Live updates support one server instance.
- Logging out removes the cookie, but a copied login token works until it expires after 7 days.
- Signatures that expire quickly may be refused when an old webhook is replayed.
- Compressed request bodies are rejected.
- Webhooks are not encrypted by the application, and are deleted after 7 days. Use test data.

## AI development experience

I used **Code0** in VS Code to plan and build the first three steps: project setup, accounts and endpoints. I worked in small steps. I gave Code0 a written specification, asked for a plan before any code, and approved the plan before it started. Its task records are in [`.code0/tasks`](.code0/tasks), and its commits carry a `Code-Zero` co-author line.

After step 3, the Code0 organisation reached its monthly tool limit. The later steps (capture, dashboard, replay, retries, auto-forward, live updates and finishing) were built with **another AI assistant**, which had also reviewed Code0's work in steps 1 and 2. They are not listed as Code0 activities below.

**What worked well:** Code0 followed a detailed specification closely, and its plans made the work easy to check before it was written.

**What I learned:** passing tests are not proof. Code0's first version passed its own tests, but one of those tests imitated the wrong error, so it hid a real bug. Asking for a failing test first made each fix something that could be checked.

### Code0 activities

#### 1. Planning and project setup

- **Request:** read the specification without writing code, list contradictions and risks, then plan and build only the setup. Afterwards, convert everything from JavaScript to TypeScript.
- **Result:** npm workspaces, an Express server with a health check, a React client that shows it, and CI.
- **Verification:** the checks and tests were run again from a fresh clone, which led to activity 2.
- **Outcome:** [`dc76a8b`](https://github.com/Apurvborhade/hookreplay/commit/dc76a8b), [`7d105ea`](https://github.com/Apurvborhade/hookreplay/commit/7d105ea), [`e20b547`](https://github.com/Apurvborhade/hookreplay/commit/e20b547)

#### 2. Fixing error handling and vulnerable packages

- **Problem found in review:** a database query before the first connection answered 500 instead of 503, and a malformed URL answered 500 instead of 400. `npm audit` reported 7 vulnerabilities, 6 of them critical.
- **Request:** write a failing test for each bug first, then fix it, upgrade the packages, and add a formatting check to CI.
- **Verification:** the new tests fail when the fixes are removed. From a fresh clone, all tests passed and `npm audit` reported 0 vulnerabilities.
- **Outcome:** [`853d1aa`](https://github.com/Apurvborhade/hookreplay/commit/853d1aa)

#### 3. Accounts and login

- **Request:** build registration, login and logout, with tests for simultaneous sign-ups, altered cookies, and never returning password hashes.
- **Result:** the user model, login cookie, rate limits and screens.
- **Verification:** five simultaneous sign-ups with one email gave one account and four 409 answers. Forged, expired and unsigned login tokens were rejected. Login took the same time for an unknown email and a wrong password.
- **Outcome:** [pull request 1](https://github.com/Apurvborhade/hookreplay/pull/1)

#### 4. Correcting security settings

- **Problem found in review:** the server started with the public example `JWT_SECRET`, mistyped sign-ups used up the registration limit, an unsupported charset answered 500, and visitors behind a proxy shared one rate limit.
- **Request:** write failing tests for all four first, then fix them.
- **Verification:** the new tests fail against the old code, and all 61 tests passed after the fix.
- **Outcome:** [`52d7026`](https://github.com/Apurvborhade/hookreplay/commit/52d7026), [pull request 2](https://github.com/Apurvborhade/hookreplay/pull/2)

#### 5. Endpoints

- **Request:** build the endpoint API and screens, and test that one user cannot read, change or delete another user's endpoint.
- **Result:** create, list, rename, pause, resume and delete, with secret tokens made from 24 random bytes.
- **Verification:** the ownership tests run in CI, and the browser test creates and uses an endpoint on every push.
- **Outcome:** [pull request 3](https://github.com/Apurvborhade/hookreplay/pull/3)
