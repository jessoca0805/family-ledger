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
    await expect(modal(page)).toBeHidden();
    // 點那一列跳出內容視窗，視窗不會超出螢幕
    await page.locator('.issue-row__title', { hasText: '手機問題' }).click();
    await expect(modal(page).locator('.issue-detail__title')).toHaveText('手機問題');
    const box = (await modal(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await modal(page).getByRole('button', { name: '關閉' }).click();
    await expect(modal(page)).toBeHidden();

    // 問題表格比手機寬：只在卡片裡左右捲，整個頁面不會被撐寬
    await expect(page.locator('.issue-row__title')).toHaveText(['手機問題']);
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(widths[0]).toBeLessThanOrEqual(widths[1]);
  });
});
