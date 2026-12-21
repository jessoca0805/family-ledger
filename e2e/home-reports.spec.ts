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
    await range.getByRole('button', { name: '年', exact: true }).click();
    await expect(page.locator('.period-label').first()).not.toContainText('月');
    await range.getByRole('button', { name: '月' }).click();
    await expect(page.locator('.period-label').first()).toContainText('月');

    await page.getByRole('button', { name: '📋 看表格' }).click();
    await expect(page.locator('.data-table')).toBeVisible();
    await page.getByRole('button', { name: '📊 看圖表' }).click();
    await expect(page.locator('.colchart')).toBeVisible();
  });

  test('報表：跨年比較每一年，可切同期、選年份', async ({ page }) => {
    const y = new Date().getFullYear();
    await page.goto('/reports');
    // 直接放三年的帳（記帳視窗只能記今天）
    await page.evaluate((y) => {
      const t = (id: string, date: string, amount: number, categoryId: string) => ({
        id, date, type: 'expense', amount, categoryId, payer: 'dad', beneficiary: 'family', note: '', createdAt: `${date}T00:00:00.000Z`,
      });
      localStorage.setItem('family-ledger:v1:transactions', JSON.stringify([
        t('a', `${y - 2}-01-01`, 1000, 'groceries'),
        t('b', `${y - 1}-01-01`, 2000, 'groceries'),
        t('c', `${y - 1}-01-01`, 500, 'rent'),
        t('d', `${y}-01-01`, 3000, 'groceries'),
      ]));
    }, y);
    await page.reload();

    await page.getByRole('group', { name: '報表範圍' }).getByRole('button', { name: '跨年' }).click();
    await expect(page.locator('.period-label')).toHaveCount(0);
    await expect(page.getByRole('group', { name: '比較幾年' })).toBeVisible();
    await expect(page.locator('.report-period__range')).toContainText(`${y - 2}–${y}，共 3 年`);
    await expect(page.locator('.stat-grid')).toContainText(`${y} 年支出`);
    await expect(page.locator('.stat-grid')).toContainText('3,000');

    const overview = page.locator('.card', { hasText: '逐年總覽' });
    await expect(overview.locator('tbody tr')).toHaveCount(3);
    await page.getByRole('group', { name: '比較幾年' }).getByRole('button', { name: '近 3 年' }).click();
    await expect(overview.locator('tbody tr')).toHaveCount(3);

    const compare = page.locator('.card', { has: page.getByRole('heading', { name: /^分類比較/ }) });
    await expect(compare.locator('h3')).toHaveText(`分類比較：${y - 1} → ${y}`);
    await expect(compare).toContainText('買菜');
    await expect(compare).toContainText('房租');
    await expect(page.locator('.ovchart__readout')).toContainText(`${y} 年`);

    // 點表格裡的年份：改成跟它的前一年比
    await overview.getByRole('button', { name: String(y - 1) }).click();
    await expect(compare.locator('h3')).toHaveText(`分類比較：${y - 2} → ${y - 1}`);

    await page.getByRole('group', { name: '比較方式' }).getByRole('button', { name: '同期' }).click();
    await expect(page.locator('.report-period__range')).toContainText('每年都只算');
    await expect(page.locator('.stat-grid')).toContainText('平均每年同期支出');

    await page.getByRole('group', { name: '看哪個數字' }).getByRole('button', { name: '結餘' }).click();
    await expect(page.locator('.card', { hasText: '每年同期結餘' })).toBeVisible();

    await page.getByRole('group', { name: '報表範圍' }).getByRole('button', { name: '月' }).click();
    await expect(page.locator('.period-label').first()).toContainText('月');
  });
});
