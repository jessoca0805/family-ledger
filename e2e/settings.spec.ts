import { acceptDialogs, addTx, expect, modal, test } from './helpers';

test.describe('設定', () => {
  test.beforeEach(async ({ page }) => {
    acceptDialogs(page);
    await page.goto('/settings');
  });

  test('改家計簿名稱與成員名字，左上角跟著變', async ({ page }) => {
    await page.locator('input[name=ledgerName]').fill('測試家計簿');
    await page.getByLabel('爸爸的稱呼').fill('阿爸');
    await page.getByRole('button', { name: '儲存設定' }).click();
    await expect(page.locator('.brand__text b')).toHaveText('測試家計簿');
    await expect(page.locator('.brand__text small')).toContainText('阿爸');
  });

  test('匯出備份會下載 JSON', async ({ page }) => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '⬇️ 匯出備份' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^家計簿備份-.*\.json$/);
  });

  test('載入範例資料後記帳本有資料；清除全部後清空，但測試回報保留', async ({ page }) => {
    // 先記一個問題，確認不會被範例／清除洗掉
    await page.locator('.bug-btn').click();
    await modal(page).getByPlaceholder('例如：日曆超出對話框').fill('保留我');
    await modal(page).getByRole('button', { name: '記下來' }).click();

    await page.getByRole('button', { name: '🧸 載入範例資料' }).click();
    await page.goto('/transactions');
    await expect(page.locator('.tx-row').first()).toBeVisible();

    await page.goto('/settings');
    await page.getByRole('button', { name: '🗑️ 清除全部' }).click();
    await page.goto('/transactions');
    await expect(page.getByText('這個月還沒有紀錄')).toBeVisible();

    await page.goto('/issues');
    await page.getByRole('group', { name: '狀態篩選' }).getByRole('button', { name: /^全部/ }).click();
    await expect(page.locator('.issue-row__title', { hasText: '保留我' })).toBeVisible();
  });

  test('上傳大頭照時可以拖曳選範圍，取消就不換照片', async ({ page }) => {
    // 左半紅、右半藍的 400×200 圖片
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 200;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, 200, 200);
      ctx.fillStyle = '#0000ff';
      ctx.fillRect(200, 0, 200, 200);
      return c.toDataURL('image/png').split(',')[1];
    });
    const file = { name: 'half.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
    const dad = page.locator('.member').first();

    // 取消：不會換照片
    await dad.locator('input[type=file]').setInputFiles(file);
    await expect(modal(page).getByRole('heading', { name: /大頭照範圍/ })).toBeVisible();
    await modal(page).getByRole('button', { name: '取消' }).click();
    await expect(dad.locator('img.mascot__photo')).toHaveCount(0);

    await dad.locator('input[type=file]').setInputFiles(file);
    const crop = modal(page).locator('.cropper__box');
    await expect(crop).toBeVisible();
    // 等對話框打開的動畫（會縮放）跑完再量
    await modal(page).evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const box = async () => (await crop.boundingBox())!;

    // 拉右下角往內縮 → 框變小
    const before = await box();
    const se = (await crop.locator('.cropper__handle--se').boundingBox())!;
    await page.mouse.move(se.x + se.width / 2, se.y + se.height / 2);
    await page.mouse.down();
    await page.mouse.move(se.x + se.width / 2 - 40, se.y + se.height / 2 - 40, { steps: 5 });
    await page.mouse.up();
    const smaller = await box();
    expect(smaller.width).toBeLessThan(before.width - 20);
    expect(Math.abs(smaller.width - smaller.height)).toBeLessThan(2); // 還是正方形

    // 把框拖到最右邊 → 取到右半邊（藍色）
    await page.mouse.move(smaller.x + smaller.width / 2, smaller.y + smaller.height / 2);
    await page.mouse.down();
    await page.mouse.move(smaller.x + 1000, smaller.y + smaller.height / 2, { steps: 5 });
    await page.mouse.up();
    await modal(page).getByRole('button', { name: '使用這個範圍' }).click();
    await expect(modal(page)).toHaveCount(0);

    const img = dad.locator('img.mascot__photo');
    await expect(img).toHaveAttribute('src', /^data:image\/jpeg/);
    const [r, , b] = await img.evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      const c = document.createElement('canvas');
      c.width = c.height = 8;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(el, 0, 0, 8, 8);
      return Array.from(ctx.getImageData(4, 4, 1, 1).data);
    });
    expect(b).toBeGreaterThan(200);
    expect(r).toBeLessThan(60);
  });

  test('圖示按鈕（🗑️、✕）的圖示在按鈕正中間', async ({ page }) => {
    await page.getByRole('button', { name: '移除' }).first().waitFor();
    // 瀏覽器預設的按鈕左右內距會讓較寬的 emoji 擠出右邊；圖示的寬度要放得進按鈕內部，並且左右置中
    const off = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.icon-btn')].map((btn) => {
        const range = document.createRange();
        range.selectNodeContents(btn);
        const g = range.getBoundingClientRect();
        const b = btn.getBoundingClientRect();
        return { text: btn.textContent!.trim(), dx: Math.abs(g.x + g.width / 2 - (b.x + b.width / 2)), fits: btn.scrollWidth <= btn.clientWidth };
      }),
    );
    expect(off.length).toBeGreaterThan(0);
    for (const o of off) {
      expect(o.fits, o.text).toBe(true);
      expect(o.dx, o.text).toBeLessThan(0.6);
    }
  });

  test('重新整理後資料還在', async ({ page }) => {
    await page.goto('/transactions');
    await addTx(page, { amount: '777', category: '買菜', note: '重新整理測試' });
    await page.reload();
    await expect(page.locator('.tx-row', { hasText: '重新整理測試' })).toBeVisible();
  });
});
