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

  test('不存在的網址會回到首頁', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page).toHaveURL(/\/home$/);
  });
});
