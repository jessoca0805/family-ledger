import { expect, test } from './helpers';

const pages = [
  { path: '/home', check: '本月概況' },
  { path: '/transactions', check: '記帳本' },
  { path: '/childcare', check: '托育費用與補助' },
  { path: '/reports', check: '報表' },
  { path: '/issues', check: '測試回報' },
  { path: '/settings', check: '儲存設定' },
];

test.describe('整體外框', () => {
  test('導覽列有 6 個頁面，每頁都能打開', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.locator('.nav__item')).toHaveText([/首頁/, /記帳/, /托育/, /報表/, /回報/, /設定/]);
    for (const p of pages) {
      await page.goto(p.path);
      await expect(page.getByText(p.check).first()).toBeVisible();
    }
  });

  test('點導覽列可以切換頁面', async ({ page }) => {
    await page.goto('/home');
    for (const label of ['記帳', '托育', '報表', '回報', '設定', '首頁']) {
      await page.locator('.nav__item', { hasText: label }).click();
      await expect(page.locator('.nav__item.on')).toContainText(label);
    }
  });

  test('每頁都不會左右超出畫面', async ({ page }) => {
    for (const p of pages) {
      await page.goto(p.path);
      await expect(page.getByText(p.check).first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${p.path} 左右超出 ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });

  test('按鈕都沒有下方陰影；只有右下角「＋ 記一筆」是柔和浮影', async ({ page }) => {
    // 硬陰影 = 沒有模糊（例如 0 3px 0）；柔和浮影 = 有模糊
    const hardShadows = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, .btn, label.btn')]
          .filter((el) => el.offsetParent !== null && !el.classList.contains('fab'))
          .map((el) => ({ text: el.textContent!.trim().slice(0, 12), shadow: getComputedStyle(el).boxShadow }))
          .filter((x) => x.shadow !== 'none' && !/ 0px 0px 0px \d+px/.test(x.shadow)),
      );
    for (const url of ['/home', '/transactions', '/childcare', '/reports', '/issues', '/settings']) {
      await page.goto(url);
      await page.locator('main').first().waitFor();
      expect(await hardShadows(), url).toEqual([]);
    }
    // 打開記一筆、選一個分類
    await page.goto('/transactions');
    await page.getByRole('button', { name: '記一筆' }).click();
    await page.locator('.modal .cat-chip').nth(1).click();
    expect(await hardShadows(), '記一筆').toEqual([]);
    await page.keyboard.press('Escape');

    const fab = await page.locator('.fab').evaluate((el) => getComputedStyle(el).boxShadow);
    // 例如 rgba(...) 0px 6px 14px 0px：第三個數字是模糊，要大於 0
    const blur = Number(/rgba?\([^)]*\) -?\d+px -?\d+px (\d+)px/.exec(fab)?.[1] ?? 0);
    expect(blur).toBeGreaterThan(0);
  });

  test('不存在的網址會回到首頁', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page).toHaveURL(/\/home$/);
  });
});
