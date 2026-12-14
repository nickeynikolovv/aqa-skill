import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import { env } from './src/config/env';
// @if ui && auth
import { STORAGE_STATE } from './src/config/constants';
// @endif

/**
 * Local: readable list output + HTML report.
 * CI: blob reports (merged into one HTML report after sharding) + JUnit for the CI test tab.
 */
const reporter: ReporterDescription[] = env.CI
  ? [['list'], ['blob'], ['junit', { outputFile: 'reports/junit.xml' }]]
  : [['list'], ['html', { open: 'never' }]];
// @if allure
reporter.push(['allure-playwright', { resultsDir: 'allure-results' }]);
// @endif

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: env.CI,
  retries: env.CI ? 2 : 0,
  workers: env.CI ? '50%' : undefined,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter,

  use: {
    // @if ui
    baseURL: env.BASE_URL,
    testIdAttribute: env.TEST_ID_ATTRIBUTE,
    // @endif
    trace: env.CI ? 'on-first-retry' : 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },

  projects: [
    // @if ui && auth
    { name: 'setup', testMatch: /[\\/]setup[\\/].*\.setup\.ts$/ },
    // @endif
    // @if api
    { name: 'api', testMatch: /[\\/]api[\\/].*\.spec\.ts$/ },
    // @endif
    // @if ui
    {
      name: 'chromium',
      testMatch: /[\\/](ui|e2e)[\\/].*\.spec\.ts$/,
      // @if auth
      use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
      dependencies: ['setup'],
      // @else
      use: { ...devices['Desktop Chrome'] },
      // @endif
    },
    // Add browsers when the risk justifies the extra run time, e.g.:
    // { name: 'firefox', testMatch: /[\\/](ui|e2e)[\\/].*\.spec\.ts$/, use: { ...devices['Desktop Firefox'] } },
    // { name: 'mobile-chrome', testMatch: /[\\/](ui|e2e)[\\/].*\.spec\.ts$/, use: { ...devices['Pixel 7'] } },
    // @endif
  ],

  // Start the app under test before the run when it is local:
  // webServer: { command: 'npm run start', url: 'http://localhost:3000', reuseExistingServer: !env.CI },
});
