import { acceptDialogs, addBook, addTx, expect, modal, test } from './helpers';

test.describe('托育', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/childcare');
  });

  test('一鍵建立本月帳單 → 繳費 → 記帳本自動多一筆；可取消已繳', async ({ page }) => {
    await page.getByRole('button', { name: '⚡ 建立本月帳單' }).click();
    const bill = page.locator('.bill').first();
    await expect(bill).toContainText('待繳');
    await bill.getByRole('button', { name: '繳費' }).click();
    await modal(page).getByRole('button', { name: '確認' }).click();
    await expect(bill).toContainText('已繳');

    await page.goto('/transactions');
    await expect(page.locator('.tx-row', { hasText: '托育自動' })).toBeVisible();

    await page.goto('/childcare');
    await page.locator('.bill').first().getByRole('button', { name: '取消已繳' }).click();
    await expect(page.locator('.bill').first()).toContainText('待繳');
    await page.goto('/transactions');
    await expect(page.locator('.tx-row', { hasText: '托育自動' })).toHaveCount(0);
  });

  test('帳本裡已經自己記過：繳費時連到那筆，不會重複', async ({ page }) => {
    await page.getByRole('button', { name: '⚡ 建立本月帳單' }).click();
    const net = (await page.locator('.bill__total b').first().innerText()).replace(/\D/g, '');

    await page.goto('/transactions');
    await addBook(page, '寶寶');
    await addTx(page, { amount: net, category: '托嬰費', note: '自己記的學費', book: '寶寶' });

    await page.goto('/childcare');
    await page.locator('.bill').first().getByRole('button', { name: '繳費' }).click();
    const m = modal(page);
    await expect(m).toContainText('帳本裡好像已經記過了');
    // 金額一樣，已經幫忙選好那筆
    await expect(m.getByRole('radio', { name: /用這筆/ })).toHaveAttribute('aria-checked', 'true');
    await expect(m.getByRole('radio', { name: /用這筆/ })).toContainText('寶寶');
    await m.getByRole('button', { name: '確認' }).click();
    await expect(page.locator('.bill').first()).toContainText('已連到帳本裡的那筆');

    await page.goto('/transactions');
    await page.locator('.book-tab', { hasText: '寶寶' }).click();
    await expect(page.locator('.tx-row', { hasText: '自己記的學費' })).toBeVisible();
    await expect(page.locator('.tx-row', { hasText: '托育自動' })).toHaveCount(0);
    await page.locator('.book-tab', { hasText: '家庭帳本' }).click();
    await expect(page.locator('.tx-row', { hasText: '托育自動' })).toHaveCount(0);

    // 取消已繳：自己記的那筆留著
    await page.goto('/childcare');
    await page.locator('.bill').first().getByRole('button', { name: '取消已繳' }).click();
    await expect(page.locator('.bill').first()).toContainText('待繳');
    await page.goto('/transactions');
    await page.locator('.book-tab', { hasText: '寶寶' }).click();
    await expect(page.locator('.tx-row', { hasText: '自己記的學費' })).toBeVisible();
  });

  test('繳費時可以選記到哪本帳本，下次會記住', async ({ page }) => {
    await page.goto('/transactions');
    await addBook(page, '寶寶');
    await page.goto('/childcare');
    await page.getByRole('button', { name: '⚡ 建立本月帳單' }).click();

    await page.locator('.bill').first().getByRole('button', { name: '繳費' }).click();
    const books = modal(page).getByRole('radiogroup', { name: '記到哪本帳本' });
    await books.getByRole('radio', { name: /寶寶/ }).click();
    await expect(modal(page)).toContainText('會在「寶寶」新增一筆');
    await modal(page).getByRole('button', { name: '確認' }).click();
    await expect(page.locator('.toast')).toContainText('已記入「寶寶」');

    await page.goto('/transactions');
    await page.locator('.book-tab', { hasText: '寶寶' }).click();
    await expect(page.locator('.tx-row', { hasText: '托育自動' })).toBeVisible();

    await page.goto('/childcare');
    await page.locator('.bill').first().getByRole('button', { name: '取消已繳' }).click();
    await page.locator('.bill').first().getByRole('button', { name: '繳費' }).click();
    await expect(books.getByRole('radio', { name: /寶寶/ })).toHaveAttribute('aria-checked', 'true');
  });

  test('同一個月不會重複建立帳單', async ({ page }) => {
    await page.getByRole('button', { name: '⚡ 建立本月帳單' }).click();
    await page.getByRole('button', { name: '⚡ 建立本月帳單' }).click();
    await expect(page.locator('.toast')).toContainText('已經建立過');
    await expect(page.locator('.bill')).toHaveCount(1);
  });

  test('新增補助：金額有千分位，存好後出現在清單與統計', async ({ page }) => {
    await page.getByRole('tab', { name: /補助津貼/ }).click();
    await page.getByRole('button', { name: '＋ 新增補助／津貼' }).click();
    const amount = modal(page).getByPlaceholder('例如：13,000');
    await amount.pressSequentially('13000');
    await expect(amount).toHaveValue('13,000');
    await modal(page).getByRole('button', { name: '儲存' }).click();
    await expect(modal(page)).toBeHidden();
    await expect(page.locator('.tx-row').first()).toContainText('13,000');
    await expect(page.locator('.stat.tone-mint')).toContainText('13,000');
  });

  test('新增補助類型與入帳帳戶', async ({ page }) => {
    await page.getByRole('tab', { name: /補助津貼/ }).click();
    await page.getByRole('button', { name: '＋ 新增補助／津貼' }).click();
    const m = modal(page);
    await m.locator('.cat-chip--add').click();
    await m.getByLabel('類型名稱').fill('市府加碼');
    // 用 OpenMoji 選圖示：分類「錢」裡的銀行
    await m.getByRole('tab', { name: '錢' }).click();
    await m.getByRole('radio', { name: '銀行', exact: true }).click();
    await m.getByRole('button', { name: /^加入$|^新增$/ }).first().click();
    await expect(m.locator('.cat-chip', { hasText: '市府加碼' })).toBeVisible();
    await expect(m.locator('.cat-chip', { hasText: '市府加碼' }).locator('img')).toHaveAttribute('src', 'openmoji/1F3E6.svg');

    await m.getByRole('button', { name: '＋ 新增帳戶' }).click();
    await m.getByLabel('銀行名稱').fill('郵局');
    await m.getByRole('radiogroup', { name: '誰的戶頭' }).getByRole('radio').first().click();
    await m.locator('.btn--primary', { hasText: '加入' }).last().click();
    await expect(m.getByRole('button', { name: /郵局/ })).toBeVisible();
  });

  test('年／月切換', async ({ page }) => {
    await page.getByRole('group', { name: '檢視範圍' }).getByRole('button', { name: '月' }).click();
    await expect(page.locator('.period-label')).toContainText('月');
    await page.getByRole('group', { name: '檢視範圍' }).getByRole('button', { name: '年' }).click();
    await expect(page.locator('.period-label')).not.toContainText('月');
  });
});
