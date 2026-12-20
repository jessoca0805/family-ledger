import path from 'node:path';
import { acceptDialogs, expect, gotoMonth, modal, test } from './helpers';
import type { Page } from '@playwright/test';

const CSV = path.join(__dirname, 'fixtures', 'sample.csv');

/** 打開匯入、選檔、只匯入 account 這個帳戶 */
async function openImport(page: Page, account: string) {
  await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
  await modal(page).locator('.file-pick input').setInputFiles(CSV);
  const selects = modal(page).locator('.import-map select');
  await expect(selects.first()).toBeVisible();
  for (const s of await selects.all()) {
    const label = (await s.getAttribute('aria-label'))!.replace(' 匯入到', '');
    if (label !== account) await s.selectOption('');
  }
}
const summary = (page: Page) => modal(page).locator('.import-summary');

async function deleteBook(page: Page, name: string, how: '搬到其他帳本' | '一起刪除') {
  await page.locator('.book-tab', { hasText: name }).click();
  await page.locator('.book-tab.on .book-tab__edit').click();
  await modal(page).getByRole('button', { name: /刪除帳本/ }).click();
  await modal(page).locator('.delete-book__opt', { hasText: how }).click();
  await modal(page).locator('.btn--danger', { hasText: '刪除帳本' }).click();
  await expect(modal(page)).toBeHidden();
}

test.describe('匯入 CSV', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/transactions');
  });

  test('只匯入選的帳戶，同名帳本自動建立', async ({ page }) => {
    await openImport(page, '小孩');
    await expect(summary(page)).toContainText('3 筆待匯入');
    await modal(page).getByRole('button', { name: /匯入 3 筆/ }).click();
    await expect(page.locator('.toast')).toContainText('已匯入 3 筆');
    await expect(page.locator('.book-tab', { hasText: '小孩' })).toBeVisible();
  });

  test('同一份再匯入一次，會全部略過', async ({ page }) => {
    await openImport(page, '共同包');
    await modal(page).getByRole('button', { name: /匯入 3 筆/ }).click();
    await openImport(page, '共同包');
    await expect(summary(page)).toContainText('0 筆待匯入');
    await expect(summary(page)).toContainText('3 筆已在帳本中');
  });

  test('刪帳本時把帳搬走，再匯入會說帳在哪，並能搬回來', async ({ page }) => {
    await openImport(page, '小孩');
    await modal(page).getByRole('button', { name: /匯入 3 筆/ }).click();
    await deleteBook(page, '小孩', '搬到其他帳本');

    await openImport(page, '小孩');
    const dupes = modal(page).locator('.import-dupes');
    await expect(dupes).toContainText('家庭帳本 3 筆');
    await dupes.getByRole('button', { name: '把這 3 筆搬到「小孩」' }).click();
    await expect(page.locator('.toast')).toContainText('已把 3 筆搬到「小孩」');
    await expect(dupes).toContainText('小孩 3 筆');
    await expect(dupes.getByRole('button')).toHaveCount(0);
    await modal(page).getByRole('button', { name: '取消' }).click();
    await page.locator('.book-tab', { hasText: '小孩' }).click();
    await gotoMonth(page, '2026 年 11 月');
    await expect(page.locator('.tx-row', { hasText: '外套' })).toBeVisible();
  });

  test('刪帳本時連帳一起刪，就能重新匯入', async ({ page }) => {
    await openImport(page, '小孩');
    await modal(page).getByRole('button', { name: /匯入 3 筆/ }).click();
    await deleteBook(page, '小孩', '一起刪除');
    await openImport(page, '小孩');
    await expect(summary(page)).toContainText('3 筆待匯入');
  });

  test('不是 CSV 格式的檔案會顯示錯誤', async ({ page }) => {
    await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
    await modal(page).locator('.file-pick input').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('hello') });
    await expect(modal(page).locator('.form-error')).toBeVisible();
  });
});
