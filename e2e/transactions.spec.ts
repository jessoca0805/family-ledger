import { readMonth, acceptDialogs, addTx, expect, modal, subTile, test } from './helpers';

test.describe('記一筆', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/transactions');
  });

  test('新增支出後出現在清單，金額有千分位', async ({ page }) => {
    await addTx(page, { amount: '1234', category: '伙食外食', note: '豆漿' });
    const row = page.locator('.tx-row', { hasText: '豆漿' });
    await expect(row).toBeVisible();
    await expect(row.locator('.tx-row__amount')).toContainText('1,234');
  });

  test('收支摘要顏色：收入藍、支出紅，結餘負的紅、正的藍', async ({ page }) => {
    const RED = 'rgb(192, 87, 58)';
    const BLUE = 'rgb(47, 111, 174)';
    const cell = (label: string) => page.locator('.summary-strip div', { hasText: label }).locator('b').first();
    await addTx(page, { amount: '500', category: '買菜' });
    await expect(cell('支出')).toHaveCSS('color', RED);
    await expect(cell('結餘')).toHaveCSS('color', RED);
    await addTx(page, { amount: '2000', category: '薪資', income: true });
    await expect(cell('收入')).toHaveCSS('color', BLUE);
    await expect(cell('結餘')).toHaveCSS('color', BLUE);
  });

  test('金額欄位輸入時自動加千分位', async ({ page }) => {
    await page.getByRole('button', { name: '記一筆' }).click();
    const amount = modal(page).locator('input[name=amount]');
    await amount.pressSequentially('13000');
    await expect(amount).toHaveValue('13,000');
  });

  test('沒填金額或分類會提示，不會存', async ({ page }) => {
    await page.getByRole('button', { name: '記一筆' }).click();
    await modal(page).getByRole('button', { name: '儲存', exact: true }).click();
    await expect(modal(page).locator('.form-error')).toHaveText('請輸入大於 0 的金額');
    await modal(page).locator('input[name=amount]').fill('100');
    await modal(page).getByRole('button', { name: '儲存', exact: true }).click();
    await expect(modal(page).locator('.form-error')).toHaveText('請選擇分類');
  });

  test('新增收入', async ({ page }) => {
    await addTx(page, { amount: '50000', category: '薪資', note: '十二月薪水', income: true });
    const row = page.locator('.tx-row', { hasText: '十二月薪水' });
    await expect(row.locator('.tx-row__amount')).toHaveClass(/income/);
  });

  test('點一筆可以修改，也可以刪除', async ({ page }) => {
    await addTx(page, { amount: '300', category: '伙食外食', note: '便當' });
    await page.locator('.tx-row', { hasText: '便當' }).click();
    await expect(modal(page)).toContainText('編輯這筆帳');
    await modal(page).locator('input[name=note]').fill('排骨便當');
    await modal(page).getByRole('button', { name: '儲存', exact: true }).click();
    await expect(page.locator('.tx-row', { hasText: '排骨便當' })).toBeVisible();

    await page.locator('.tx-row', { hasText: '排骨便當' }).click();
    await modal(page).getByRole('button', { name: '刪除' }).click();
    await expect(page.locator('.tx-row', { hasText: '排骨便當' })).toHaveCount(0);
  });

  test('在上個月的畫面記今天的帳，會跳回這個月並看到那筆', async ({ page }) => {
    const label = page.locator('.period-label');
    const now = await readMonth(page);
    await page.getByRole('button', { name: '上一期' }).click();
    await expect(label).not.toHaveText(now);
    await addTx(page, { amount: '88', category: '伙食外食', note: '跳月測試' });
    await expect(label).toHaveText(now);
    await expect(page.locator('.tx-row', { hasText: '跳月測試' })).toBeVisible();
  });

  test('可以新增自訂分類並用它記帳，再刪掉分類', async ({ page }) => {
    await page.getByRole('button', { name: '記一筆' }).click();
    const m = modal(page);
    await m.getByRole('button', { name: '新增細項' }).click();
    const d = m.locator('.sub-dialog');
    await expect(d.getByRole('dialog', { name: '新增細項' })).toBeVisible();
    await d.getByLabel('名稱', { exact: true }).fill('寵物飼料');
    await d.getByLabel('放在哪個大類').selectOption('生活');
    // 用 OpenMoji 選圖示：搜尋「寵物」選狗
    await d.getByLabel('搜尋圖示').fill('寵物');
    await d.getByRole('radio', { name: '狗', exact: true }).click();
    await d.getByRole('button', { name: '加入' }).click();
    await expect(d).toBeHidden();
    // 加好後自動選到它，左邊跳到「生活」
    await expect(subTile(m, '寵物飼料')).toHaveAttribute('aria-pressed', 'true');
    await expect(m.locator('.cat-big__btn.on')).toContainText('生活');
    await expect(subTile(m, '寵物飼料').locator('img')).toHaveAttribute('src', 'openmoji/1F436.svg');
    await m.locator('input[name=amount]').fill('699');
    await m.getByRole('button', { name: '儲存', exact: true }).click();
    await expect(page.locator('.tx-row', { hasText: '寵物飼料' })).toBeVisible();
    await expect(page.locator('.tx-row', { hasText: '寵物飼料' }).locator('.tx-row__icon img')).toHaveAttribute('src', 'openmoji/1F436.svg');

    await page.getByRole('button', { name: '記一筆' }).click();
    await m.getByRole('button', { name: '⚙️ 管理分類' }).click();
    await m.getByRole('button', { name: /^生活/ }).click();
    await m.getByRole('button', { name: '刪除細項 寵物飼料' }).click();
    await expect(subTile(m, '寵物飼料')).toHaveCount(0);
  });

  test('日期選擇器打開後在對話框內、不會超出', async ({ page }) => {
    await page.getByRole('button', { name: '記一筆' }).click();
    await modal(page).locator('.date-picker__field').click();
    const pop = page.locator('.date-picker__pop');
    await expect(pop).toBeVisible();
    const box = await pop.boundingBox();
    const vp = page.viewportSize()!;
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width);
  });
});
