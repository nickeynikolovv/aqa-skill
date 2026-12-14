---
name: qa-automation-framework
description: Build, extend or audit a professional test automation framework. Playwright + TypeScript for UI and UI+API projects, Jest + Axios + TypeScript for API-only projects, with type-aware ESLint, Prettier, HTML/JUnit/Allure reporting, GitHub Actions or GitLab CI, zod contract validation and read-only database verification. Includes an interactive scaffold script, an anti-pattern audit and a verification gate, so the result is checked rather than assumed. Use when asked to set up, scaffold, bootstrap or create a test automation project or framework, add UI/API/DB tests to one, automate a web app or API with Playwright or Jest, or review and improve an existing automation suite.
---

# QA automation framework

Produces a test automation framework a senior QA engineer would be proud to show: layered, typed,
parallel-safe, self-verifying, CI-ready. Then fills it with meaningful tests for the real application.

`<skill-dir>` below means the directory containing this SKILL.md.

## What gets built

| Project type | Stack | Highlights |
|---|---|---|
| `ui` | Playwright + TypeScript | Page objects + components, fixtures, login once via storageState, axe accessibility checks |
| `ui-api` | Playwright + TypeScript (browser + `request`) | Everything in `ui` + API service objects, zod contract validation, worker-scoped auth, hybrid E2E (API setup, UI verify) |
| `api` | Jest + Axios + TypeScript | Axios client that never throws on status, service objects, `toHaveStatus` / `toMatchSchema` matchers, token cached per worker |

All types get: zod-validated env config, unique data builders (faker), optional PostgreSQL/MySQL read-only
verification, type-aware ESLint + test-runner plugin rules, Prettier, strict TypeScript, path aliases,
HTML + JUnit reports (optional Allure), GitHub Actions or GitLab CI (sharded for Playwright), `scripts/audit.mjs`,
`scripts/verify.sh`, and a project `CLAUDE.md` + `README.md`.

## Workflow

Follow the phases in order. Keep the user informed with one short line per phase.

### Phase 0: New or existing?

- **Existing suite** (package.json with Playwright/Jest, specs present): do NOT scaffold over it. Read
  `references/discovery.md` ("Existing project"), run `node <skill-dir>/scripts/audit.mjs --root <project>`,
  baseline its checks and tests, report prioritised gaps, then improve in place using the templates as a source.
- **New framework**: continue.

### Phase 1: Discovery

Read `references/discovery.md`. Ask the user with AskUserQuestion (two rounds max, skip what is known):
project type, login yes/no, database (none/postgres/mysql), CI (github/gitlab/none), then URLs, test-id
attribute, reporter, name/folder. Default when the user does not care: `--auth yes --db none --ci github --reporter html`.

### Phase 2: Scaffold

Preview, then generate (non-interactive: always pass every flag, the shell has no TTY for prompts):

```bash
node <skill-dir>/scripts/scaffold.mjs --type ui-api --name shop-tests --dir ./shop-tests \
  --base-url https://shop.example.com --api-url https://shop.example.com/api \
  --test-id data-testid --auth yes --db postgres --ci github --reporter html --yes --dry-run
# same command without --dry-run to write files, npm install, install chromium, format
```

The user can also run it interactively in their own terminal: `node <skill-dir>/scripts/scaffold.mjs`.
If npm install fails (e.g. offline, peer conflict), fix the cause; `--no-install` writes files only.

Immediately run the static gate and fix anything red before going further:
```bash
cd <project> && bash scripts/verify.sh --static
```

### Phase 3: Explore the real system

Templates contain generic examples marked `TODO(adapt)`. Replace them with reality, never with guesses.
- **UI**: use the Playwright MCP browser if available (navigate, snapshot, read roles/names); otherwise run
  `node <skill-dir>/scripts/explore.mjs <url...> [--login <url> --user <u> --pass <p>]` from the project: it prints
  the accessibility tree, test ids, form fields and XHR calls of each page. Quote URLs that contain `?` or `&`
  (`'https://app.test/search?q=x'`): zsh treats `?` as a wildcard and fails with "no matches found". Map flows, forms, exact validation
  messages, test ids. Try the special/edge accounts the app offers: they often expose real bugs.
- **Credentials**: env names are `TEST_USERNAME` / `TEST_PASSWORD` (a username or an email, whatever the app uses).
- **API**: read the OpenAPI/Swagger spec if there is one; otherwise make real requests and record status codes,
  bodies, error shapes, auth flow. Note anything that looks like a bug.
- **DB**: get the table/column names for the entities under test; confirm the user is read-only.

### Phase 4: Test plan

Read `references/test-design.md`. Write a risk-based plan (P1 critical paths, P2 negative/validation/permissions,
P3 edge cases), 10-15 cases, with how each precondition is created (API/UI/DB). Show it to the user and
incorporate feedback before writing tests. In autonomous mode, write it to `TEST_PLAN.md` and continue.

### Phase 5: Implement in vertical slices

One flow at a time: adapt or add page objects / services / schemas / builders / queries, register fixtures,
write the specs, run them, read failures, fix root causes. Then the next flow.

Load the reference for what you are writing:
- UI: `references/playwright-ui.md` (locators, waiting, assertions, POM, fixtures, auth, mocking, a11y, flaky triage)
- API with Playwright: `references/playwright-api.md` (also holds the endpoint checklist used by both API stacks)
- API with Jest + Axios: `references/jest-axios-api.md`
- Database: `references/db-verification.md`
- Structure and naming: `references/architecture.md`
- Lint/format/TS rules: `references/lint-format.md`; reports: `references/reporting.md`; pipelines: `references/ci.md`

### Phase 6: Verify (mandatory, never skip)

Read `references/quality-gates.md` and run every gate:
1. `bash scripts/verify.sh --static`: format, type-aware lint, tsc, audit
2. Run each new spec file; diagnose failures from traces/output; app bugs are reported, not hidden
3. Mutation sanity check on key tests: would it fail if the feature broke? Prove it for at least one P1 test
4. `bash scripts/verify.sh`: tests + stability run (repeat 3, retries 0, 4 workers). Any flaky result = not done
5. Self-review checklist in `quality-gates.md`; `bash scripts/verify.sh --strict` once no `TODO(adapt)` remains

### Phase 7: Independent review

If the `qa-automation-reviewer` agent is available, delegate a review of the project (or the diff) to it.
It is read-only and returns prioritised findings. Fix every Blocker and Major, re-run Phase 6 step 4, and
list what was fixed and what was consciously left. If the agent is not available, do the checklist review
yourself in a separate pass, reading every file fresh as a sceptical reviewer.

### Phase 8: Report

Use the final report format in `references/quality-gates.md`: what was built, evidence (gate output),
bugs found in the app, what is not covered and why, reviewer outcome, next steps (CI secrets to set).

## Non-negotiable rules

These hold for every line of test code, generated or hand-written:

1. **Locators**: role/label/text/test-id; only ones observed in the real app; no XPath, generated classes, nth-child chains.
2. **Waiting**: auto-waiting + web-first assertions + `expect.poll`; never sleeps, `networkidle`, `waitForSelector`, `force`.
3. **Assertions prove behaviour**: business outcome, exact status + schema + values for APIs. A test that cannot fail is a bug.
4. **Independence**: unique data per test, setup via API/fixtures, cleanup in teardown, no order dependency, parallel-safe.
5. **Layers**: tests assert; page objects/services act; SQL only in queries; env only via `src/config/env.ts`.
6. **Never weaken a test to make it pass**: no added waits, retries, `.skip`, looser matchers. Find the root cause.
7. **Types and hygiene**: strict TS, no `any` / `@ts-ignore` / `.only` / `console.log` / secrets in code.
8. **Evidence over claims**: report only what the gates showed. If something could not be run (no access to the app,
   missing credentials), say exactly that and what remains unverified.

## Scripts

| Script | Purpose |
|---|---|
| `scripts/scaffold.mjs` | Generates the framework from `templates/` (interactive or flags; `--dry-run`, `--no-install`, `--force`) |
| `scripts/audit.mjs` | Static anti-pattern scan (hard waits, force, XPath, snapshot assertions, assertions in POMs, SQL injection, secrets, tests without assertions, TODO(adapt)); `--json`, `--strict` |
| `scripts/explore.mjs` | Maps pages without the MCP browser: accessibility tree, test ids, form fields, XHR calls; optional form login |
| `scripts/verify.sh` | Quality gate: deps, prettier, eslint, tsc, audit, TODO markers, tests, stability; `--static`, `--quick`, `--repeat N`, `--grep`, `--strict` |

Both `audit.mjs` and `verify.sh` are copied into every generated project (`npm run audit`, `npm run verify`).

## Templates

`templates/` holds layered sources rendered by the scaffold: `shared`, `playwright/{core,ui,api,e2e}`,
`jest/core`, `api-common`, `db`, `ci/{github,gitlab}`. Conditional blocks use `// @if <flag>` ... `// @endif`
(also `#` and `<!-- -->` comment styles, `@elif`, `@else`, `&&`, `||`, `!`). Flags: `ui api pw jest auth db
postgres mysql ci github gitlab allure`. When extending a project by hand, copy from the matching layer and
remove the directive lines.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Invalid environment configuration` at startup | Fill `.env` (copied from `.env.example`); if `.env` is filled, the project may have an old `env.ts` that loads `.env` from the current folder: load it by path (`resolve(__dirname, '../../.env')`) or run from the project root; CI: set the variables listed in `references/ci.md` |
| API calls hit the wrong URL (base path lost) | Endpoint paths must be relative (`'users'`), `API_URL` keeps its trailing slash |
| Lint errors about floating promises | A missing `await`: add it, do not disable the rule |
| Tests pass alone, fail in parallel | Shared data or state: use builders/fixtures, check cleanup |
| `getByTestId` finds nothing | `TEST_ID_ATTRIBUTE` does not match the app's attribute (locally in `.env`, in CI the repository variable or the default in the workflow) |
| `Cannot navigate to invalid URL`, 1 worker, no setup project | Run from the project root: Playwright found no `playwright.config.ts`. From elsewhere pass `-c <path>/playwright.config.ts` |
| Tests late in a long run land on the login page | The saved session expired mid-run (setup warns about short sessions); see the Authentication section of `references/playwright-ui.md` |
| Tests fail with `uncaught exceptions in the page` | The page threw: a real app bug unless it comes from a third party; ignore those with `ignoredPageErrors`, never the app's own errors |
| Peer dependency conflict on install | Retry with the versions npm suggests; keep TypeScript and typescript-eslint compatible |
