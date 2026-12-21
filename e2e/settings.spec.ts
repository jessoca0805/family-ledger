import { acceptDialogs, addTx, expect, modal, test } from './helpers';

test.describe('設定', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/settings');
  });

  test('改家計簿名稱與成員名字，左上角跟著變', async ({ page }) => {
    await page.locator('input[name=ledgerName]').fill('測試家計簿');
    await page.getByLabel('爸爸的稱呼').fill('阿爸');
    await page.getByRole('button', { name: '儲存設定' }).click();
    await expect(page.locator('.brand__text b')).toHaveText('測試家計簿');
    await expect(page.locator('.brand__text small')).toContainText('阿爸');
  });

  test('匯出備份會下載 JSON', async ({ page }) => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '⬇️ 匯出備份' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^家計簿備份-.*\.json$/);
  });

  test('載入範例資料後記帳本有資料；清除全部後清空，但測試回報保留', async ({ page }) => {
    // 先記一個問題，確認不會被範例／清除洗掉
    await page.locator('.bug-btn').click();
    await modal(page).getByPlaceholder('例如：日曆超出對話框').fill('保留我');
    await modal(page).getByRole('button', { name: '記下來' }).click();

    await page.getByRole('button', { name: '🧸 載入範例資料' }).click();
    await page.goto('/transactions');
    await expect(page.locator('.tx-row').first()).toBeVisible();

    await page.goto('/settings');
    await page.getByRole('button', { name: '🗑️ 清除全部' }).click();
    await page.goto('/transactions');
    await expect(page.getByText('這個月還沒有紀錄')).toBeVisible();

    await page.goto('/issues');
    await page.getByRole('group', { name: '狀態篩選' }).getByRole('button', { name: /^全部/ }).click();
    await expect(page.locator('.issue-item', { hasText: '保留我' })).toBeVisible();
  });

  test('重新整理後資料還在', async ({ page }) => {
    await page.goto('/transactions');
    await addTx(page, { amount: '777', category: '買菜', note: '重新整理測試' });
    await page.reload();
    await expect(page.locator('.tx-row', { hasText: '重新整理測試' })).toBeVisible();
  });
});
