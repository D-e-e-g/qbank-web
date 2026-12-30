# Qbank

Qbank is a small web app for practicing NCLEX-style questions (the NCLEX is
the exam nurses pass to get their license). It was made for one nursing
student in an accelerated BSN program, and keeps her questions and answers in
sync across her iPhone, iPad, and Mac.

**[Try 3 sample questions](https://qbank.dimitrygallego.com/demo)** in the
browser, with no account. They are about reading tables and a graph, one of
them a hot spot question, and show how Qbank scores and explains an answer.

- **Practice sets in folders.** She imports a question file into a folder of
  its course (Unsorted unless she picks one), and arranges the folders herself:
  rename them, move sets between them, put them in her own order, and gather
  the ones an exam covers on a page, a heading over them in the course (Exam 1
  over Weeks 1-3). Start exam on the heading opens Exam setup with those
  folders ticked, and her past exams are listed there. A page can carry a
  badge, Exam, Concept, or Study, that says what it is for. Courses, topics,
  pages, sets, folders, and past exams can be deleted after a warning naming
  everything that goes (a page goes alone, and its folders stay), and Undo
  brings them back for 30 days.
- **Picking up again.** Continue, on Home and in a course, opens a set at its
  next unanswered question, and in a wide window the explanation opens beside
  the question.
- **Ten NCLEX question formats.** Single answer, priority, select all that
  apply, highlight, ordering, matching, matrix, a matrix where one row can
  fit more than one column, drop-down, and hot spot (mark the right places
  on a picture, a point for each place found), scored with
  partial credit. Every option explains why it is right or wrong. While she
  answers a choice question, she can strike out the choices she has ruled
  out, and restore one with the same tap. She can highlight any words of a
  question, a case study's table included, in yellow, blue, or pink, and take
  a highlight off again with the eraser.
- **Mark a picture.** Import has a marking tool: choose any picture, draw
  the right places on it as ovals, boxes, or free outlines, and it writes a
  hot spot question, with the picture shrunk to the sharpest size under
  300 KB. A file whose hot spot question leaves a place unmarked opens that
  question in the tool from the check result.
- **Timed exams** of 20, 40, or 60 questions, or all of them, drawn from the
  folders she picks, in proportion to each folder. A folder can have its own
  exam-only question bank, and an exam can be limited to the questions she got
  wrong.
- **Review** keeps every practice question she missed or marked "I'm guessing"
  until she gets it right; exam questions she gets wrong come back in a
  wrong-questions exam instead. **Terms** lists each course's definitions.
- **Installable.** Added to the Home Screen or the Dock, it opens full screen,
  with an iPhone layout and an iPad and Mac layout, in light or dark.
- **Private.** Only emails the owner approves can sign up. The public demo is
  three fixed questions that reach no account and save nothing. The owner has an
  admin account that sees each user account as its user does, frozen, and
  repairs it when something breaks. Delete account in Settings removes her user account and
  everything in it for good.

<p align="center">
  <img src="e2e/screenshots/desktop-light.png" alt="Home on a Mac, in light mode: the set to pick up again, then courses by semester, with the sidebar" width="49%">
  <img src="e2e/screenshots/desktop-dark.png" alt="A practice question on a Mac, in dark mode, after checking the answer" width="49%">
</p>
<p align="center">
  <img src="e2e/screenshots/iphone-light.png" alt="A practice question with a table of readings on an iPhone, in light mode" width="32%">
  <img src="e2e/screenshots/iphone-dark.png" alt="A course on an iPhone, in dark mode: Exam, Review, and Terms, then its folders under each exam, one of them open on its sets" width="32%">
  <img src="e2e/screenshots/iphone-settings-dark.png" alt="Settings on an iPhone, in dark mode" width="32%">
</p>
<p align="center"><sub>A local copy with invented sample questions.</sub></p>

For study use only; not clinical advice.

## How it is built

| Piece | What it uses |
|---|---|
| Screens (this repository) | React and TypeScript with Vite, an installable web app (PWA), served by Caddy from the web image; types generated from the API's contract |
| API ([D-E-A-G/qbank-server](https://github.com/D-E-A-G/qbank-server)) | Hono and TypeScript on Node, zod on every request, an OpenAPI description generated from the routes, and the question formats, scoring, exam planning, and import checks |
| Database | Postgres 16 through Drizzle, used by the API |
| Sign-in | Better Auth: email and password, saved and filled in by the browser or the iPhone |
| Tests | Vitest, and Playwright on iPhone and desktop browsers against the web image and the API image |
| Hosting | One DigitalOcean server declared in OpenTofu, running Caddy, the screens, the API, and Postgres in Docker Compose; nightly database backups to Cloudflare R2 |
| CI and deploys | GitHub Actions: every change is linted, type-checked, tested, built, run end to end, and checked for secrets; merging to `main` deploys the new web image over Tailscale |

Every rule lives behind the API, not in the screens, so a native iOS app could
use the same API, accounts, and data. The full product spec, with every
screen, rule, and decision, is in [`docs/product-spec.md`](docs/product-spec.md).
The server's setup, from OpenTofu to backups, is in the private
[D-E-A-G/deag-infra](https://github.com/D-E-A-G/deag-infra) repository. This
repository builds the web image (the built screens, served by Caddy, which
the server sends every request to that is not for the API) and asks the server
to deploy it; everything that deploy needs to know about the server is in
Actions secrets. The API is built and deployed from the private
[D-E-A-G/qbank-server](https://github.com/D-E-A-G/qbank-server) repository.

## The API

The screens are one client of the API, and use nothing else. The API lives in
the private [D-E-A-G/qbank-server](https://github.com/D-E-A-G/qbank-server)
repository, which builds and deploys it and holds every rule: scoring, Review,
exams, and imports. On the server, Caddy sends `/api`, `/api/*`, `/health`, and
`/openapi.json` to the API and everything else to the web image, on the same
hostname.

The API describes itself at `/openapi.json`. A copy is pinned in
[`apps/web/contract/openapi.json`](apps/web/contract/openapi.json), and
[`pin.json`](apps/web/contract/pin.json) beside it names the qbank-server commit
it came from and the API image built from that commit.

- `pnpm openapi` generates the screens' types, `apps/web/src/api-schema.ts`,
  from the pinned copy with openapi-typescript. A test fails when the two
  differ.
- The end-to-end tests run against that API image, and `/health` must name
  the pinned commit. Before they run, CI also checks that the image serves the
  pinned copy.
- The Contract workflow compares the pinned copy with the live `/openapi.json`
  every day, and fails once the live API serves a different one.

To pin a newer API, pick a commit on qbank-server's `main` whose image was
published: the Deploy job of its CI run shows
`IMAGE: ghcr.io/d-e-e-g/nclex-qbank-api@sha256:...`. Then:

```sh
commit=<the qbank-server commit>
gh api "repos/D-e-e-g/qbank-server/contents/apps/api/openapi.json?ref=$commit" \
  -H "Accept: application/vnd.github.raw" >apps/web/contract/openapi.json
# Put the commit and the image in apps/web/contract/pin.json, then:
pnpm openapi
pnpm typecheck   # shows what the new contract changes for the screens
```

## Run it locally

You need Node 24 (see `.node-version`), pnpm (through Corepack), and the API.
Run the API from a qbank-server checkout, as its README describes, on port 8080
with `BETTER_AUTH_URL=http://localhost:8080` and `SEED_ACCOUNTS=1`. Then:

```sh
corepack enable
pnpm install
pnpm dev
```

Open <http://localhost:5173>. Vite sends `/api`, `/health`, and
`/openapi.json` to the API on port 8080 and reloads the screens on every
change. Sign in with a sample account: `student@example.com` /
`student-pass-1`, or the admin, `owner@example.com` / `admin-pass-1`. Import a
question file from Import. The API describes the format in its contract, under
`x-question-format` (see [The import file](docs/product-spec.md#the-import-file)
in the spec).

To run the site the way the server does, `e2e/stack.sh up` builds the web
image and starts it with the pinned API image, Postgres, and Caddy in front, at
<http://localhost:4318>. It needs Docker, and `docker login ghcr.io` with read
access to the `nclex-qbank-api` package. `e2e/stack.sh down` stops it and drops
the database.

Checks, as CI runs them:

```sh
pnpm lint
pnpm typecheck
pnpm test        # includes the contract test
pnpm build
pnpm exec playwright install chromium webkit   # once
e2e/stack.sh up  # the end-to-end tests start from an empty database
pnpm test:e2e
e2e/stack.sh down
```

`pnpm lint` also keeps every hand-written source file at or under 1,000 lines
of code. A code line is a line that is not blank and not only a comment,
counted the way ESLint's `max-lines` rule counts with blank lines and comments
skipped. The check covers the JavaScript and TypeScript ESLint already checks,
tests included. Generated files, the bundled design system, lock files, the
pinned API contract, snapshots, and build output are named, each with a
reason, in [`scripts/max-lines.config.json`](scripts/max-lines.config.json).

The `allow` list in that file names files already over the limit, each with
its code-line count, for reference. Those files are exempt for now: the check
warns if a listed file grows past its recorded count, if the file is gone, or
if it is now at or under 1,000, and it still passes. Nothing is over the limit
today, so the list is empty. A file that is not listed, including any new
file, fails at over 1,000 lines of code. When a listed file shrinks but stays
over 1,000, the check prints the lower count; put that number in the entry.
The no-growth rule for a listed file switches on when that file is split:
remove its entry in the split, along a real responsibility seam, and the
files that replace it are ordinary source files under the 1,000-line limit.

## Who made it

Qbank was built by Dimitry Gallego.

Copyright (c) 2026 Dimitry Gallego. All rights reserved.
