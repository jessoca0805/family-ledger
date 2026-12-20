import path from 'node:path';
import { acceptDialogs, expect, gotoMonth, modal, readMonth, test } from './helpers';
import type { Page } from '@playwright/test';

const CSV = path.join(__dirname, 'fixtures', 'sample.csv');

/** 打開匯入、選檔、只匯入 account 這個帳戶 */
async function openImport(page: Page, account: string) {
  await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
  await modal(page).locator('.file-pick input').setInputFiles(CSV);
  const selects = modal(page).locator('.import-map select[aria-label$=" 匯入到"]');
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

  test('匯入後畫面自動跳到匯入的月份與帳本，看得到剛匯入的帳', async ({ page }) => {
    await gotoMonth(page, '2026 年 12 月');
    await page.locator('.book-tab', { hasText: '家庭帳本' }).click();
    await openImport(page, '小孩');
    await modal(page).getByRole('button', { name: /匯入 3 筆/ }).click();
    await expect(modal(page)).toBeHidden();
    await expect(modal(page)).toBeHidden();
    await expect.poll(() => readMonth(page)).toBe('2026 年 11 月');
    await expect(page.locator('.book-tab.on')).toContainText('小孩');
    await expect(page.locator('.tx-row', { hasText: '外套' })).toBeVisible();

  });

  test('一次匯入到兩本帳本時，畫面切到「全部」', async ({ page }) => {
    await gotoMonth(page, '2026 年 12 月');
    await page.locator('.book-tab', { hasText: '家庭帳本' }).click();
    await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
    await modal(page).locator('.file-pick input').setInputFiles(CSV);
    await modal(page).getByRole('button', { name: /匯入 6 筆/ }).click();
    await expect(modal(page)).toBeHidden();
    await expect.poll(() => readMonth(page)).toBe('2026 年 11 月');
    await expect(page.locator('.book-tab.on')).toContainText('全部');
    await expect(page.locator('.tx-row', { hasText: '全聯' })).toBeVisible();
    await expect(page.locator('.tx-row', { hasText: '外套' })).toBeVisible();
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
    await modal(page).getByRole('button', { name: '關閉' }).click();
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

  test('每個帳戶各自選付款人，並記住上次的選擇', async ({ page }) => {
    await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
    await modal(page).locator('.file-pick input').setInputFiles(CSV);
    const kid = modal(page).getByLabel('小孩 付款人');
    const shared = modal(page).getByLabel('共同包 付款人');
    // 沒選過：預設共同帳戶
    await expect(kid).toHaveValue('shared');
    await expect(modal(page).locator('.import-map__why').first()).toHaveText('預設');

    // 「全部設成」爸爸，再把小孩改成媽媽
    await modal(page).locator('.import-all').getByRole('button', { name: '爸爸' }).click();
    await expect(kid).toHaveValue('dad');
    await expect(shared).toHaveValue('dad');
    await expect(modal(page).locator('.import-all .chip.on')).toHaveText('爸爸');
    await kid.selectOption('mom');
    await expect(modal(page).locator('.import-all .chip.on')).toHaveCount(0);

    // 不匯入的帳戶，付款人選單停用
    await modal(page).getByLabel('共同包 匯入到').selectOption('');
    await expect(shared).toBeDisabled();
    await modal(page).getByLabel('共同包 匯入到').selectOption({ label: '＋ 建立「共同包」' });

    await modal(page).getByRole('button', { name: /匯入 6 筆/ }).click();
    await expect(page.locator('.toast')).toContainText('已匯入 6 筆');

    await gotoMonth(page, '2026 年 11 月');
    await page.locator('.book-tab', { hasText: '小孩' }).click();
    await expect(page.locator('.tx-row', { hasText: '外套' })).toContainText('媽媽付');
    await page.locator('.book-tab', { hasText: '共同包' }).click();
    await expect(page.locator('.tx-row', { hasText: '全聯' })).toContainText('爸爸付');

    // 再打開匯入：帶入上次選的
    await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
    await modal(page).locator('.file-pick input').setInputFiles(CSV);
    await expect(modal(page).getByLabel('小孩 付款人')).toHaveValue('mom');
    await expect(modal(page).getByLabel('共同包 付款人')).toHaveValue('dad');
    await expect(modal(page).locator('.import-map__why').first()).toHaveText('上次選的');
  });

  test('視窗高度固定，匯入按鈕在右下、沒有取消按鈕', async ({ page }) => {
    const head = '"日期","帳戶","主分類","子分類","金額","收入/支出","付款人","地點","發票號碼","發票明細","備忘文字"';
    const lines = Array.from({ length: 80 }, (_, i) => `"2026-11-${String((i % 28) + 1).padStart(2, '0')}","共同包","飲食","午餐","${100 + i}","支出","","","","","第${i}筆"`);
    await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
    const box = page.locator('.modal');
    await page.waitForTimeout(300); // 等開啟動畫結束
    const before = (await box.boundingBox())!.height;
    await modal(page).locator('.file-pick input').setInputFiles({ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from([head, ...lines].join('\n')) });
    const run = modal(page).getByRole('button', { name: /匯入 80 筆/ });
    await expect(run).toBeVisible();
    expect((await box.boundingBox())!.height).toBe(before);
    await expect(modal(page).getByRole('button', { name: '取消' })).toHaveCount(0);

    // 不用捲動就看得到匯入按鈕，而且靠右
    const b = (await box.boundingBox())!;
    const r = (await run.boundingBox())!;
    expect(r.y + r.height).toBeLessThanOrEqual(b.y + b.height);
    expect(b.x + b.width - (r.x + r.width)).toBeLessThan(40);
  });

  test.describe('不同帳戶裡一模一樣的帳', () => {
    // 共同包和小孩同一天都有一筆停車 $35
    const twin = [
      '"日期","帳戶","主分類","子分類","金額","收入/支出","付款人","地點","發票號碼","發票明細","備忘文字"',
      '"2026-11-03","共同包","交通","停車","35","支出","","","","",""',
      '"2026-11-03","小孩","交通","停車","35","支出","","","","",""',
      '"2026-11-06","小孩","醫療","掛號","150","支出","","","","","小兒科"',
    ].join('\n');
    const pickTwin = async (page: Page, only?: string) => {
      await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
      await modal(page).locator('.file-pick input').setInputFiles({ name: 'twin.csv', mimeType: 'text/csv', buffer: Buffer.from(twin) });
      if (only) for (const a of ['共同包', '小孩']) if (a !== only) await modal(page).getByLabel(`${a} 匯入到`).selectOption('');
    };

    test('刪掉小孩帳本後重新匯入，不會被共同包裡一樣的帳擋住', async ({ page }) => {
      await pickTwin(page);
      await modal(page).getByRole('button', { name: /匯入 3 筆/ }).click();
      await deleteBook(page, '小孩', '一起刪除');

      await pickTwin(page, '小孩');
      await expect(summary(page)).toContainText('2 筆待匯入');
      await expect(summary(page)).not.toContainText('已在帳本中');
      await expect(modal(page).locator('.import-dupes')).toHaveCount(0);
      // 共同包那筆還是會被認出來
      await modal(page).getByLabel('共同包 匯入到').selectOption({ label: '📒 共同包' });
      await expect(summary(page)).toContainText('1 筆已在帳本中');
    });

    test('舊資料（沒記帳戶）放在共同包帳本，也不會擋住小孩', async ({ page }) => {
      await pickTwin(page, '共同包');
      await modal(page).getByRole('button', { name: /匯入 1 筆/ }).click();
      // 模擬這次修正前匯入的舊資料
      await page.evaluate(() => {
        const key = 'family-ledger:v1:transactions';
        const list = JSON.parse(localStorage.getItem(key)!) as Record<string, unknown>[];
        localStorage.setItem(key, JSON.stringify(list.map(({ importAccount: _, ...t }) => t)));
      });
      await page.reload();

      await pickTwin(page);
      await expect(summary(page)).toContainText('2 筆待匯入');
      await expect(summary(page)).toContainText('1 筆已在帳本中');
      await expect(modal(page).locator('.import-dupes')).toContainText('共同包 1 筆');
      await expect(modal(page).locator('.import-dupes').getByRole('button')).toHaveCount(0);
    });
  });

  test('不是 CSV 格式的檔案會顯示錯誤', async ({ page }) => {
    await page.getByRole('button', { name: '📥 匯入 CSV' }).click();
    await modal(page).locator('.file-pick input').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('hello') });
    await expect(modal(page).locator('.form-error')).toBeVisible();
  });
});
