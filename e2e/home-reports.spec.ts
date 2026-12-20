import { readMonth, addTx, expect, test } from './helpers';

test.describe('首頁與報表', () => {
  test('首頁：本月支出、最近的帳、待繳托嬰費', async ({ page }) => {
    await page.goto('/home');
    await addTx(page, { amount: '2500', category: '買菜', note: '首頁測試' });
    await expect(page.locator('.stat-grid')).toContainText('2,500');
    await expect(page.locator('.tx-row', { hasText: '首頁測試' }).first()).toBeVisible();

    await page.goto('/childcare');
    await page.getByRole('button', { name: '⚡ 建立本月帳單' }).click();
    await page.goto('/home');
    await expect(page.locator('.todo-card')).toContainText('待繳');
  });

  test('首頁：切到上個月再記今天的帳，會跳回這個月', async ({ page }) => {
    await page.goto('/home');
    const label = page.locator('.period-label').first();
    const now = await readMonth(page);
    await page.getByRole('button', { name: '上一期' }).first().click();
    await expect(label).not.toHaveText(now);
    await addTx(page, { amount: '100', category: '買菜' });
    await expect(label).toHaveText(now);
  });

  test('報表：有分類統計，可切換年／月與表格', async ({ page }) => {
    await page.goto('/reports');
    await addTx(page, { amount: '4321', category: '買菜' });
    await expect(page.getByText('支出分類').first()).toBeVisible();
    await expect(page.locator('main')).toContainText('4,321');

    const range = page.getByRole('group', { name: '報表範圍' });
    await range.getByRole('button', { name: '年' }).click();
    await expect(page.locator('.period-label').first()).not.toContainText('月');
    await range.getByRole('button', { name: '月' }).click();
    await expect(page.locator('.period-label').first()).toContainText('月');

    await page.getByRole('button', { name: '📋 看表格' }).click();
    await expect(page.locator('.data-table')).toBeVisible();
    await page.getByRole('button', { name: '📊 看圖表' }).click();
    await expect(page.locator('.colchart')).toBeVisible();
  });
});
