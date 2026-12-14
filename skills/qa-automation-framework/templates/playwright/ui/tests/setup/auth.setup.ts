// @if auth
import { test as setup, expect } from '@fixtures';
import { env } from '@config/env';
import { STORAGE_STATE } from '@config/constants';

/**
 * Logs in once and saves the browser session. The chromium project depends on this,
 * so UI tests start already logged in.
 *
 * Faster alternative when the app allows it: log in through the API, put the returned
 * cookie or token into the context (context.addCookies / localStorage), then save the state.
 */
setup('log in and save the session', async ({ page, loginPage, homePage }) => {
  await loginPage.goto();
  await loginPage.login(env.TEST_USERNAME, env.TEST_PASSWORD);

  await expect(homePage.header.userMenu).toBeVisible();
  await page.context().storageState({ path: STORAGE_STATE });
});
// @endif
