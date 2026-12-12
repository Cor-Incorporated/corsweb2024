import { expect, test, type Page } from '@playwright/test';

// Epic #330 / ADR-0017（初期表示を外部 CDN の JS に依存させない）: 以前は <html x-cloak> でページ全体を隠し、jsDelivr の CDN から読んだ Alpine が起動して
// 初めて表示していた。CDN が遮断・遅延すると白紙（または FCP 遅延）になる。
// Alpine を npm からバンドルし、<html> の x-cloak を外したことを実ブラウザで確かめる。

const JSDELIVR = /^https:\/\/cdn\.jsdelivr\.net\//;

async function blockJsdelivr(page: Page) {
  await page.route(JSDELIVR, (route) => route.abort());
}

async function waitForAlpine(page: Page) {
  await page.waitForFunction(() => {
    const alpine = (window as unknown as { Alpine?: { store?: (name: string) => unknown } }).Alpine;
    return Boolean(alpine?.store?.('theme'));
  });
}

function collectAlpineErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    if (/alpine|\$store/i.test(`${error.message}\n${error.stack ?? ''}`)) errors.push(error.message);
  });
  return errors;
}

const themeSwitch = (page: Page) => page.locator('header button[role="switch"]');
const html = (page: Page) => page.locator('html');

async function expectRevealContentVisible(page: Page) {
  const targets = page.locator('[data-reveal]');
  expect(await targets.count()).toBeGreaterThan(0);
  await expect.poll(() => targets.evaluateAll((elements) =>
    elements.filter((element) => getComputedStyle(element).opacity !== '1').length,
  )).toBe(0);
}

test.describe('Alpine without CDN (ADR-0017)', () => {
  for (const path of ['/', '/blog/complete-markdown-guide/']) {
    test(`shows the page body with jsDelivr blocked: ${path}`, async ({ page }) => {
      await blockJsdelivr(page);
      await page.goto(path);
      await expect(page.locator('main h1').first()).toBeVisible();
      if (path === '/') {
        await expect(page.locator('[data-reveal]').first()).toHaveClass(/reveal-ready/);
        await expect(page.locator('[data-reveal]').first()).toHaveCSS('opacity', '1');
      }
      // CDN を遮断しても Alpine（同梱版）は起動し、ヘッダーの操作が効く
      await waitForAlpine(page);
      await page.getByRole('button', { name: /Language/ }).click();
      await expect(page.locator('ul[aria-label="Language"]')).toBeVisible();
    });
  }

  test('applies the saved dark theme before and without any external script', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.continue(),
    );
    await page.goto('/');
    await expect(html(page)).toHaveClass(/(^|\s)dark(\s|$)/);
    await expect(page.locator('main h1').first()).toBeVisible();
    // Alpine が無くても、スイッチの読み上げ状態は描画前に当てた配色（dark）と一致する
    await expect(themeSwitch(page)).toHaveAttribute('aria-checked', 'true');
  });

  test('shows both fees and terms without JavaScript', async ({ browser, baseURL }) => {
    const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
    try {
      await page.goto('/');
      const prices = page.locator('[data-hero-content] a[href="#fees"]');
      await expect(prices).toContainText('30万円');
      await expect(prices).toContainText('370万円〜');
      await prices.click();
      await expect(page.locator('#fees')).toBeInViewport();
      await expect(page.locator('#fees')).toContainText('別契約');
      const faq = page.locator('[data-home-faq] details').first();
      await faq.locator('summary').press('Enter');
      await expect(faq.locator('p')).toBeVisible();
    } finally {
      await page.close();
    }
  });

  // ネットワーク経由のスクリプト（Alpine を含むモジュール）を止め、インラインのスクリプトだけが動く状態の初期表示。
  test('renders sensible defaults while network scripts are blocked (inline scripts only)', async ({ page }) => {
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.continue(),
    );
    await page.goto('/');
    await expectRevealContentVisible(page);
    // 外部スクリプトがなくても回答を読める。
    const faq = page.locator('[data-home-faq] details').first();
    await expect(faq.locator('summary')).toBeVisible();
    await expect(faq.locator('p')).toBeHidden();
    await faq.locator('summary').click();
    await expect(faq.locator('p')).toBeVisible();
    // スイッチとドロップダウンは ARIA の既定値を静的に持つ。ファーストビューのロゴは遅延読込しない
    await expect(themeSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('button', { name: /Language/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('header a img').first()).not.toHaveAttribute('loading', 'lazy');
  });

  test('shows reveal content without JavaScript', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto('/');
    await expectRevealContentVisible(page);
    await context.close();
  });

  for (const width of [320, 390]) {
    for (const javaScriptEnabled of [false, true]) {
      test(`keeps both materials links reachable at ${width}px with JavaScript ${javaScriptEnabled ? 'on' : 'off'}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ javaScriptEnabled, baseURL, viewport: { width, height: 844 } });
        try {
          const page = await context.newPage();
          await page.goto('/contact/materials/');
          await expect(page.locator('header')).toHaveCSS('position', javaScriptEnabled ? 'sticky' : 'static');
          const menuToggle = page.locator('button[aria-controls="website-menu"]');
          if (javaScriptEnabled) {
            await waitForAlpine(page);
            await menuToggle.click();
            await expect(page.locator('#website-menu a').first()).toBeVisible();
            await menuToggle.click();
            await expect(page.locator('#website-menu')).toBeHidden();
          } else {
            await expect(menuToggle).toBeHidden();
            await expect(page.locator('#website-menu a').first()).toBeVisible();
          }
          const slides = page.locator('main a[data-company-material="slides"]');
          const pdf = page.locator('main a[data-company-material="pdf"]');
          await expect(slides).toBeVisible();
          await expect(pdf).toBeVisible();
          await slides.focus();
          await page.keyboard.press('Tab');
          await expect(pdf).toBeFocused();
          await expect(page.locator('main form')).toHaveCount(0);
        } finally {
          await context.close();
        }
      });
    }
  }

  test('shows reveal content with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await waitForAlpine(page);
    await expectRevealContentVisible(page);
  });

  for (const failure of ['constructor', 'observe'] as const) {
    test(`shows reveal content when IntersectionObserver ${failure} fails`, async ({ page }) => {
      await page.addInitScript((failure) => {
        const NativeObserver = window.IntersectionObserver;
        const state = window as unknown as { __revealObserverFailure?: string };
        let revealRegistrations = 0;
        window.IntersectionObserver = class extends NativeObserver {
          constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
            if (failure === 'constructor' && options?.rootMargin === '0px 0px -12% 0px') {
              state.__revealObserverFailure = failure;
              throw new Error('reveal observer construction failed');
            }
            super(callback, options);
          }
          observe(target: Element) {
            if (failure === 'observe' && target.hasAttribute('data-reveal') && ++revealRegistrations === 2) {
              state.__revealObserverFailure = failure;
              throw new Error('reveal observer registration failed');
            }
            super.observe(target);
          }
        };
      }, failure);
      await page.goto('/');
      await waitForAlpine(page);
      await expect.poll(() => page.evaluate(() =>
        (window as unknown as { __revealObserverFailure?: string }).__revealObserverFailure,
      )).toBe(failure);
      await expectRevealContentVisible(page);
      await expect(page.locator('[data-reveal].reveal-ready')).toHaveCount(0);
    });
  }
});

test.describe('Alpine interactions', () => {
  test('theme switch toggles dark mode and persists across reload', async ({ page }) => {
    const errors = collectAlpineErrors(page);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await waitForAlpine(page);
    await expect(html(page)).not.toHaveClass(/(^|\s)dark(\s|$)/);

    await themeSwitch(page).click();
    await expect(html(page)).toHaveClass(/(^|\s)dark(\s|$)/);
    await expect(themeSwitch(page)).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => window.localStorage.getItem('theme'))).toBe('dark');

    await page.reload();
    await waitForAlpine(page);
    await expect(html(page)).toHaveClass(/(^|\s)dark(\s|$)/);
    await expect(themeSwitch(page)).toHaveAttribute('aria-checked', 'true');

    await themeSwitch(page).click();
    await expect(html(page)).not.toHaveClass(/(^|\s)dark(\s|$)/);
    expect(await page.evaluate(() => window.localStorage.getItem('theme'))).toBe('light');
    expect(errors).toEqual([]);
  });

  test('language dropdown opens and switches to the English page', async ({ page }) => {
    const errors = collectAlpineErrors(page);
    await page.goto('/about/');
    await waitForAlpine(page);
    const list = page.locator('ul[aria-label="Language"]');
    await expect(list).toBeHidden();
    await page.getByRole('button', { name: /Language/ }).click();
    await expect(list).toBeVisible();
    await list.locator('a[hreflang="en"]').click();
    await expect(page).toHaveURL(/\/en\/about\/?$/);
    await expect(html(page)).toHaveAttribute('lang', 'en');
    expect(errors).toEqual([]);
  });

  for (const { from, link, to } of [
    { from: '/', link: 'header nav[aria-label="主要ページ"] a[href$="/works"]', to: /\/works\/?$/ },
    { from: '/blog/', link: '[data-testid="blog-post"] a[href*="/blog/"]', to: /\/blog\/[^/]+\/?$/ },
  ]) {
    test(`keeps theme and Alpine working after a View Transitions navigation from ${from}`, async ({ page }) => {
      const errors = collectAlpineErrors(page);
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(from);
      await waitForAlpine(page);
      await themeSwitch(page).click();
      await expect(html(page)).toHaveClass(/(^|\s)dark(\s|$)/);

      // フルリロードではなく View Transitions で遷移したことを、window に置いた目印で確かめる
      await page.evaluate(() => {
        (window as unknown as { __vtMarker?: boolean }).__vtMarker = true;
      });
      await page.locator(link).first().click();
      await expect(page).toHaveURL(to);
      expect(await page.evaluate(() => (window as unknown as { __vtMarker?: boolean }).__vtMarker)).toBe(true);

      // 遷移で <html> の属性が差し替わっても配色・js と書体が保たれ、新しい body の Alpine ディレクティブが動く
      await expect(html(page)).toHaveClass(/(^|\s)dark(\s|$)/);
      await expect(html(page)).toHaveClass(/(^|\s)js(\s|$)/);
      await expect(page.locator('body')).toHaveCSS('font-family', /Hiragino Sans/);
      await expect(page.locator('link[href*="fonts.gstatic.com"]')).toHaveCount(0);
      await expect(html(page)).not.toHaveAttribute('x-cloak');
      const list = page.locator('ul[aria-label="Language"]');
      const langButton = page.getByRole('button', { name: /Language/ });
      await langButton.click();
      await expect(list).toBeVisible();
      // WebKit はクリックでボタンにフォーカスしないため、Escape ではなく再クリックで閉じる
      await langButton.click();
      await expect(list).toBeHidden();
      await themeSwitch(page).click();
      await expect(html(page)).not.toHaveClass(/(^|\s)dark(\s|$)/);
      expect(errors).toEqual([]);
      if (from === '/') {
        await page.goBack();
        await expect(page.locator('[data-reveal]').first()).toHaveClass(/reveal-ready/);
        await expect(page.locator('[data-reveal]').first()).toHaveCSS('opacity', '1');
      }
    });
  }
});
