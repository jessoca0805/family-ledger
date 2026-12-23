import { expect, imeEnter, modal, subTile, test } from './helpers';

/** 用注音／拼音選字時按的 Enter，不應該被當成送出 */
test.describe('中文輸入法 Enter', () => {
  for (const kind of ['chrome', 'safari'] as const) {
    test(`帳本名稱：選字的 Enter 不會建立帳本（${kind}）`, async ({ page }) => {
      await page.goto('/transactions');
      await expect(page.locator('.book-tab--add')).toBeVisible();
      const before = await page.locator('.book-tab').count();
      await page.locator('.book-tab--add').click();
      const input = '.modal input[placeholder^="例如：共同包"]';
      await imeEnter(page, input, '汽車', kind);
      await expect(modal(page)).toBeVisible();
      await expect(page.locator('.book-tab')).toHaveCount(before);
      await page.waitForTimeout(100);
      await page.locator(input).press('Enter');
      await expect(modal(page)).toBeHidden();
      await expect(page.locator('.book-tab')).toHaveCount(before + 1);
    });
  }

  test('問題標題與加待辦：選字的 Enter 不會送出', async ({ page }) => {
    await page.goto('/issues');
    await page.locator('.bug-btn').click();
    const title = '.modal input[placeholder="例如：日曆超出對話框"]';
    await imeEnter(page, title, '日曆壞了');
    await expect(modal(page)).toBeVisible();
    await page.locator(title).press('Enter');
    await expect(modal(page)).toBeHidden();

    await page.locator('.issue-row__title').first().click();
    const add = '.issue-detail .todo-add';
    const rows = page.locator('.issue-detail .todo-row');
    await expect(rows).toHaveCount(1);
    await imeEnter(page, add, '檢查日曆', 'safari');
    await expect(rows).toHaveCount(1);
    await page.waitForTimeout(100);
    await page.locator(add).press('Enter');
    await expect(rows).toHaveCount(2);
  });

  test('記一筆的新增分類：選字的 Enter 不會加入', async ({ page }) => {
    await page.goto('/transactions');
    await page.getByRole('button', { name: '記一筆' }).click();
    await modal(page).getByRole('button', { name: '新增細項' }).click();
    await imeEnter(page, '.sub-dialog input[aria-label="名稱"]', '寵物');
    await expect(modal(page).locator('.sub-dialog')).toBeVisible();
    await expect(subTile(modal(page), '寵物')).toHaveCount(0);
    await page.locator('.sub-dialog input[aria-label="名稱"]').press('Enter');
    await expect(modal(page).locator('.sub-dialog')).toBeHidden();
    await expect(subTile(modal(page), '寵物')).toBeVisible();
  });
});
