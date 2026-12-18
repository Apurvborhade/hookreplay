<p align="center">
  <img src="client/public/favicon.svg" height="72" alt="">
</p>

<h1 align="center">HookReplay</h1>

<p align="center">Capture webhooks, inspect them, and replay them until your server accepts them.</p>

<p align="center">
  <a href="https://hookreplay-app.onrender.com">Live app</a> ·
  <a href="https://hookreplay-demo-shop.onrender.com">Demo shop</a> ·
  <a href="docs/demo.mp4">Demo video (40 seconds)</a>
</p>

<p align="center">
  <a href="https://github.com/Apurvborhade/hookreplay/actions/workflows/ci.yml"><img src="https://github.com/Apurvborhade/hookreplay/actions/workflows/ci.yml/badge.svg?branch=master" alt="CI status"></a>
</p>

![A webhook in HookReplay. The first delivery attempt got a 500, and the automatic retry got a 200.](docs/screenshots/webhook.png)

When a customer pays through a service like Razorpay, the shop finds out from a webhook: an HTTP request the payment company sends to the shop's server. If that server is down or has a bug, the customer has paid but the order still says "unpaid". Often the developer can't see what was sent, or test a fix without making another payment.

HookReplay sits between the two. It stores each webhook before doing anything else, forwards it to your server, and retries when your server fails. Any stored webhook can be sent again by hand.

## Features

- Create webhook URLs, and rename, pause or delete them
- Store requests of any method and content type, byte for byte, so signatures still match
- Filter webhooks by method and date, and view their headers, query and body
- Replay a webhook to any public URL and see the response to each attempt
- Forward new webhooks automatically, with up to 5 attempts over about 13 minutes
- Carry on with unfinished deliveries after a server restart
- See new webhooks and results without refreshing the page

| An endpoint and its webhooks                                                                            | Login, with a sample delivery                 |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| ![An endpoint page with its webhook URL, captured webhooks and settings](docs/screenshots/endpoint.png) | ![The login page](docs/screenshots/login.png) |

## Try it online

The repository includes a small shop that you can break on purpose. It also plays the payment company, so you can try HookReplay without a Razorpay account.

[![The shop is broken, so a paid order stays unpaid. After the shop is fixed, HookReplay's retry marks it paid.](docs/demo.gif)](docs/demo.mp4)

Both sites run on a free plan that sleeps when nobody uses it. Open them first and give them about a minute to wake up.

1. In [HookReplay](https://hookreplay-app.onrender.com), create an account and an endpoint. Any email address works, because nothing is sent to it.
2. On the endpoint's page, turn on auto-forward to `https://hookreplay-demo-shop.onrender.com/webhook` and save.
3. Copy the endpoint's webhook URL and paste it into the [demo shop](https://hookreplay-demo-shop.onrender.com).
4. Click **Break the shop**, then **Pay**. The order stays unpaid. In HookReplay, the webhook is saved and shows "Retrying".
5. Click **Fix the shop**. The next retry marks the order as paid.

If step 5 takes more than 5 seconds, the first retry came before the fix. The next ones come after 30 seconds, 2 minutes and 10 minutes, or you can replay the webhook yourself.

All visitors share the shop's one order. If it's already paid or broken, click **Reset**.

## Tech stack

- **Client:** React 19, TypeScript, Vite, TanStack Query, React Router
- **Server:** Node.js 24, Express 5, TypeScript, Zod, Pino
- **Database:** MongoDB with Mongoose
- **Testing:** Vitest, Supertest, Testing Library, Playwright, axe

## Run it locally

You need [Node.js 24](https://nodejs.org) or newer, and either [Docker](https://www.docker.com) or a [MongoDB Atlas](https://www.mongodb.com/atlas) database.

```bash
git clone https://github.com/Apurvborhade/hookreplay.git
cd hookreplay
npm ci
cp .env.example .env
```

Set these in `.env`. The file explains the other settings.

| Variable                | Value                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `JWT_SECRET`            | A random string of at least 32 characters. `openssl rand -hex 32` prints one.                    |
| `MONGODB_URI`           | Leave it as it is for Docker, or use your Atlas connection string.                               |
| `ALLOW_PRIVATE_TARGETS` | `true` to replay to your own computer, which the demo needs. Keep it `false` on a public server. |

Start the database (skip this if you use Atlas), then the app:

```bash
docker compose up -d
npm run dev
```

Open <http://localhost:5173>.

To run the demo on your computer, start the shop in a second terminal and open <http://localhost:4000>:

```bash
npm run demo
```

Then follow the [steps above](#try-it-online), but forward to `http://localhost:4000/webhook`. This needs `ALLOW_PRIVATE_TARGETS=true`. If port 4000 is taken, change `DEMO_PORT`.

To run the production build, set `NODE_ENV=production` and `PUBLIC_URL=http://localhost:3000` in `.env`. Then run `npm run build` and `npm start`, and open <http://localhost:3000> in Chrome or Firefox. Safari doesn't keep the login cookie without HTTPS.

## How it works

```mermaid
flowchart LR
  sender["Payment company"] -->|webhook| api["Express API"]
  browser["React client"] <--> api
  api --> db[("MongoDB")]
  worker["Delivery worker"] <--> db
  worker -->|"sends and retries"| target["Your server"]
```

Each webhook URL contains a secret token that identifies its endpoint. The API saves the raw request first and only then answers 200. If saving fails it answers 503, so the sender knows to try again.

Forwarding or replaying a webhook adds a delivery to a queue in MongoDB. A worker in the same Node.js process picks it up, sends the original request and records the result. Timeouts, network errors, `408`, `429` and `5xx` responses are retried after 5 seconds, 30 seconds, 2 minutes and 10 minutes. Redirects and other `4xx` responses fail straight away, because sending the same request again wouldn't help.

### Design decisions

**MongoDB is also the job queue.** Deliveries survive a restart without running Redis as well. The worker claims each one with a single atomic update, so two workers can't take the same delivery. If a worker crashes, its delivery becomes available again after 30 seconds.

**Live updates use Server-Sent Events.** Data only flows from the server to the browser, so WebSockets would add complexity for nothing. The downside is that live updates work with one server instance.

**It is one application, not microservices.** That makes it easy to run and test. The cost is that the worker can't be scaled separately.

### Security

- Replays can't reach private networks. The address that was checked is the one used for the connection, and redirects aren't followed.
- Every query for private data includes the user's id, so another user's data returns a 404.
- Passwords are hashed with bcrypt, and the login cookie is `HttpOnly`.
- The login cookie is removed from captured requests. Otherwise, the owner of a webhook URL could steal the login of anyone who opened it.
- Login, registration, capture and replay are rate limited.

## Project structure

```text
hookreplay/
├── client/                 React app
│   ├── src/
│   │   ├── api/            Calls to the server
│   │   ├── components/     Forms, lists and layout
│   │   ├── hooks/          Data fetching and live updates
│   │   ├── pages/          One file per page
│   │   └── utils/          Formatting and URL checks
│   └── tests/
├── server/                 Express API and delivery worker
│   ├── src/
│   │   ├── config/         Environment, database and limits
│   │   ├── routes/         URLs and their middleware
│   │   ├── middleware/     Login, validation, rate limits, errors
│   │   ├── schemas/        Zod schemas for input
│   │   ├── controllers/    Read the request, send the response
│   │   ├── services/       Application logic
│   │   ├── models/         Mongoose models and indexes
│   │   ├── worker/         Sends deliveries and schedules retries
│   │   └── utils/          Headers, tokens and address checks
│   └── tests/
├── demo-shop/              The shop used in the demo
├── e2e/                    Playwright tests
├── docs/screenshots/
├── .code0/tasks/           Code0's task records
└── docker-compose.yml      Local MongoDB
```

## Testing

```bash
npm test                          # server, client and demo shop
npm run build && npm run e2e      # main flows and accessibility, in Chrome
npm run lint && npm run typecheck
```

The server tests use a real MongoDB process, which is downloaded on the first run. GitHub Actions runs everything on each push.

## Limitations

- If HookReplay crashes just after sending a webhook, the target can receive it twice. Both requests have the same `X-HookReplay-Delivery-Id`, so the target can ignore the second one.
- Logging out removes the cookie, but a stolen login token works until it expires after 7 days.
- Some services sign webhooks with a short expiry. Their signatures may be refused on a late replay.
- Compressed request bodies are rejected.
- Webhooks are deleted after 7 days, and the application doesn't encrypt them. Use test data.

## AI development experience

I used Code0 in VS Code for the first three stages: project setup, accounts and endpoints. I gave it a written specification, asked for a plan before any code, and approved each plan before it started. Its task records are in [`.code0/tasks`](.code0/tasks).

After that, the Code0 organisation reached its monthly limit. I built the rest with another AI assistant, which had also reviewed Code0's work on the first two stages. The activities below cover only Code0.

Code0 followed a detailed specification closely. Its tests were less reliable: one imitated the wrong database error, so it passed while the real bug remained. After that, I asked for a failing test before each fix.

### 1. Planning and setup

I asked Code0 to read the specification, list its risks and contradictions, and then build only the project setup. It created the workspaces, a health check, a page that shows it, and CI. Afterwards it converted the JavaScript to TypeScript.

Running the checks from a fresh clone led to the next activity. Commits: [`dc76a8b`](https://github.com/Apurvborhade/hookreplay/commit/dc76a8b), [`7d105ea`](https://github.com/Apurvborhade/hookreplay/commit/7d105ea), [`e20b547`](https://github.com/Apurvborhade/hookreplay/commit/e20b547).

### 2. Error handling and vulnerable packages

The other assistant's review found two wrong status codes: 500 instead of 503 before the first database connection, and 500 instead of 400 for a malformed URL. `npm audit` also listed 7 vulnerabilities, 6 of them critical. I asked Code0 for failing tests first, then the fixes and package upgrades.

The new tests fail when the fixes are removed, and `npm audit` now reports none. Commit: [`853d1aa`](https://github.com/Apurvborhade/hookreplay/commit/853d1aa).

### 3. Accounts and login

Code0 built registration, login and logout, with the user model, login cookie and screens.

Five simultaneous sign-ups with one email produced one account and four 409 responses. Forged, expired and unsigned tokens were rejected. Login took the same time for an unknown email as for a wrong password. [Pull request 1](https://github.com/Apurvborhade/hookreplay/pull/1).

### 4. Security settings

The other assistant's review found four problems. The server accepted the example `JWT_SECRET`, mistyped sign-ups used up the registration limit, an unsupported charset returned a 500, and everyone behind a proxy shared one rate limit. Code0 wrote a failing test for each, then fixed them.

The tests fail against the old code and pass with the fixes. Commit: [`52d7026`](https://github.com/Apurvborhade/hookreplay/commit/52d7026), [pull request 2](https://github.com/Apurvborhade/hookreplay/pull/2).

### 5. Endpoints

Code0 built the API and screens to create, rename, pause and delete endpoints, each with a random secret token.

Tests confirm that one user can't read, change or delete another user's endpoint. [Pull request 3](https://github.com/Apurvborhade/hookreplay/pull/3).
