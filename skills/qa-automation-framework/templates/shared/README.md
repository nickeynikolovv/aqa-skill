# {{PROJECT_NAME}}

{{STACK_SUMMARY}}

## Setup

```bash
npm ci
<!-- @if ui -->
npx playwright install --with-deps chromium
<!-- @endif -->
cp .env.example .env   # then fill in the values
```

## Running tests

| Command | What it does |
|---|---|
| `npm test` | All tests |
| `npm run test:smoke` | Only `@smoke` tests |
<!-- @if ui -->
| `npm run test:browser` | Browser tests only |
| `npm run test:watch` | Playwright UI mode (watch, time-travel debugging) |
| `npm run test:headed` | Browser tests with a visible browser |
| `npm run test:debug` | Step through a test with the Playwright Inspector |
<!-- @endif -->
<!-- @if pw && api -->
| `npm run test:api` | API tests only |
<!-- @endif -->
| `npm run test:stability` | Deeper flakiness check: 5 runs without retries (`verify` does 3) |
| `npm run check` | Prettier check, ESLint, TypeScript, anti-pattern audit |
| `npm run verify` | `check` + tests + stability: the definition of done |
<!-- @if pw -->
| `npm run report` | Open the last HTML report |
<!-- @endif -->
<!-- @if allure -->
| `npm run allure:report` | Build and open the Allure report |
<!-- @endif -->

## Project structure

```
<!-- @if pw -->
src/fixtures/       Custom fixtures (tests import test/expect from @fixtures)
<!-- @endif -->
<!-- @if ui -->
src/pages/          Page objects and components (locators + actions, no assertions)
<!-- @endif -->
<!-- @if pw && api -->
src/api/            API service objects, one per resource
<!-- @endif -->
<!-- @if jest -->
src/clients/        Axios client factory
src/services/       API service objects, one per resource
<!-- @endif -->
<!-- @if api -->
src/schemas/        Zod schemas: the API contract, validated on every response
<!-- @endif -->
<!-- @if db -->
src/db/             Read-only database client and queries for verification
<!-- @endif -->
src/data/builders/  Unique test data builders
src/config/         Validated environment configuration
tests/              Specs, grouped by area
scripts/            verify.sh (quality gate) and audit.mjs (anti-pattern scan)
```

## Design decisions

<!-- @if ui -->
- **User-facing locators** (`getByRole`, `getByLabel`) and **web-first assertions** only: resilient to markup changes, no sleeps.
<!-- @endif -->
<!-- @if ui && auth -->
- **Log in once** in a setup project and reuse the session (`storageState`); login tests opt out explicitly.
<!-- @endif -->
<!-- @if api -->
- **Contract validation**: every response body is parsed with a zod schema, so contract drift fails with a field-level message.
- **Raw vs typed service methods**: `createRaw()` for negative tests, `create()` for setup and happy paths.
<!-- @endif -->
<!-- @if pw && api -->
- **Worker-scoped authenticated API context**: one login per worker, not per test.
<!-- @endif -->
<!-- @if db -->
- **Database verification** through a read-only client with parameterised queries and polling for async writes.
<!-- @endif -->
- **Independent tests**: <!-- @if ui -->a fresh browser context per test<!-- @endif --><!-- @if ui && api -->, <!-- @endif --><!-- @if api -->unique data and automatic cleanup through the API<!-- @endif -->, so the suite runs fully parallel.
- **Strict quality gate**: type-aware ESLint (catches missing `await`), Prettier, strict TypeScript and an anti-pattern audit run in CI before the tests.
<!-- @if github -->
- **CI** (GitHub Actions): quality job, then tests<!-- @if pw --> sharded 4 ways, merged into one HTML report<!-- @endif -->; JUnit results uploaded.
<!-- @endif -->
<!-- @if gitlab -->
- **CI** (GitLab): quality stage, then tests<!-- @if pw --> in 4 parallel shards, merged into one HTML report<!-- @endif -->; JUnit shown in merge requests.
<!-- @endif -->
