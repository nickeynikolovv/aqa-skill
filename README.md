# QA Automation for Claude Code

This repo adds a **skill** and a **reviewer agent** to [Claude Code](https://claude.com/claude-code). With them, Claude
builds professional test automation frameworks, checks its own work and reviews test code the way a senior QA engineer would.

| Component | What it does |
|---|---|
| **`qa-automation-framework`** skill | Asks what you're testing, generates a complete framework, adapts it to the real app, writes risk-based tests and proves they're stable |
| **`qa-automation-reviewer`** agent | A read-only reviewer for test code. It runs the checks, verifies every finding and returns a prioritised report with fixes and a scorecard |

## What the skill builds

| You're testing | Stack |
|---|---|
| UI only | Playwright + TypeScript |
| UI + API | Playwright + TypeScript (browser + `request`), with hybrid E2E: set up through the API, verify in the UI |
| API only | Jest + Axios + TypeScript |

Optional extras: **PostgreSQL/MySQL** read-only data checks, **GitHub Actions** or **GitLab CI**, and **Allure** reports.

Every generated project includes:

- **Architecture**: page objects + components, API service objects, fixtures, data builders, path aliases
- **Contract safety**: zod schemas validate every API response, and the environment config is validated at startup
- **Stability**: auto-waiting and web-first assertions only, login once via `storageState` (with a warning in the report when the session expires within 30 minutes), worker-scoped API auth, unique data and automatic cleanup
- **Hidden errors**: UI tests fail on uncaught exceptions in the page by default; tests that expect an error can opt out, and third-party noise can be ignored by pattern
- **Guard rails**: type-aware ESLint (catches a missing `await`), Playwright/Jest plugin rules, Prettier, strict TypeScript
- **Self-checks**: `scripts/audit.mjs` (anti-pattern scan) and `scripts/verify.sh` (format, lint, types, audit, tests, 3 stability runs); `npm run test:stability` runs a deeper 5-run check
- **Reporting**: HTML + JUnit (+ Allure); sharded Playwright runs merged into one report
- **CI**: quality job first, then the tests (Playwright split into 4 parallel shards), with artifacts kept on failure. Secrets reach only the test jobs, and the URLs and test-id attribute default to your scaffold choices, so the first run works before you set any repository variables
- **Docs**: a project `README.md` and a `CLAUDE.md` so future AI work follows the same rules

## Install

**Option 1: as a Claude Code plugin**

```
/plugin marketplace add nickeynikolovv/aqa-skill
/plugin install qa-automation@qa-automation-tools
```

**Option 2: install script**

```bash
git clone https://github.com/nickeynikolovv/aqa-skill.git
cd aqa-skill
./install.sh                      # for all your projects (~/.claude)
./install.sh --project ~/my-app   # for one project (commit its .claude/ folder to share it)
./install.sh --link               # symlink, so edits in this repo apply right away
```

Start a new Claude Code session after installing.

**Update**

| Installed with | To update |
|---|---|
| Plugin | `/plugin marketplace update qa-automation-tools` |
| `./install.sh --link` | `git pull` in this repo; the symlinks pick up the changes |
| `./install.sh` (copy) | `git pull`, then run `./install.sh` again |

Projects generated earlier keep the templates they were created with.

## Use

**Build a framework**

```
> Build a Playwright + TypeScript automation framework for https://shop.example.com and its API
> /qa-automation-framework
```

Claude asks about project type, login, database, CI and reporting. Then it scaffolds the project,
explores the real app, writes a test plan, implements it flow by flow and runs the quality checks. At the end
it reports what was built, the evidence that it works, any bugs found and what isn't covered.

**Review tests**

```
> Review my tests with the qa-automation-reviewer agent
> Use the qa-automation-reviewer to review the changes on this branch
```

**Run the scaffold yourself**

```bash
node skills/qa-automation-framework/scripts/scaffold.mjs            # interactive questions
node skills/qa-automation-framework/scripts/scaffold.mjs --help     # all flags
```

**In a generated project** (run every command from the project root)

| Command | What it does |
|---|---|
| `npm test` | Run all tests |
| `npm run check` | Format check, lint, typecheck, anti-pattern audit |
| `npm run verify` | `check` + tests + 3 stability runs: the definition of done |
| `npm run test:stability` | Deeper flakiness check: 5 runs without retries |
| `npm run report` | Open the last HTML report (Playwright projects) |

## How the skill checks its own work

1. **Static gate**: Prettier, type-aware ESLint, `tsc`, anti-pattern audit
2. **Behaviour**: each new spec is run, and failures are diagnosed from traces. Bugs in the app are reported, not hidden
3. **Mutation sanity check**: key tests are shown to fail when the expected outcome changes
4. **Stability**: the suite runs repeatedly with no retries, so any flaky result means the work isn't done
5. **Self-review checklist**, then the **independent reviewer agent**. Blocker and Major findings are fixed

It never makes a test pass by adding waits, retries, skips or weaker assertions.

## Repository layout

```
.claude-plugin/                 plugin + marketplace manifests
agents/qa-automation-reviewer.md
skills/qa-automation-framework/
  SKILL.md                      workflow, rules, script reference
  references/                   loaded when needed: discovery, architecture, test design, Playwright UI,
                                Playwright API, Jest + Axios, DB verification, lint/format, reporting, CI,
                                quality gates
  scripts/
    scaffold.mjs                generates a project from templates (interactive or flags, --dry-run)
    audit.mjs                   anti-pattern scan (--json, --strict)
    explore.mjs                 maps pages (a11y tree, test ids, forms, XHR) when the MCP browser is not available;
                                quote URLs that contain ? or &
    verify.sh                   quality gate (--static, --quick, --repeat N, --strict)
  templates/                    template layers: shared, playwright/{core,ui,api,e2e}, jest/core,
                                api-common, db, ci/{github,gitlab}
install.sh
```

## Requirements

Node.js 20+ (24 recommended), npm and Claude Code. The Playwright MCP server is optional but recommended,
so Claude can look at the real app: `claude mcp add playwright npx @playwright/mcp@latest`.

The scaffold installs the latest versions of all dependencies when it runs, and the quality gate checks
that the generated project compiles and lints cleanly with them.
