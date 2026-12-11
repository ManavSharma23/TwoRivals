import { test, expect } from '@playwright/test';

test('Two tabs pair via Friend Room and enter Draft', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const pageA = await ctxA.newPage();
  const pageB = await ctxB.newPage();

  await pageA.goto('http://localhost:5173');
  await pageB.goto('http://localhost:5173');

  await pageA.getByRole('button', { name: 'Create Friend Room' }).click();
  const codeEl = pageA.locator('span.tracking-widest');
  await expect(codeEl).toBeVisible();
  const roomCode = (await codeEl.textContent())!.trim();

  await pageB.getByPlaceholder('ENTER CODE').fill(roomCode);
  await pageB.getByRole('button', { name: 'Join' }).click();

  await expect(pageA.getByText(/Map Veto/)).toBeVisible({ timeout: 10000 });
  await expect(pageB.getByText(/Map Veto/)).toBeVisible({ timeout: 10000 });

  await ctxA.close();
  await ctxB.close();
});
