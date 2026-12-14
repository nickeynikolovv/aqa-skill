import { test, expect } from '@fixtures';
import { formatViolations, scanAccessibility } from '@utils/a11y';

test.describe('Home page', () => {
  test.beforeEach(async ({ homePage }) => {
    await homePage.goto();
  });

  test('shows the main heading and navigation', { tag: '@smoke' }, async ({ homePage }) => {
    await expect(homePage.mainHeading).toBeVisible();
    await expect(homePage.header.navigation).toBeVisible();
  });

  test('has no WCAG A/AA accessibility violations', { tag: '@a11y' }, async ({ page }) => {
    const violations = await scanAccessibility(page);

    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
