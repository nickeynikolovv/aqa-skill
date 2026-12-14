#!/usr/bin/env node
/**
 * Scaffolds a professional test automation framework from this skill's templates.
 *
 * Project types:
 *   ui      Playwright + TypeScript (browser tests)
 *   ui-api  Playwright + TypeScript (browser + API tests, hybrid E2E)
 *   api     Jest + Axios + TypeScript (API tests only)
 *
 * Interactive (asks for anything missing):
 *   node scaffold.mjs
 *
 * Non-interactive (what Claude should run after asking the user):
 *   node scaffold.mjs --type ui-api --name shop-tests --dir ./shop-tests \
 *     --base-url https://shop.example.com --api-url https://shop.example.com/api \
 *     --auth yes --db postgres --ci github --reporter html --yes
 *
 * Other flags: --test-id <attr>  --no-install  --dry-run  --force  --help
 * Requires Node.js 20+. No dependencies.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES_DIR = join(SKILL_DIR, 'templates');
const SCRIPTS_DIR = join(SKILL_DIR, 'scripts');

const CHOICES = {
  type: {
    ui: 'UI only: Playwright + TypeScript',
    'ui-api': 'UI + API: Playwright + TypeScript for both, plus hybrid E2E tests',
    api: 'API only: Jest + Axios + TypeScript',
  },
  auth: { yes: 'The app/API needs a login', no: 'No login needed' },
  db: { none: 'No database verification', postgres: 'PostgreSQL', mysql: 'MySQL / MariaDB' },
  ci: { github: 'GitHub Actions', gitlab: 'GitLab CI', none: 'No CI pipeline' },
  reporter: { html: 'HTML + JUnit (built in)', allure: 'HTML + JUnit + Allure' },
};

const DEFAULTS = {
  auth: 'yes',
  db: 'none',
  ci: 'github',
  reporter: 'html',
  'test-id': 'data-testid',
  'base-url': 'https://example.com',
  'api-url': 'https://api.example.com',
};

const BOOLEAN_FLAGS = new Set(['yes', 'dry-run', 'force', 'no-install', 'help']);
const VALUE_FLAGS = new Set(['type', 'name', 'dir', 'auth', 'db', 'ci', 'reporter', 'base-url', 'api-url', 'test-id']);

const color = (code) => (text) => (process.stdout.isTTY ? `\x1b[${code}m${text}\x1b[0m` : String(text));
const bold = color('1');
const dim = color('2');
const green = color('32');
const yellow = color('33');
const red = color('31');

function fail(message, exitCode = 1) {
  console.error(red(`\n✖ ${message}\n`));
  process.exit(exitCode);
}

function usage() {
  const lines = [
    bold('Usage: node scaffold.mjs [flags]'),
    '',
    'Flags (anything missing is asked interactively; with --yes or no TTY, defaults are used):',
    `  --type       ${Object.keys(CHOICES.type).join(' | ')}   (required without a TTY)`,
    '  --name       project name (default: folder name)',
    '  --dir        target folder (default: ./<name>)',
    `  --auth       ${Object.keys(CHOICES.auth).join(' | ')}   (default: ${DEFAULTS.auth})`,
    `  --db         ${Object.keys(CHOICES.db).join(' | ')}   (default: ${DEFAULTS.db})`,
    `  --ci         ${Object.keys(CHOICES.ci).join(' | ')}   (default: ${DEFAULTS.ci})`,
    `  --reporter   ${Object.keys(CHOICES.reporter).join(' | ')}   (default: ${DEFAULTS.reporter})`,
    `  --base-url   app URL for UI tests (default: ${DEFAULTS['base-url']})`,
    `  --api-url    API base URL (default: ${DEFAULTS['api-url']})`,
    `  --test-id    attribute for getByTestId (default: ${DEFAULTS['test-id']})`,
    '  --no-install write files only, skip npm install / browser install / formatting',
    '  --dry-run    print the plan and file list, write nothing',
    '  --force      allow a non-empty target folder (existing files are overwritten)',
    '  --yes        never prompt; use defaults for anything missing',
  ];
  console.info(lines.join('\n'));
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (!raw.startsWith('--')) fail(`Unexpected argument "${raw}". Run with --help.`, 2);
    const [key, inlineValue] = raw.slice(2).split(/=(.*)/s, 2);
    if (BOOLEAN_FLAGS.has(key)) {
      args[key] = true;
    } else if (VALUE_FLAGS.has(key)) {
      const value = inlineValue ?? argv[++i];
      if (value === undefined || value.startsWith('--')) fail(`Flag --${key} needs a value.`, 2);
      args[key] = value;
    } else {
      fail(`Unknown flag --${key}. Run with --help.`, 2);
    }
  }
  return args;
}

async function askChoice(rl, label, key) {
  const options = Object.entries(CHOICES[key]);
  const defaultIndex = Math.max(
    0,
    options.findIndex(([value]) => value === DEFAULTS[key]),
  );
  console.info(`\n${bold(label)}`);
  options.forEach(([value, text], index) => console.info(`  ${index + 1}) ${value.padEnd(8)} ${dim(text)}`));
  for (;;) {
    const answer = (await rl.question(`Choose 1-${options.length} [${defaultIndex + 1}]: `)).trim();
    if (answer === '') return options[defaultIndex][0];
    const byNumber = options[Number(answer) - 1];
    if (byNumber) return byNumber[0];
    if (CHOICES[key][answer]) return answer;
    console.info(yellow('  Not a valid choice.'));
  }
}

async function askText(rl, label, fallback) {
  const answer = (await rl.question(`${bold(label)} [${fallback}]: `)).trim();
  return answer || fallback;
}

async function resolveOptions(args) {
  const interactive = process.stdin.isTTY && !args.yes;
  const options = { ...args };

  if (!interactive && !options.type) {
    fail(
      'Missing --type (ui | ui-api | api). Without a terminal every choice must come from flags, e.g.\n' +
        '  node scaffold.mjs --type ui-api --name my-tests --base-url https://app.example.com --api-url https://app.example.com/api --yes',
      2,
    );
  }

  const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : undefined;
  try {
    if (rl) console.info(bold('\nTest automation framework scaffold\n'));
    options.type ??= await askChoice(rl, 'What are you testing?', 'type');
    const defaultName = options.dir ? basename(resolve(options.dir)) : 'qa-automation';
    options.name ??= rl ? await askText(rl, '\nProject name', defaultName) : defaultName;
    options.dir ??= `./${options.name}`;
    options.auth ??= rl ? await askChoice(rl, 'Does it need a login?', 'auth') : DEFAULTS.auth;
    if (options.type !== 'api') {
      options['base-url'] ??= rl ? await askText(rl, '\nApp URL (BASE_URL)', DEFAULTS['base-url']) : DEFAULTS['base-url'];
      options['test-id'] ??= rl
        ? await askText(rl, 'Test id attribute (data-testid, data-test, data-qa...)', DEFAULTS['test-id'])
        : DEFAULTS['test-id'];
    }
    if (options.type !== 'ui') {
      options['api-url'] ??= rl ? await askText(rl, '\nAPI base URL (API_URL)', DEFAULTS['api-url']) : DEFAULTS['api-url'];
    }
    options.db ??= rl ? await askChoice(rl, 'Verify data in a database?', 'db') : DEFAULTS.db;
    options.ci ??= rl ? await askChoice(rl, 'CI pipeline?', 'ci') : DEFAULTS.ci;
    options.reporter ??= rl ? await askChoice(rl, 'Reporting?', 'reporter') : DEFAULTS.reporter;
  } finally {
    rl?.close();
  }

  for (const key of Object.keys(CHOICES)) {
    if (!CHOICES[key][options[key]]) {
      fail(`Invalid --${key} "${options[key]}". Valid: ${Object.keys(CHOICES[key]).join(', ')}`, 2);
    }
  }
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(options.name)) {
    fail(`Invalid --name "${options.name}": use lowercase letters, digits, ".", "_" or "-".`, 2);
  }
  for (const key of ['base-url', 'api-url']) {
    if (options[key] && !/^https?:\/\/\S+$/.test(options[key])) fail(`--${key} must be an http(s) URL.`, 2);
  }
  return options;
}

function buildPlan(options) {
  const ui = options.type !== 'api';
  const api = options.type !== 'ui';
  const pw = options.type !== 'api';
  const jest = options.type === 'api';
  const flags = {
    ui,
    api,
    pw,
    jest,
    auth: options.auth === 'yes',
    db: options.db !== 'none',
    postgres: options.db === 'postgres',
    mysql: options.db === 'mysql',
    ci: options.ci !== 'none',
    github: options.ci === 'github',
    gitlab: options.ci === 'gitlab',
    allure: options.reporter === 'allure',
  };

  const layers = ['shared'];
  if (pw) layers.push('playwright/core');
  if (ui) layers.push('playwright/ui');
  if (pw && api) layers.push('playwright/api');
  if (ui && api) layers.push('playwright/e2e');
  if (jest) layers.push('jest/core');
  if (api) layers.push('api-common');
  if (flags.db) layers.push('db');
  if (flags.ci) layers.push(`ci/${options.ci}`);

  const stack = [
    pw ? 'Playwright + TypeScript' : 'Jest + Axios + TypeScript',
    { ui: 'UI tests', 'ui-api': 'UI, API and hybrid E2E tests', api: 'API tests' }[options.type],
    flags.db ? `${options.db === 'postgres' ? 'PostgreSQL' : 'MySQL'} verification` : null,
    'ESLint + Prettier',
    flags.allure ? 'HTML, JUnit and Allure reports' : pw ? 'HTML and JUnit reports' : 'HTML and JUnit reports',
    flags.ci ? CHOICES.ci[options.ci] : null,
  ].filter(Boolean);

  const vars = {
    PROJECT_NAME: options.name,
    BASE_URL: options['base-url'] ?? DEFAULTS['base-url'],
    API_URL: options['api-url'] ?? DEFAULTS['api-url'],
    TEST_ID_ATTRIBUTE: options['test-id'] ?? DEFAULTS['test-id'],
    DB_URL_EXAMPLE:
      options.db === 'mysql' ? 'mysql://readonly:secret@localhost:3306/app' : 'postgres://readonly:secret@localhost:5432/app',
    STACK_SUMMARY: `Test automation framework: ${stack.join(', ')}.`,
  };

  return { flags, layers, vars, targetDir: resolve(options.dir) };
}

// ---------------------------------------------------------------------------------------------
// Template engine
//   Block directives on their own line, in any comment style:
//     // @if ui && !auth      # @if db       <!-- @if pw -->
//     // @elif api            // @else        // @endif
//   Inline (Markdown only, one line): text<!-- @if ui --> only for UI<!-- @endif --> more text
//   Expressions: flag, !flag, a && b, a || b (no parentheses; && binds tighter).
//   Variables: {{UPPER_CASE}}
// ---------------------------------------------------------------------------------------------

const DIRECTIVE = /^\s*(?:\/\/|#|<!--)\s*@(if|elif|else|endif)\b\s*(.*?)\s*(?:-->)?\s*$/;
const INLINE_IF = /<!--\s*@if\s+(.*?)\s*-->(.*?)<!--\s*@endif\s*-->/g;

function evaluate(expression, flags, file) {
  return expression.split('||').some((orPart) =>
    orPart.split('&&').every((term) => {
      const trimmed = term.trim();
      const negated = trimmed.startsWith('!');
      const name = negated ? trimmed.slice(1).trim() : trimmed;
      if (!(name in flags)) throw new Error(`${file}: unknown flag "${name}" in "@if ${expression}"`);
      return negated ? !flags[name] : flags[name];
    }),
  );
}

export function render(text, flags, vars, file = 'template') {
  const output = [];
  const stack = [];
  const lines = text.split('\n');
  lines.forEach((rawLine, index) => {
    const line = rawLine.replace(INLINE_IF, (_, expr, content) => (evaluate(expr, flags, file) ? content : ''));
    const match = line.match(DIRECTIVE);
    if (match) {
      const [, keyword, expression] = match;
      const top = stack.at(-1);
      if (keyword === 'if') {
        const result = evaluate(expression, flags, file);
        stack.push({ active: result, taken: result });
      } else if (!top) {
        throw new Error(`${file}:${index + 1}: @${keyword} without @if`);
      } else if (keyword === 'elif') {
        const result = !top.taken && evaluate(expression, flags, file);
        top.active = result;
        top.taken ||= result;
      } else if (keyword === 'else') {
        top.active = !top.taken;
        top.taken = true;
      } else {
        stack.pop();
      }
      return;
    }
    if (stack.every((frame) => frame.active)) output.push(line);
  });
  if (stack.length > 0) throw new Error(`${file}: ${stack.length} unclosed @if block(s)`);

  return output
    .join('\n')
    .replace(/\{\{([A-Z_]+)\}\}/g, (all, key) => (key in vars ? vars[key] : all))
    .replace(/\n{3,}/g, '\n\n');
}

function listFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

function outputPath(relativePath) {
  return relativePath
    .split(/[\\/]/)
    .map((part) => (part === 'gitignore' ? '.gitignore' : part))
    .join('/');
}

function renderAll(plan) {
  const files = new Map();
  for (const layer of plan.layers) {
    const layerDir = join(TEMPLATES_DIR, layer);
    if (!existsSync(layerDir)) throw new Error(`Template layer not found: ${layer}`);
    for (const file of listFiles(layerDir)) {
      const rel = outputPath(relative(layerDir, file));
      const content = render(readFileSync(file, 'utf8'), plan.flags, plan.vars, `${layer}/${rel}`);
      if (content.trim() === '') continue; // file only applies to other configurations
      if (files.has(rel)) throw new Error(`Two template layers write ${rel}`);
      files.set(rel, content.endsWith('\n') ? content : `${content}\n`);
    }
  }
  return files;
}

// ---------------------------------------------------------------------------------------------
// package.json
// ---------------------------------------------------------------------------------------------

function buildPackageJson(plan) {
  const { flags } = plan;
  const scripts = {};
  if (flags.pw) {
    scripts.test = 'playwright test';
    scripts['test:smoke'] = 'playwright test --grep @smoke';
    if (flags.ui) {
      scripts['test:browser'] = 'playwright test --project=chromium';
      scripts['test:headed'] = 'playwright test --project=chromium --headed';
      scripts['test:debug'] = 'playwright test --project=chromium --debug';
      scripts['test:watch'] = 'playwright test --ui';
      scripts.codegen = 'playwright codegen';
    }
    if (flags.api) scripts['test:api'] = 'playwright test --project=api';
    // One implementation for both runners: verify.sh. The gate (npm run verify) repeats 3 times; this deeper run 5.
    scripts['test:stability'] = 'bash scripts/verify.sh --stability-only --repeat 5';
    scripts.report = 'playwright show-report';
  } else {
    scripts.test = 'jest';
    scripts['test:smoke'] = 'jest -t @smoke';
    scripts['test:stability'] = 'bash scripts/verify.sh --stability-only --repeat 5';
  }
  Object.assign(scripts, {
    typecheck: 'tsc --noEmit',
    lint: 'eslint .',
    'lint:fix': 'eslint . --fix',
    format: 'prettier --write .',
    'format:check': 'prettier --check .',
    audit: 'node scripts/audit.mjs',
    check: 'npm run format:check && npm run lint && npm run typecheck && npm run audit',
    verify: 'bash scripts/verify.sh',
  });
  if (flags.allure) scripts['allure:report'] = 'allure generate ./allure-results -o allure-report && allure open allure-report';

  const devDependencies = [
    'typescript',
    '@types/node',
    'eslint',
    '@eslint/js',
    'typescript-eslint',
    'eslint-config-prettier',
    'prettier',
    'dotenv',
    'zod',
    '@faker-js/faker',
  ];
  if (flags.pw) devDependencies.push('@playwright/test', 'eslint-plugin-playwright');
  if (flags.ui) devDependencies.push('@axe-core/playwright');
  if (flags.jest) {
    devDependencies.push(
      'jest',
      '@jest/globals',
      '@swc/core',
      '@swc/jest',
      'axios',
      'eslint-plugin-jest',
      'jest-junit',
      'jest-html-reporters',
    );
  }
  if (flags.postgres) devDependencies.push('pg', '@types/pg');
  if (flags.mysql) devDependencies.push('mysql2');
  if (flags.allure) devDependencies.push(flags.pw ? 'allure-playwright' : 'allure-jest', 'allure');

  const pkg = {
    name: plan.vars.PROJECT_NAME,
    version: '1.0.0',
    private: true,
    description: plan.vars.STACK_SUMMARY,
    engines: { node: '>=20' },
    scripts,
  };
  return { pkg, devDependencies };
}

function run(command, args, cwd) {
  console.info(dim(`\n$ ${command} ${args.join(' ')}`));
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  return result.status === 0;
}

// ---------------------------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }

  const options = await resolveOptions(args);
  const plan = buildPlan(options);
  const files = renderAll(plan);
  const { pkg, devDependencies } = buildPackageJson(plan);

  console.info(`\n${bold('Plan')}`);
  console.info(`  ${plan.vars.STACK_SUMMARY}`);
  console.info(`  Target:  ${plan.targetDir}`);
  console.info(`  Options: ${Object.entries(options).filter(([k]) => VALUE_FLAGS.has(k)).map(([k, v]) => `--${k} ${v}`).join(' ')}`);
  console.info(`  Layers:  ${plan.layers.join(', ')}`);

  if (args['dry-run']) {
    console.info(`\n${bold('Files')} (${files.size + 3})`);
    [...files.keys(), 'package.json', 'scripts/audit.mjs', 'scripts/verify.sh']
      .sort()
      .forEach((file) => console.info(`  ${file}`));
    console.info(`\n${bold('devDependencies')}\n  ${devDependencies.join(' ')}`);
    console.info(yellow('\nDry run: nothing was written.'));
    return;
  }

  if (existsSync(plan.targetDir) && readdirSync(plan.targetDir).length > 0 && !args.force) {
    fail(`${plan.targetDir} is not empty. Use another --dir, or --force to write into it.`);
  }

  for (const [rel, content] of files) {
    const target = join(plan.targetDir, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  mkdirSync(join(plan.targetDir, 'scripts'), { recursive: true });
  copyFileSync(join(SCRIPTS_DIR, 'audit.mjs'), join(plan.targetDir, 'scripts/audit.mjs'));
  copyFileSync(join(SCRIPTS_DIR, 'verify.sh'), join(plan.targetDir, 'scripts/verify.sh'));
  chmodSync(join(plan.targetDir, 'scripts/verify.sh'), 0o755);
  writeFileSync(join(plan.targetDir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  if (!existsSync(join(plan.targetDir, '.env'))) {
    copyFileSync(join(plan.targetDir, '.env.example'), join(plan.targetDir, '.env'));
  }
  console.info(green(`\n✔ Wrote ${files.size + 4} files to ${plan.targetDir}`));

  const problems = [];
  if (!args['no-install']) {
    if (!run('npm', ['install', '--save-dev', '--no-fund', '--no-audit', ...devDependencies], plan.targetDir)) {
      problems.push('npm install failed: fix the error above, then run `npm install` in the project.');
    } else {
      if (plan.flags.ui && !run('npx', ['playwright', 'install', 'chromium'], plan.targetDir)) {
        problems.push('Browser install failed: run `npx playwright install chromium`.');
      }
      if (!run('npx', ['prettier', '--write', '.', '--log-level', 'warn'], plan.targetDir)) {
        problems.push('Prettier failed: run `npm run format`.');
      }
    }
  }

  // Same scope as verify.sh: code under src/ and tests/ (docs only mention the marker).
  const todoCount = [...files.entries()]
    .filter(([rel]) => /^(src|tests)\//.test(rel))
    .reduce((sum, [, content]) => sum + (content.match(/TODO\(adapt\)/g) ?? []).length, 0);

  console.info(`\n${bold('Next steps')}`);
  console.info(`  1. cd ${relative(process.cwd(), plan.targetDir) || '.'}`);
  console.info('  2. Fill in .env (created from .env.example).');
  console.info('  3. npm run check            -> static quality gate (should pass right away)');
  console.info(`  4. Adapt the ${todoCount} TODO(adapt) markers to the real app: grep -rn "TODO(adapt)" src tests`);
  console.info('  5. npm run verify           -> full gate: check + tests + stability');
  if (problems.length > 0) {
    console.info(`\n${yellow('Attention:')}`);
    problems.forEach((problem) => console.info(yellow(`  - ${problem}`)));
    process.exit(1);
  }
}

// Run only when executed directly (the module can be imported to reuse render()).
// Compare real paths: the skill is often installed as a symlink (install.sh --link), and Node resolves
// import.meta.url to the real file while process.argv[1] keeps the symlinked path.
const isDirectRun = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
})();

if (isDirectRun) {
  main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
}
