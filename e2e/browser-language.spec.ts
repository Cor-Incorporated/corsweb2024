import { expect, test } from '@playwright/test';

// ブラウザの言語（Accept-Language と navigator.language）が zh・ko・es でも、サイトは言語を見て自動で移動しない。
// 公開する言語は ja・en だけで（ADR-0030）、旧い言語の path に着いてはいけない。そういう code が無いことを固定する。
const BROWSER_LOCALES = ['zh-CN', 'ko-KR', 'es-ES'] as const;
const ENTRY_PATHS = ['/', '/en/'] as const;

for (const locale of BROWSER_LOCALES) {
  test.describe(`ブラウザの言語が ${locale}`, () => {
    test.use({ locale });

    for (const entry of ENTRY_PATHS) {
      test(`${entry} を開いても、旧い言語の path へ移動しない`, async ({ page }) => {
        const navigations: string[] = [];
        page.on('framenavigated', (frame) => {
          if (frame === page.mainFrame()) navigations.push(new URL(frame.url()).pathname);
        });

        expect(await page.evaluate(() => navigator.language)).toBe(locale);
        await page.goto(entry, { waitUntil: 'load' });
        // 読み込み後に動く script（言語を見て移動する code）があれば、ここで移る。
        await page.waitForTimeout(1500);

        const finalPath = new URL(page.url()).pathname;
        expect(finalPath, `最終の path: ${finalPath}`).toBe(entry);
        expect(navigations.filter((pathname) => /^\/(?:zh|ko|es)(?:\/|$)/.test(pathname))).toEqual([]);
        // 同じ path への再読み込み（開発 server の再描画など）は許す。別の path への移動だけを見る。
        expect([...new Set(navigations)], `main frame の移動: ${navigations.join(' → ')}`).toEqual([entry]);
        await expect(page.locator('html')).toHaveAttribute('lang', entry === '/' ? 'ja' : 'en');
      });
    }
  });
}
