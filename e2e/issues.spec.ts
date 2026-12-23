import { acceptDialogs, expect, modal, test } from './helpers';
import type { Page } from '@playwright/test';

async function report(page: Page, title: string, kind?: string) {
  await page.locator('.bug-btn').click();
  await modal(page).getByPlaceholder('例如：日曆超出對話框').fill(title);
  if (kind) await modal(page).locator('.issue-kind', { hasText: kind }).click();
  await modal(page).getByRole('button', { name: '記下來' }).click();
  await expect(modal(page)).toBeHidden();
}

const titles = (page: Page) => page.locator('.issue-row__title');
const rows = (page: Page) => page.locator('.issue-table tbody tr');
const head = (page: Page, name: string) => page.locator('.issue-table thead').getByRole('button', { name, exact: true });
/** 問題內容視窗 */
const detail = (page: Page) => page.locator('.modal', { has: page.locator('.issue-detail') });
/** 最上面那個視窗（疊在內容視窗上的詢問、編輯） */
const top = (page: Page) => page.locator('.modal').last();

test.describe('測試回報', () => {
  test.beforeEach(({ page }) => acceptDialogs(page));

  test('從托育頁按 🐞：自動選好頁面，記完留在原頁，可去看看', async ({ page }) => {
    await page.goto('/childcare');
    await expect(page.getByRole('heading', { name: '托育費用與補助' })).toBeVisible();
    await page.locator('.bug-btn').click();
    await expect(modal(page).locator('.chip.on')).toContainText('托育');
    // 沒寫標題時按鈕是灰的（aria-disabled），但按下去要看到提示
    await modal(page).getByRole('button', { name: '記下來' }).click({ force: true });
    await expect(modal(page).locator('.form-error')).toContainText('先寫一句話');
    await modal(page).getByPlaceholder('例如：日曆超出對話框').fill('日曆超出對話框');
    await modal(page).locator('.issue-kind', { hasText: '壞掉了' }).click();
    await modal(page).getByRole('button', { name: '記下來' }).click();

    await expect(page).toHaveURL(/childcare/);
    await expect(page.locator('.toast')).toContainText('記好了，也加了 1 個待辦');
    await expect(page.locator('.nav__badge')).toHaveText('1');
    await page.locator('.toast__action', { hasText: '去看看' }).click();
    await expect(page).toHaveURL(/issues/);
    await expect(detail(page).locator('.issue-detail__title')).toHaveText('日曆超出對話框');
  });

  test('可以加截圖', async ({ page }) => {
    await page.goto('/issues');
    await page.locator('.bug-btn').click();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await modal(page).locator('input[type=file]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: png });
    await expect(modal(page).locator('.issue-shot img')).toHaveCount(1);
  });

  test('復原：剛記的問題可以取消', async ({ page }) => {
    await page.goto('/home');
    await report(page, '要復原的問題');
    await page.locator('.toast__action', { hasText: '復原' }).click();
    await expect(page.locator('.nav__badge')).toHaveCount(0);
  });

  test('拆待辦、改狀態、全部勾完會問要不要標成修好了，經過會記下來', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '流程測試');
    // 在回報頁記的不會自己跳出視窗；點那一列（不一定要點標題）才打開
    await expect(page.locator('.modal')).toHaveCount(0);
    await rows(page).first().locator('td').nth(3).click();
    const d = detail(page);
    await expect(d.locator('.issue-detail__titles')).toContainText('頁面：沒指定');
    await d.locator('.todo-add').fill('第二件事');
    await d.locator('.todo-add').press('Enter');
    await expect(d.locator('.todo-row')).toHaveCount(2);
    await expect(d.locator('.todo-row__when').first()).toHaveText('還沒做');

    await d.getByRole('radio', { name: '處理中' }).click();
    await expect(d.getByRole('radio', { name: '處理中' })).toHaveAttribute('aria-checked', 'true');
    await expect(rows(page).first().locator('.issue-pill')).toHaveText('處理中');
    await expect(d.locator('.issue-timeline')).toContainText('開始處理');

    for (const box of await d.locator('.todo-row input[type=checkbox]').all()) await box.check();
    await expect(d.locator('.todo-row__when').first()).toContainText('完成');
    await expect(top(page)).toContainText('2 個待辦都完成了');
    await top(page).getByRole('button', { name: '標成修好了' }).click();
    await expect(page.locator('.modal')).toHaveCount(1);
    await expect(rows(page).first().locator('.issue-pill')).toHaveText('修好了');
    await expect(rows(page).first().locator('td').nth(6)).not.toHaveText('—');
    await expect(rows(page).first()).toContainText('全部完成');
    await expect(d.locator('.issue-timeline')).toContainText('完成，標成修好了（回報當天）');

    // 改回還沒處理就沒有完成日
    await d.getByRole('radio', { name: '還沒處理' }).click();
    await expect(rows(page).first().locator('td').nth(6)).toHaveText('—');

    // 右上 ✕ 或 Esc 關掉視窗
    await d.getByRole('button', { name: '關閉' }).click();
    await expect(page.locator('.modal')).toHaveCount(0);
    await titles(page).first().click();
    await expect(detail(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toHaveCount(0);
  });

  test('內容視窗上再開編輯：存好或按 Esc 只關編輯，內容視窗還在', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '疊視窗');
    await titles(page).first().click();
    await detail(page).getByRole('button', { name: '✏️ 編輯' }).click();
    await expect(page.locator('.modal')).toHaveCount(2);
    await top(page).getByRole('button', { name: '儲存' }).click();
    await expect(page.locator('.modal')).toHaveCount(1);
    await expect(detail(page)).toBeVisible();
    await detail(page).getByRole('button', { name: '✏️ 編輯' }).click();
    await expect(page.locator('.modal')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(page.locator('.modal')).toHaveCount(1);
    await expect(detail(page)).toBeVisible();
  });

  test('修好了但還有待辦沒做完，會提醒', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '還沒做完');
    await titles(page).first().click();
    const d = detail(page);
    await d.getByRole('radio', { name: '修好了' }).click();
    await expect(d.locator('.issue-warn')).toHaveText('標成修好了，但還有 1 件待辦沒做完。');
  });

  test('列表的垃圾桶：跳出視窗確認，先不要就不刪，刪除後清單和數字跟著更新', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '留著的問題');
    await report(page, '要刪的問題');
    await expect(rows(page)).toHaveCount(2);

    await page.getByRole('button', { name: '刪除問題：要刪的問題' }).click();
    // 按垃圾桶只跳刪除確認，不會打開內容視窗
    await expect(page.locator('.modal')).toHaveCount(1);
    await expect(modal(page)).toContainText('刪除這個問題？');
    await expect(modal(page)).toContainText('「要刪的問題」和它的 1 件待辦會一起刪掉，刪了就找不回來。');
    await modal(page).getByRole('button', { name: '先不要' }).click();
    await expect(modal(page)).toBeHidden();
    await expect(rows(page)).toHaveCount(2);

    await page.getByRole('button', { name: '刪除問題：要刪的問題' }).click();
    await modal(page).getByRole('button', { name: '刪除', exact: true }).click();
    await expect(modal(page)).toBeHidden();
    await expect(titles(page)).toHaveText(['留著的問題']);
    await expect(page.locator('.issue-list__range')).toContainText('共 1 筆');
    await expect(page.getByRole('tab', { name: /待辦/ })).toContainText('1');
    await expect(page.locator('.nav__badge')).toHaveText('1');
  });

  test('待辦頁：自己加待辦、勾完移到做好了', async ({ page }) => {
    await page.goto('/issues');
    await page.getByRole('tab', { name: /待辦/ }).click();
    const card = page.locator('.issue-todo-card');
    await card.locator('.todo-add').fill('自己的待辦');
    await card.locator('.todo-add').press('Enter');
    await card.locator('.todo-row', { hasText: '自己的待辦' }).locator('input').check();
    await expect(card.locator('.issue-todo-card__done')).toContainText('做好了');
  });

  test('刪除問題時可以連待辦一起刪', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '要刪的問題');
    await titles(page).first().click();
    await detail(page).getByRole('button', { name: '✏️ 編輯' }).click();
    await top(page).getByRole('button', { name: '🗑️ 刪除這個問題' }).click();
    await top(page).getByRole('button', { name: '連待辦一起刪' }).click();
    await expect(rows(page)).toHaveCount(0);
    // 問題刪掉了，內容視窗也跟著關
    await expect(page.locator('.modal')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: /待辦/ })).toContainText('0');
  });

  test('選類型時有說明，標題的例子跟著換；沒有取消按鈕', async ({ page }) => {
    await page.goto('/issues');
    await page.locator('.bug-btn').click();
    await expect(modal(page).locator('.issue-kind')).toHaveCount(5);
    await modal(page).locator('.issue-kind', { hasText: '看不懂' }).click();
    await expect(modal(page).locator('.issue-kind', { hasText: '看不懂' })).toContainText('要怎麼用');
    await expect(modal(page).getByPlaceholder('例如：不知道「補助折抵」要填什麼')).toBeVisible();
    await expect(modal(page).getByRole('button', { name: '取消', exact: true })).toHaveCount(0);
  });

  test('搜尋會標亮、類型可以篩、點欄位標題排序（正排／倒排）', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '鍵盤擋住金額', '壞掉了');
    await report(page, '想要預算提醒', '想要有');
    await report(page, '補助欄位看不懂', '看不懂');

    // 一進來照回報日舊到新；欄位：類型、問題分開
    await expect(titles(page)).toHaveText(['鍵盤擋住金額', '想要預算提醒', '補助欄位看不懂']);
    await expect(page.locator('.issue-list__range')).toHaveText('這一頁 3 筆（第 1–3 筆，共 3 筆）');
    await expect(page.locator('.issue-table thead th')).toHaveText(['No.', '類型', '問題', '頁面', '狀態', '回報日↑', '完成日', '待辦', '刪除']);
    await expect(rows(page).first().locator('td').nth(1)).toHaveText('壞掉了');
    await expect(head(page, '回報日')).toHaveAttribute('aria-pressed', 'true');

    // 再點一次回報日變倒排
    await head(page, '回報日').click();
    await expect(page.locator('.issue-table thead th').nth(5)).toHaveText('回報日↓');
    await expect(titles(page)).toHaveText(['補助欄位看不懂', '想要預算提醒', '鍵盤擋住金額']);
    // 換一欄從正排開始
    await head(page, '類型').click();
    await expect(page.locator('.issue-table thead th').nth(1)).toHaveText('類型↑');
    await expect(page.locator('.issue-table thead th').nth(5)).toHaveText('回報日');
    await expect(titles(page)).toHaveText(['鍵盤擋住金額', '想要預算提醒', '補助欄位看不懂']);
    await head(page, '類型').click();
    await expect(titles(page)).toHaveText(['補助欄位看不懂', '想要預算提醒', '鍵盤擋住金額']);

    // 類型篩選
    await page.getByRole('group', { name: '類型篩選' }).getByRole('button', { name: /想要有/ }).click();
    await expect(titles(page)).toHaveText(['想要預算提醒']);

    // 搜尋：找不到時可以一鍵清除
    await page.getByPlaceholder(/搜尋標題或內容/).fill('鍵盤');
    await expect(page.locator('.issue-list')).toContainText('找不到符合的問題');
    await page.getByRole('button', { name: '清除所有篩選' }).click();
    await expect(titles(page)).toHaveCount(3);
    await page.getByPlaceholder(/搜尋標題或內容/).fill('鍵盤');
    await expect(titles(page)).toHaveText(['鍵盤擋住金額']);
    await expect(page.locator('.issue-row__title .issue-hit')).toHaveText('鍵盤');
  });

  test('一頁 10 筆，No. 接著上一頁編號，換排序回到第 1 頁', async ({ page }) => {
    await page.goto('/issues');
    for (let n = 1; n <= 11; n++) await report(page, `問題 ${n}`);
    // 剛記的第 11 筆在第 2 頁，會自動翻過去讓你看到
    const pager = page.getByRole('navigation', { name: '分頁' });
    await expect(pager.getByRole('button', { name: '第 2 頁' })).toHaveAttribute('aria-current', 'page');
    await expect(titles(page)).toHaveText(['問題 11']);
    await expect(rows(page).first().locator('td').first()).toHaveText('11');
    await expect(page.locator('.issue-list__range')).toHaveText('這一頁 1 筆（第 11–11 筆，共 11 筆）');
    await pager.getByRole('button', { name: '第 1 頁' }).click();
    await expect(titles(page)).toHaveCount(10);
    await expect(page.locator('.issue-list__range')).toHaveText('這一頁 10 筆（第 1–10 筆，共 11 筆）');
    await expect(rows(page).first().locator('td').first()).toHaveText('1');
    await pager.getByRole('button', { name: '第 2 頁' }).click();
    // 換成倒排回到第 1 頁，最新的在最上面
    await head(page, '回報日').click();
    await expect(page.locator('.issue-list__range')).toContainText('第 1–10 筆');
    await expect(titles(page).first()).toHaveText('問題 11');
  });

  test('寫到一半關掉會先問', async ({ page }) => {
    await page.goto('/issues');
    await page.locator('.bug-btn').click();
    await modal(page).getByPlaceholder('例如：日曆超出對話框').fill('寫到一半');
    await page.keyboard.press('Escape');
    await expect(modal(page)).toContainText('確定要丟掉嗎');
    await modal(page).getByRole('button', { name: '繼續寫' }).click();
    await expect(modal(page).getByPlaceholder('例如：日曆超出對話框')).toHaveValue('寫到一半');
  });
});
