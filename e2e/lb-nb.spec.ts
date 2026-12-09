// 折らない語（span.lb-nb。src/utils/line-breaks.ts の markNoBreak）の見え方を、ブラウザで確かめる。
//
// 決まり:
//  - 普通の幅（1440・768・375）では、印の付いた語は 1 行に収まり、途中で折れない。
//  - 幅 320・文字 200% のように、塊が行より長いときだけ、塊の中で折れて、親の箱の外へはみ出さない（逃げ）。
//
// 動かし方（ビルド結果で測る。reveal-motion.spec.ts と同じ解き方: FIRST_VIEW_BASE_URL か、設定の baseURL）:
//   npm run build
//   npx playwright test --config=playwright.visual.config.ts lb-nb.spec.ts
//   （手で preview は起こさない。PLAYWRIGHT_BASE_URL が無いと、設定が自分で npm run preview:ci を 4322 で起こす。
//     手で 4322 を起こしておくと、port がぶつかって始まらない）
// 既に載せてある build で測るときは、PLAYWRIGHT_BASE_URL=http://127.0.0.1:<port> を付ける。
//   すると設定は preview を起こさず、その URL を baseURL に使う（FIRST_VIEW_BASE_URL は付けなくてよい）。
// CI では、画面の検査（Responsive visual text）が、playwright.visual.config.ts の testMatch でこの file も流す。
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const PAGES = [
  '/',
  '/works/legacy-core-system-cloud-migration/',
  '/industries/education/',
  '/industries/manufacturing/',
  '/company/',
];

async function open(page: Page, testInfo: TestInfo, pathname: string, width: number, textScale?: string) {
  const baseURL = process.env.FIRST_VIEW_BASE_URL ?? testInfo.project.use.baseURL;
  expect(baseURL, 'FIRST_VIEW_BASE_URL か設定の baseURL が要る').toBeTruthy();
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(new URL(pathname, baseURL!).toString(), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  if (textScale) await page.addStyleTag({ content: `html{font-size:${textScale} !important}` });
  await page.waitForTimeout(150);
}

// 印の付いた語の、行の数（高さ ÷ 行の高さ）と、親の箱からはみ出した量
function readNoBreak() {
  return Array.from(document.querySelectorAll<HTMLElement>('.lb-nb')).map((el) => {
    let block: HTMLElement | null = el.parentElement;
    while (block && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
    const rect = el.getBoundingClientRect();
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || rect.height;
    return {
      text: el.textContent ?? '',
      lines: Math.round(rect.height / lineHeight),
      overflow: block ? Math.round(rect.right - block.getBoundingClientRect().right) : 0,
    };
  });
}

for (const width of [1440, 768, 375]) {
  for (const pathname of PAGES) {
    test(`${pathname} ${width}px: 印の付いた語は 1 行に収まり、折れない`, async ({ page }, testInfo) => {
      await open(page, testInfo, pathname, width);
      const items = await page.evaluate(readNoBreak);
      const broken = items.filter((item) => item.lines > 1);
      expect(broken, `途中で折れた語（${JSON.stringify(broken.slice(0, 3))}）`).toEqual([]);
    });
  }
}

test('幅 320・文字 200% で、塊が行より長いときだけ塊の中で折れ、親の箱からはみ出さない', async ({ page }, testInfo) => {
  await open(page, testInfo, '/industries/manufacturing/', 320, '200%');
  const items = await page.evaluate(readNoBreak);
  expect(items.length, '印の付いた語が無い').toBeGreaterThan(0);
  const out = items.filter((item) => item.overflow > 1);
  expect(out, `親の箱からはみ出した語（${JSON.stringify(out.slice(0, 3))}）`).toEqual([]);
});
