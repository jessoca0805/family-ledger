import { acceptDialogs, expect, modal, test } from './helpers';
import type { Page } from '@playwright/test';

async function report(page: Page, title: string, kind?: string) {
  await page.locator('.bug-btn').click();
  await modal(page).getByPlaceholder('例如：日曆超出對話框').fill(title);
  if (kind) await modal(page).locator('.issue-kind', { hasText: kind }).click();
  await modal(page).getByRole('button', { name: '記下來' }).click();
  await expect(modal(page)).toBeHidden();
}

const statusOn = (page: Page) => page.locator('.issue-filters [aria-label="狀態篩選"] .on');
const titles = (page: Page) => page.locator('.issue-item__text');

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
    await expect(page.locator('.issue-detail h2')).toHaveText('日曆超出對話框');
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

  test('拆待辦、改狀態、全部勾完會問要不要標成修好了、又出現了', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '流程測試');
    const detail = page.locator('.issue-detail');
    await detail.locator('.todo-add').fill('第二件事');
    await detail.locator('.todo-add').press('Enter');
    await expect(detail.locator('.todo-row')).toHaveCount(2);

    await detail.getByRole('radio', { name: '處理中' }).click();
    await expect(statusOn(page)).toContainText('處理中');

    for (const box of await detail.locator('.todo-row input[type=checkbox]').all()) await box.check();
    await expect(modal(page)).toContainText('2 個待辦都完成了');
    await modal(page).getByRole('button', { name: '標成修好了' }).click();
    await expect(statusOn(page)).toContainText('修好了');

    await detail.getByRole('button', { name: '又出現了' }).click();
    await expect(statusOn(page)).toContainText('還沒處理');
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
    await page.locator('.issue-detail').getByRole('button', { name: '✏️ 編輯' }).click();
    await modal(page).getByRole('button', { name: '🗑️ 刪除這個問題' }).click();
    await modal(page).getByRole('button', { name: '連待辦一起刪' }).click();
    await expect(page.locator('.issue-item')).toHaveCount(0);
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

  test('搜尋會標亮、類型可以篩、排序可以換', async ({ page }) => {
    await page.goto('/issues');
    await report(page, '鍵盤擋住金額', '壞掉了');
    await report(page, '想要預算提醒', '想要有');
    await report(page, '補助欄位看不懂', '看不懂');
    await page.locator('.issue-filters [aria-label="狀態篩選"] button', { hasText: '全部' }).click();

    // 最新的在上面；換成最舊就反過來
    await expect(titles(page)).toHaveText(['補助欄位看不懂', '想要預算提醒', '鍵盤擋住金額']);
    await expect(page.locator('.issue-list__bar')).toContainText('第 1–3 筆，共 3 筆');
    await page.getByRole('group', { name: '排序' }).getByRole('button', { name: '最舊' }).click();
    await expect(titles(page)).toHaveText(['鍵盤擋住金額', '想要預算提醒', '補助欄位看不懂']);
    await page.getByRole('group', { name: '排序' }).getByRole('button', { name: '類型' }).click();
    await expect(titles(page)).toHaveText(['鍵盤擋住金額', '想要預算提醒', '補助欄位看不懂']);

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
    await expect(page.locator('.issue-item__text .issue-hit')).toHaveText('鍵盤');
  });

  test('超過 10 筆會分頁', async ({ page }) => {
    await page.goto('/issues');
    for (let n = 1; n <= 11; n++) await report(page, `問題 ${n}`);
    await expect(titles(page)).toHaveCount(10);
    const pager = page.getByRole('navigation', { name: '分頁' });
    await expect(page.locator('.issue-list__bar')).toContainText('第 1–10 筆，共 11 筆');
    await pager.getByRole('button', { name: '第 2 頁' }).click();
    await expect(titles(page)).toHaveText(['問題 1']);
    // 換排序回到第 1 頁
    await page.getByRole('group', { name: '排序' }).getByRole('button', { name: '最舊' }).click();
    await expect(page.locator('.issue-list__bar')).toContainText('第 1–10 筆');
    await expect(titles(page).first()).toHaveText('問題 1');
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
