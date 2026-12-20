import { addTx, expect, modal, test } from './helpers';

/** 只在「手機」專案跑 */
test.describe('手機版', () => {
  test('導覽列在下方，🐞 只顯示圖示', async ({ page }) => {
    await page.goto('/home');
    const nav = (await page.locator('.nav').boundingBox())!;
    expect(nav.y + nav.height).toBeGreaterThan(page.viewportSize()!.height - 10);
    await expect(page.locator('.bug-btn__label')).toBeHidden();
  });

  test('記一筆的視窗不超出畫面', async ({ page }) => {
    await page.goto('/transactions');
    await page.getByRole('button', { name: '記一筆' }).click();
    const box = (await modal(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  });

  test('記帳與回報頁流程在手機上可用', async ({ page }) => {
    await page.goto('/transactions');
    await addTx(page, { amount: '60', category: '點心飲料', note: '手機記帳' });
    await expect(page.locator('.tx-row', { hasText: '手機記帳' })).toBeVisible();

    await page.goto('/issues');
    await page.locator('.bug-btn').click();
    await modal(page).getByPlaceholder('例如：日曆超出對話框').fill('手機問題');
    await modal(page).getByRole('button', { name: '記下來' }).click();
    await expect(page.locator('.issue-list')).toBeHidden();
    await expect(page.locator('.issue-detail h2')).toHaveText('手機問題');
    await page.getByRole('button', { name: '‹ 回到清單' }).click();
    await expect(page.locator('.issue-list')).toBeVisible();
    await expect(page.locator('.issue-detail')).toBeHidden();
  });
});
