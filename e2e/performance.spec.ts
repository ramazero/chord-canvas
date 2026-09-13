import { expect, test } from '@playwright/test';

test('keeps camera and microphone off before explicit consent', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => { throw new Error('Unexpected pre-consent media request'); } },
    });
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /start camera \+ mic/i })).toBeVisible();
  await expect(page.getByText(/nothing is recorded/i)).toBeVisible();
});

test('renders all gesture and vocal controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Gesture chord map').getByRole('listitem')).toHaveCount(8);
  await expect(page.getByLabel(/musical key/i)).toHaveValue('C');
  await expect(page.getByRole('switch', { name: /monitor corrected voice/i })).toBeDisabled();
  await expect(page.getByText(/sing to see your pitch/i)).toBeVisible();
});

test('starts a session with Chromium fake media devices', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /start camera \+ mic/i }).click();
  await expect(page.getByRole('button', { name: /stop session/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('switch', { name: /monitor corrected voice/i })).toBeEnabled();
});

test('stacks without horizontal overflow at tablet width', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByText('Shape chords.')).toBeVisible();
});
