import { acceptDialogs, addBook, expect, modal, pickCategory, subTile, test } from './helpers';

/** 記一筆的分類：左邊大類、右邊細項，管理模式可新增、修改、刪除、拖拉換順序 */
test.describe('記一筆：大類與細項', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/transactions');
    await page.getByRole('button', { name: '記一筆' }).click();
  });

  test('上方是支出／收入分頁，金額在上、分類在下、日期等在右邊', async ({ page }) => {
    const m = modal(page);
    await expect(m.getByRole('tab', { name: '支出' })).toHaveAttribute('aria-selected', 'true');
    // 視窗比例接近設計圖（寬 : 高 ≈ 1.5 : 1），畫面矮時不會變成扁長條
    const win = (await m.boundingBox())!;
    expect(win.width / win.height).toBeGreaterThan(1.3);
    expect(win.width / win.height).toBeLessThan(1.55);
    await page.setViewportSize({ width: 1440, height: 700 });
    await expect.poll(async () => { const b = (await m.boundingBox())!; return b.width / b.height; }).toBeLessThan(1.55);
    const amt = (await m.locator('.txf__amt').boundingBox())!;
    const cat = (await m.locator('.txf__cat').boundingBox())!;
    const side = (await m.locator('.txf__side').boundingBox())!;
    expect(cat.y).toBeGreaterThan(amt.y + amt.height - 1);
    expect(side.x).toBeGreaterThan(cat.x + cat.width - 1);
    await expect(modal(page).locator('.cat-big__name')).toHaveText(['居住', '飲食', '生活', '寶寶', '其他']);

    await m.getByRole('tab', { name: '收入' }).click();
    await expect(modal(page).locator('.cat-big__name')).toHaveText(['收入']);
    await expect(subTile(m, '薪資')).toBeVisible();
    // 收入不用提醒繳費
    await expect(m.locator('.remind-box')).toHaveCount(0);
  });

  test('可以只記大類，不選細項', async ({ page }) => {
    const m = modal(page);
    await m.locator('input[name=amount]').fill('180');
    await m.getByRole('button', { name: /^飲食/ }).click();
    await expect(m.locator('.txf__picked')).toContainText('飲食（不細分）');
    await expect(subTile(m, '只記飲食')).toHaveAttribute('aria-pressed', 'true');
    await m.locator('input[name=note]').fill('只記大類測試');
    await m.getByRole('button', { name: '儲存', exact: true }).click();
    const row = page.locator('.tx-row', { hasText: '只記大類測試' });
    await expect(row).toContainText('飲食');
    await expect(row.locator('.tx-row__icon img')).toHaveAttribute('src', 'openmoji/1F371.svg');

    // 再打開：選的還是「只記飲食」
    await row.click();
    await expect(subTile(m, '只記飲食')).toHaveAttribute('aria-pressed', 'true');
  });

  test('選細項時上面顯示「大類 › 細項」', async ({ page }) => {
    const m = modal(page);
    await pickCategory(m, '點心飲料');
    await expect(m.locator('.txf__picked')).toContainText('飲食 › 點心飲料');
  });

  test('管理分類：新增大類、點兩下改名、刪除', async ({ page }) => {
    const m = modal(page);
    await m.getByRole('button', { name: '⚙️ 管理分類' }).click();
    await m.getByRole('button', { name: '＋ 新增支出大類' }).click();
    const d = m.locator('.sub-dialog');
    await expect(d.getByRole('dialog', { name: '新增支出大類' })).toBeVisible();
    await expect(d.getByLabel('名稱', { exact: true })).toBeFocused();
    await d.getByLabel('名稱', { exact: true }).fill('寵物');
    await d.getByLabel('搜尋圖示').fill('狗');
    await d.getByRole('radio', { name: '狗', exact: true }).click();
    await d.getByRole('button', { name: '加入' }).click();
    await expect(d).toBeHidden();
    await expect(modal(page).locator('.cat-big__name')).toHaveText(['居住', '飲食', '生活', '寶寶', '其他', '寵物']);
    await expect(m.locator('.cat-big__btn.on')).toContainText('寵物');

    // 新的大類下面加一個細項
    await m.getByRole('button', { name: '新增細項' }).click();
    await d.getByLabel('名稱', { exact: true }).fill('飼料');
    await d.getByLabel('名稱', { exact: true }).press('Enter');
    await expect(subTile(m, '飼料')).toBeVisible();

    // 點兩下大類改名
    await m.getByRole('button', { name: /^寵物/ }).dblclick();
    await expect(d.getByRole('dialog', { name: '修改大類' })).toBeVisible();
    await d.getByLabel('名稱', { exact: true }).fill('毛小孩');
    await d.getByRole('button', { name: '儲存' }).click();
    await expect(modal(page).locator('.cat-big__name', { hasText: '毛小孩' })).toHaveCount(1);
    await expect(subTile(m, '飼料')).toBeVisible();

    // Esc 只關掉小視窗，不關掉記一筆
    await m.getByRole('button', { name: /^毛小孩/ }).dblclick();
    await expect(d).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(d).toBeHidden();
    await expect(m).toBeVisible();

    await m.getByRole('button', { name: '刪除大類 毛小孩' }).click();
    await expect(modal(page).locator('.cat-big__name', { hasText: '毛小孩' })).toHaveCount(0);
  });

  test('點兩下細項可以改名並搬到別的大類', async ({ page }) => {
    const m = modal(page);
    await m.getByRole('button', { name: '⚙️ 管理分類' }).click();
    await m.getByRole('button', { name: /^飲食/ }).click();
    await subTile(m, '買菜').dblclick();
    const d = m.locator('.sub-dialog');
    await expect(d.getByRole('dialog', { name: '修改細項' })).toBeVisible();
    await d.getByLabel('名稱', { exact: true }).fill('市場買菜');
    await d.getByLabel('放在哪個大類').selectOption('生活');
    await d.getByRole('button', { name: '儲存' }).click();
    await expect(m.locator('.cat-big__btn.on')).toContainText('生活');
    await expect(subTile(m, '市場買菜')).toBeVisible();
    await m.getByRole('button', { name: /^飲食/ }).click();
    await expect(subTile(m, '市場買菜')).toHaveCount(0);
  });

  test('拖拉把手：大類和細項都是六個點，可以用方向鍵或拖拉換順序', async ({ page }) => {
    const m = modal(page);
    await expect(m.locator('.grip')).toHaveCount(0);
    await m.getByRole('button', { name: '⚙️ 管理分類' }).click();

    const bigGrip = m.locator('.cat-big .grip').first();
    const subGrip = m.locator('.cat-tile-wrap .grip').first();
    await expect(bigGrip.locator('circle')).toHaveCount(6);
    await expect(subGrip.locator('circle')).toHaveCount(6);

    // 方向鍵：居住往下一格
    await m.getByRole('button', { name: '移動「居住」，用方向鍵換位置' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(modal(page).locator('.cat-big__name')).toHaveText(['飲食', '居住', '生活', '寶寶', '其他']);
    await expect(m.getByRole('button', { name: '移動「居住」，用方向鍵換位置' })).toBeFocused();
    await expect(page.locator('.toast')).toContainText('「居住」換到第 2 個');

    // 拖拉：把「其他」拖到第一個
    await m.locator('.cat-big', { hasText: '其他' }).dragTo(m.locator('.cat-big', { hasText: '飲食' }));
    await expect(modal(page).locator('.cat-big__name')).toHaveText(['其他', '飲食', '居住', '生活', '寶寶']);

    // 細項拖拉：飲食裡把「點心飲料」拖到最前面
    await m.getByRole('button', { name: /^飲食/ }).click();
    const tiles = m.locator('.cat-tile-wrap .cat-tile');
    await expect(tiles).toHaveText(['買菜', '伙食外食', '點心飲料']);
    await m.locator('.cat-tile-wrap', { hasText: '點心飲料' }).dragTo(m.locator('.cat-tile-wrap', { hasText: '買菜' }));
    await expect(tiles).toHaveText(['點心飲料', '買菜', '伙食外食']);

    // 關掉再打開，順序還在
    await m.getByRole('button', { name: '✓ 完成' }).click();
    await m.getByRole('button', { name: '關閉' }).click();
    await page.getByRole('button', { name: '記一筆' }).click();
    await expect(modal(page).locator('.cat-big__name')).toHaveText(['其他', '飲食', '居住', '生活', '寶寶']);
  });

  test('房租自動打開「提醒我下次繳」，存起來再打開還在', async ({ page }) => {
    const m = modal(page);
    const sw = m.getByRole('switch');
    await expect(sw).not.toBeChecked();
    await m.locator('input[name=amount]').fill('18000');
    await pickCategory(m, '房租');
    await expect(sw).toBeChecked();
    await expect(m.getByRole('button', { name: '每個月' })).toHaveAttribute('aria-pressed', 'true');
    await expect(m.locator('.remind-box__preview')).toContainText('用 LINE 提醒');
    await expect(m.locator('.remind-box__preview')).toContainText('$18,000');
    // 提前提醒：跟日期一樣的下拉選單，預設前 3 天
    const lead = m.getByRole('button', { name: /^提前提醒：/ });
    await expect(lead).toHaveAccessibleName('提前提醒：前 3 天');
    await lead.click();
    const list = page.getByRole('listbox', { name: '提前提醒' });
    await expect(list.getByRole('option', { name: '前 3 天' })).toHaveAttribute('aria-selected', 'true');
    await expect(list.getByRole('option', { name: '前 3 天' })).toBeFocused();
    // Esc 只關清單，不關記一筆
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(m).toBeVisible();
    await expect(lead).toBeFocused();
    // 方向鍵選「前 7 天」
    await page.keyboard.press('ArrowDown');
    await expect(list.getByRole('option', { name: '前 3 天' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(list.getByRole('option', { name: '前 7 天' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(lead).toHaveAccessibleName('提前提醒：前 7 天');
    await expect(m.locator('.remind-box__preview')).toContainText('用 LINE 提醒');
    await m.locator('input[name=note]').fill('十二月房租');
    await m.getByRole('button', { name: '儲存', exact: true }).click();
    await expect(page.locator('.toast')).toContainText('也排好');

    await page.locator('.tx-row', { hasText: '十二月房租' }).click();
    await expect(sw).toBeChecked();
    await expect(m.getByRole('button', { name: /^提前提醒：/ })).toHaveAccessibleName('提前提醒：前 7 天');

    // 一般的帳不會自動打開
    await m.getByRole('button', { name: '關閉' }).click();
    await page.getByRole('button', { name: '記一筆' }).click();
    await pickCategory(m, '買菜');
    await expect(sw).not.toBeChecked();
  });
});

test('記在哪本帳本：下拉選單，放在日期上方', async ({ page }) => {
  await page.goto('/transactions');
  await addBook(page, '汽車');
  await page.getByRole('button', { name: '記一筆' }).click();
  const m = modal(page);
  const book = (await m.getByRole('button', { name: /^帳本：/ }).boundingBox())!;
  const date = (await m.getByRole('button', { name: /^日期：/ }).boundingBox())!;
  expect(book.y + book.height).toBeLessThanOrEqual(date.y);
  expect(Math.abs(book.x - date.x)).toBeLessThan(4);
  expect(Math.abs(book.height - date.height)).toBeLessThan(2);
  await expect(m.locator('.txf__side .txf__book')).toHaveCount(1);

  // 下拉選單：每本帳本有圖示，選了欄位就顯示那本
  await m.getByRole('button', { name: /^帳本：/ }).click();
  const list = page.getByRole('listbox', { name: '帳本' });
  await expect(list.getByRole('option')).toHaveCount(2);
  await expect(list.getByRole('option', { name: '汽車' }).locator('img')).toBeVisible();
  await list.getByRole('option', { name: '汽車' }).click();
  await expect(list).toBeHidden();
  await expect(m.getByRole('button', { name: '帳本：汽車' })).toBeVisible();
});
