import { acceptDialogs, addBook, addTx, expect, modal, test } from './helpers';

test.describe('多本帳本', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/transactions');
  });

  test('新增帳本後出現頁籤，記帳時要選帳本', async ({ page }) => {
    await addBook(page, '汽車');
    await expect(page.locator('.book-tab', { hasText: '汽車' })).toBeVisible();
    await page.getByRole('button', { name: '記一筆' }).click();
    await expect(modal(page).getByRole('radiogroup', { name: '帳本' })).toBeVisible();
    await modal(page).getByRole('button', { name: '取消' }).click();
    await addTx(page, { amount: '1500', category: '交通', note: '加油', book: '汽車' });
    await page.locator('.book-tab', { hasText: '汽車' }).click();
    await expect(page.locator('.tx-row', { hasText: '加油' })).toBeVisible();
    await page.locator('.book-tab', { hasText: '家庭帳本' }).click();
    await expect(page.locator('.tx-row', { hasText: '加油' })).toHaveCount(0);
  });

  test('同名帳本不能重複建立', async ({ page }) => {
    await addBook(page, '旅遊');
    await page.locator('.book-tab--add').click();
    await modal(page).getByPlaceholder(/例如：共同包/).fill('旅遊');
    await modal(page).getByRole('button', { name: '建立帳本' }).click();
    await expect(modal(page).locator('.form-error')).toHaveText('已經有同名的帳本囉');
  });

  test('可以改名', async ({ page }) => {
    await addBook(page, '舊名字');
    await page.locator('.book-tab', { hasText: '舊名字' }).click();
    await page.locator('.book-tab.on .book-tab__edit').click();
    await modal(page).getByPlaceholder(/例如：共同包/).fill('新名字');
    await modal(page).getByRole('button', { name: '儲存' }).click();
    await expect(page.locator('.book-tab', { hasText: '新名字' })).toBeVisible();
  });

  test('只剩一本帳本時不能刪除', async ({ page }) => {
    await page.locator('.book-tab', { hasText: '家庭帳本' }).click();
    await page.locator('.book-tab.on .book-tab__edit').click();
    await expect(modal(page).getByRole('button', { name: /刪除帳本/ })).toBeDisabled();
  });

  test('刪除有帳的帳本：一定要選處理方式；選「搬走」帳會到另一本', async ({ page }) => {
    await addBook(page, '暫時');
    await addTx(page, { amount: '200', category: '買菜', note: '要搬走的帳', book: '暫時' });
    await page.locator('.book-tab', { hasText: '暫時' }).click();
    await page.locator('.book-tab.on .book-tab__edit').click();
    await modal(page).getByRole('button', { name: /刪除帳本/ }).click();
    const del = modal(page).locator('.btn--danger', { hasText: '刪除帳本' });
    await expect(del).toBeDisabled();
    await modal(page).locator('.delete-book__opt', { hasText: '搬到其他帳本' }).click();
    await del.click();
    await expect(page.locator('.toast')).toContainText('1 筆帳搬到「家庭帳本」');
    await expect(page.locator('.book-tab', { hasText: '暫時' })).toHaveCount(0);
    await page.locator('.book-tab', { hasText: '家庭帳本' }).click();
    await expect(page.locator('.tx-row', { hasText: '要搬走的帳' })).toBeVisible();
  });

  test('刪除有帳的帳本：選「一起刪除」帳就不見', async ({ page }) => {
    await addBook(page, '暫時');
    await addTx(page, { amount: '200', category: '買菜', note: '要刪掉的帳', book: '暫時' });
    await page.locator('.book-tab', { hasText: '暫時' }).click();
    await page.locator('.book-tab.on .book-tab__edit').click();
    await modal(page).getByRole('button', { name: /刪除帳本/ }).click();
    await modal(page).locator('.delete-book__opt', { hasText: '一起刪除' }).click();
    await modal(page).locator('.btn--danger', { hasText: '刪除帳本' }).click();
    await page.locator('.book-tab', { hasText: '全部' }).click();
    await expect(page.locator('.tx-row', { hasText: '要刪掉的帳' })).toHaveCount(0);
  });

  test('切換頁籤時，帳本區塊高度固定不跳動（電腦版）', async ({ page }, info) => {
    test.skip(info.project.name === '手機', '手機版不固定高度');
    await addBook(page, '汽車');
    await addTx(page, { amount: '100', category: '買菜', note: 'A', book: '家庭帳本' });
    const heights: number[] = [];
    for (const name of ['全部', '家庭帳本', '汽車']) {
      await page.locator('.book-tab', { hasText: name }).click();
      heights.push((await page.locator('.book-sheet').boundingBox())!.height);
    }
    expect(new Set(heights).size, `高度：${heights.join(', ')}`).toBe(1);
  });

  test('「全部」的各帳本對照表：收入、支出、結餘與合計，點帳本名稱會切過去', async ({ page }) => {
    await addBook(page, '汽車');
    await addTx(page, { amount: '50000', category: '薪資', income: true, book: '家庭帳本' });
    await addTx(page, { amount: '12000', category: '買菜', book: '家庭帳本' });
    await addTx(page, { amount: '1500', category: '交通', book: '汽車' });
    await page.locator('.book-tab', { hasText: '全部' }).click();
    const table = page.locator('.book-table:visible');
    const row = (name: string) => table.locator('tbody tr', { hasText: name }).locator('td');
    await expect(row('家庭帳本')).toHaveText(['50,000', '12,000', '+38,000']);
    await expect(row('汽車')).toHaveText(['—', '1,500', '−1,500']);
    if (await table.locator('tfoot').count()) {
      await expect(table.locator('tfoot td')).toHaveText(['50,000', '13,500', '+36,500']);
    }
    await table.getByRole('button', { name: '看「汽車」' }).click();
    await expect(page.locator('.book-tab.on')).toContainText('汽車');
  });

  test('設定頁也能刪除帳本', async ({ page }) => {
    await addBook(page, '設定頁刪');
    await page.goto('/settings');
    await page.getByRole('button', { name: '刪除「設定頁刪」' }).click();
    await modal(page).locator('.btn--danger', { hasText: '刪除帳本' }).click();
    await expect(page.getByText('設定頁刪')).toHaveCount(0);
  });
});
