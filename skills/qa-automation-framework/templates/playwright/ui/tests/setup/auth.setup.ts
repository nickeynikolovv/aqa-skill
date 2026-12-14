// @if auth
import { test as setup, expect } from '@fixtures';
import { env } from '@config/env';
import { STORAGE_STATE } from '@config/constants';

/** Warn when the saved session lasts less than this (long suites and stability runs can outlive it). */
const SHORT_SESSION_MINUTES = 30;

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
  const state = await page.context().storageState({ path: STORAGE_STATE });

  // The saved state keeps each cookie's absolute expiry. If the session ends before the run does, late tests
  // land on the login page and look flaky. Surface that in the report (see playwright-ui.md, Authentication).
  setup.info().annotations.push(...shortSessionWarnings(state.cookies));
});

/** One warning when the earliest-expiring cookie ends within SHORT_SESSION_MINUTES (session cookies are ignored). */
function shortSessionWarnings(cookies: { expires: number }[]): { type: string; description: string }[] {
  const expiries = cookies.filter((cookie) => cookie.expires > 0).map((cookie) => cookie.expires * 1000);
  const minutesLeft = Math.floor((Math.min(...expiries) - Date.now()) / 60_000);
  return minutesLeft < SHORT_SESSION_MINUTES
    ? [{ type: 'warning', description: `A session cookie expires in ${minutesLeft} min; longer runs will start failing.` }]
    : [];
}
// @endif
