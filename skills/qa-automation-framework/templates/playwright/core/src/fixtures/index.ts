import { test as base, expect } from '@playwright/test';
// @if api
import type { APIRequestContext } from '@playwright/test';
// @endif
// @if api || db
import { env } from '@config/env';
// @endif
// @if ui
import { HomePage } from '@pages/HomePage';
// @endif
// @if ui && auth
import { LoginPage } from '@pages/LoginPage';
// @endif
// @if api
import { UsersApi } from '@api/UsersApi';
import { buildUser, type NewUser } from '@data/builders/user.builder';
import type { User } from '@schemas/user.schema';
// @endif
// @if api && auth
import { fetchAuthToken } from '@api/auth';
// @endif
// @if db
import { createDbClient, type DbClient } from '@db/DbClient';
// @endif

/** Per-test fixtures: created fresh for every test, so tests never share state. */
type TestFixtures = {
  // @if ui
  homePage: HomePage;
  // @endif
  // @if ui && auth
  loginPage: LoginPage;
  // @endif
  // @if api
  usersApi: UsersApi;
  /** A user created through the API before the test and deleted after it. */
  newUser: { payload: NewUser; user: User };
  // @endif
};

// @if api || db
/** Per-worker fixtures: created once per worker process and reused by its tests. */
type WorkerFixtures = {
  // @if api
  /** Request context for API_URL. Authenticated once per worker, not once per test. */
  apiRequest: APIRequestContext;
  // @endif
  // @if db
  /** Read-only database access, to verify what the application persisted. */
  db: DbClient;
  // @endif
};
// @else
type WorkerFixtures = Record<never, never>;
// @endif

export const test = base.extend<TestFixtures, WorkerFixtures>({
  // @if ui
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  // @endif
  // @if ui && auth
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  // @endif
  // @if api
  apiRequest: [
    async ({ playwright }, use) => {
      // @if auth
      const token = await fetchAuthToken(playwright.request, env.API_URL, {
        username: env.TEST_USERNAME,
        password: env.TEST_PASSWORD,
      });
      // @endif
      const context = await playwright.request.newContext({
        baseURL: env.API_URL,
        extraHTTPHeaders: {
          Accept: 'application/json',
          // @if auth
          Authorization: `Bearer ${token}`,
          // @endif
        },
      });
      await use(context);
      await context.dispose();
    },
    { scope: 'worker' },
  ],
  usersApi: async ({ apiRequest }, use) => {
    const usersApi = new UsersApi(apiRequest);
    await use(usersApi);
    // Teardown runs even when the test fails, so test data never leaks.
    await usersApi.deleteCreated();
  },
  newUser: async ({ usersApi }, use) => {
    const payload = buildUser();
    const user = await usersApi.create(payload);
    await use({ payload, user });
  },
  // @endif
  // @if db
  db: [
    async ({}, use) => {
      if (!env.DATABASE_URL) {
        throw new Error('DATABASE_URL is not set. Tests that use the `db` fixture need it (see .env.example).');
      }
      const db = await createDbClient(env.DATABASE_URL);
      await use(db);
      await db.close();
    },
    { scope: 'worker' },
  ],
  // @endif
});

export { expect };
