import { expect, Locator, Page, test as base } from '@playwright/test';

/** 每個測試結束時，確認頁面沒有出現程式錯誤 */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        // 雲端同步在測試裡不登入，Firebase 的連線訊息不算錯誤
        if (m.type() === 'error' && !/firebase|firestore|googleapis|net::/i.test(m.text())) errors.push(m.text());
      });
      await use(errors);
      expect(errors, '頁面上不應該有程式錯誤').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** 瀏覽器的 confirm() 一律按「確定」 */
export function acceptDialogs(page: Page): void {
  page.on('dialog', (d) => d.accept());
}

export const ym = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const modal = (page: Page) => page.locator('.modal');

/** 按右下角 ＋ 記一筆（只有一本帳本時不用選帳本） */
export async function addTx(
  page: Page,
  opts: { amount: string; category: string; note?: string; book?: string; income?: boolean },
): Promise<void> {
  await page.getByRole('button', { name: '記一筆' }).click();
  const m = modal(page);
  await expect(m).toBeVisible();
  if (opts.book) await pickBook(page, opts.book);
  if (opts.income) await m.getByRole('tab', { name: '收入' }).click();
  await m.locator('input[name=amount]').fill(opts.amount);
  await pickCategory(m, opts.category);
  if (opts.note) await m.locator('input[name=note]').fill(opts.note);
  await m.getByRole('button', { name: '儲存', exact: true }).click();
  await expect(m).toBeHidden();
}

/** 記一筆裡選帳本：打開「帳本」下拉選單再點 */
export async function pickBook(page: Page, name: string): Promise<void> {
  await modal(page).getByRole('button', { name: /^帳本：/ }).click();
  await page.getByRole('listbox', { name: '帳本' }).getByRole('option', { name, exact: true }).click();
  await expect(modal(page).getByRole('button', { name: `帳本：${name}` })).toBeVisible();
}

/** 記一筆裡選細項：右邊沒有就一個一個點左邊的大類找 */
export async function pickCategory(m: Locator, name: string): Promise<void> {
  const tile = subTile(m, name);
  const bigs = m.locator('.cat-big__btn');
  // 等視窗畫好大類再數
  await expect(bigs.first()).toBeVisible();
  const n = await bigs.count();
  for (let i = 0; i < n && !(await tile.isVisible()); i++) {
    await bigs.nth(i).click();
    // 等右邊換成這個大類的細項
    await expect(bigs.nth(i)).toHaveAttribute('aria-pressed', 'true');
  }
  await tile.click();
}

/** 記一筆右邊的細項格子 */
export const subTile = (m: Locator, name: string) => m.locator('.cat-panel__subs').getByRole('button', { name, exact: true });

/** 用 ‹ › 切到指定月份，例如「2026 年 11 月」 */
export async function gotoMonth(page: Page, label: string): Promise<void> {
  const current = page.locator('.period-label').first();
  const [ty, tm] = label.match(/\d+/g)!.map(Number);
  for (let i = 0; i < 36; i++) {
    const text = await readMonth(page);
    if (text === label) break;
    const [y, m] = text.match(/\d+/g)!.map(Number);
    await page.getByRole('button', { name: y * 12 + m > ty * 12 + tm ? '上一期' : '下一期' }).first().click();
    await expect(current).not.toHaveText(text);
  }
  await expect(current).toHaveText(label);
}

/** 讀目前顯示的月份（等畫面顯示出「YYYY 年 M 月」才讀） */
export async function readMonth(page: Page): Promise<string> {
  const current = page.locator('.period-label').first();
  await expect(current).toHaveText(/\d+ 年 \d+ 月/);
  return (await current.innerText()).trim();
}

/** 在記帳頁新增一本帳本 */
export async function addBook(page: Page, name: string): Promise<void> {
  await page.locator('.book-tab--add').click();
  await modal(page).getByPlaceholder(/例如：共同包/).fill(name);
  await modal(page).getByRole('button', { name: '建立帳本' }).click();
  await expect(modal(page)).toBeHidden();
}

/** 模擬中文輸入法「選字」時按的 Enter（Chrome：isComposing；Safari：keyCode 229） */
export async function imeEnter(page: Page, selector: string, text: string, kind: 'chrome' | 'safari' = 'chrome') {
  await page.locator(selector).fill(text);
  await page.locator(selector).evaluate((el, kind) => {
    if (kind === 'safari') el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: kind === 'chrome' });
    if (kind === 'safari') Object.defineProperty(e, 'keyCode', { get: () => 229 });
    el.dispatchEvent(e);
  }, kind);
}
