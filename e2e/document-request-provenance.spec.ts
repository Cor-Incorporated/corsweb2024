import { expect, test } from '@playwright/test';

// 会社紹介資料は、フォームを受け付けたあとにだけ渡す（ADR-0025 の 2026-12-23 の改訂）。
// 記録の API には接続せず、受け付けた応答を返して、その言語の PDF が手に入ることを確かめる。
for (const locale of ['ja', 'en'] as const) {
  const prefix = locale === 'ja' ? '' : '/en';
  const path = `${prefix}/contact/materials/`;
  const filename = `cor-company-profile-${locale}.pdf`;

  test(`${locale} 会社概要から資料へ進み、会社名まで入力すると、その言語のPDFを受け取れる`, async ({ page, context }) => {
    const submissions: string[] = [];
    const downloadUrl = `/api/contact/document?t=v1.COR-TEST-0001.cor-company-profile-${locale}.1800000000.sig`;
    await context.route('**/api/contact/**', async (route) => {
      if (route.request().url().endsWith(downloadUrl)) {
        await route.fulfill({
          body: '%PDF-1.4 test',
          contentType: 'application/pdf',
          headers: { 'content-disposition': `attachment; filename="${filename}"` },
        });
        return;
      }
      if (route.request().method() === 'POST') submissions.push(route.request().postData() ?? '');
      await route.fulfill({ json: { ok: true, status: 'stored', delivered: false, duplicate: false, receiptId: 'COR-TEST-0001', downloadUrl } });
    });
    await page.goto(`${prefix}/company/`);
    await page.locator(`nav[aria-labelledby="company-links"] a[href="${path}"]`).click();
    await expect(page).toHaveURL(path);
    await expect(page.locator('main a[href*="source=materials"]')).toHaveAttribute('href', `/contact/chat/?source=materials&locale=${locale}`);
    await expect(page.locator('main a[href*="docs.google.com"]')).toHaveCount(0);
    const download = page.locator('main a[data-company-material="pdf"]');
    await expect(download).toBeHidden();

    const form = page.locator('form[data-document-request]');
    await form.locator('[name="name"]').fill('山田太郎');
    await form.locator('[name="email"]').fill('taro@example.com');
    await form.locator('[name="consent"]').check();
    await form.locator('button[type="submit"]').click();
    expect(await form.locator('[name="company"]').evaluate((node: HTMLInputElement) => node.validity.valueMissing)).toBe(true);
    expect(submissions).toEqual([]);

    await form.locator('[name="company"]').fill('例株式会社');
    const [automatic] = await Promise.all([page.waitForEvent('download'), form.locator('button[type="submit"]').click()]);
    expect(automatic.suggestedFilename()).toBe(filename);
    expect(await automatic.failure()).toBeNull();
    expect(submissions).toHaveLength(1);
    await expect(page.locator('#document-request-result')).toContainText('COR-TEST-0001');
    await expect(download).toBeVisible();
    const [manual] = await Promise.all([page.waitForEvent('download'), download.click()]);
    expect(manual.suggestedFilename()).toBe(filename);
  });

  test.describe(`${locale} JavaScriptを使わない場合`, () => {
    test.use({ javaScriptEnabled: false });
    test('業種ページから資料へ進み、フォームをそのまま送れる', async ({ page }) => {
      await page.goto(`${prefix}/industries/manufacturing/`);
      await expect(page.locator(`footer a[href="${path}"]`)).toBeVisible();
      await page.locator(`[data-proposal-cta] a[href="${path}"]`).click();
      await expect(page).toHaveURL(path);
      const form = page.locator('main form[action="/api/contact/document-request"][method="post"]');
      await expect(form).toHaveCount(1);
      await expect(page.locator('main a[href*="docs.google.com"]')).toHaveCount(0);
      await expect(page.locator('main a[data-company-material="pdf"]:visible')).toHaveCount(0);
    });
  });
}

// 7 日間使えるリンクのメールは、ボットの確認（Turnstile）を通った請求にだけ送る。
// 確認できないときも、資料は画面で渡す。Cloudflare の script は、ここで代わりのものを返す。
test.describe('ボットの確認', () => {
  const widget = (behaviour: string) => `window.turnstile = {
    render(element, options) { window.__turnstile = { sitekey: options.sitekey, action: options.action, language: options.language };
      window.__count = 0; this.options = options; ${behaviour}; return 'widget-1'; },
    reset() { const { options } = this; ${behaviour}; },
  };`;
  const TOKEN = 'setTimeout(() => options.callback("token-" + (++window.__count)), 20)';

  for (const { name, script, tokens } of [
    { name: '通ったときは、送るたびに新しいトークンを付ける', script: widget(TOKEN), tokens: ['token-1', 'token-2'] },
    { name: '押す確認が出たままでも、待たせずに送る', script: widget('options["before-interactive-callback"]()'), tokens: [undefined, undefined] },
    { name: '読み込めないときも送る', script: null, tokens: [undefined, undefined] },
  ]) {
    test(name, async ({ page }) => {
      const bodies: Array<Record<string, unknown>> = [];
      let scripts = 0;
      await page.route('https://challenges.cloudflare.com/**', (route) => {
        scripts += 1;
        return script === null ? route.abort() : route.fulfill({ contentType: 'text/javascript', body: script });
      });
      await page.route('**/api/contact/document-request', (route) => {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        bodies.push(body);
        return route.fulfill({ json: {
          ok: true, status: 'stored', delivered: false, duplicate: false, receiptId: 'COR-TEST-0001',
          downloadUrl: '/api/contact/document?t=v1.x', mail: Boolean(body.turnstileToken),
        } });
      });
      await page.route('**/api/contact/document?t=*', (route) => route.fulfill({
        body: '%PDF-1.4 test', contentType: 'application/pdf', headers: { 'content-disposition': 'attachment; filename="test.pdf"' },
      }));
      // 日本語のページから英語のページへ、ページ内遷移で移っても動くこと。
      await page.goto('/contact/materials/');
      await page.evaluate(() => {
        const link = Object.assign(document.createElement('a'), { href: '/en/contact/materials/', id: 'to-en', textContent: 'en' });
        document.querySelector('main')!.prepend(link);
      });
      await page.locator('#to-en').click();
      await expect(page).toHaveURL('/en/contact/materials/');
      const form = page.locator('form[data-document-request]');
      await expect(form.locator('[name="locale"]')).toHaveValue('en');
      await form.evaluate((node: HTMLFormElement) => { node.dataset.turnstileHost = window.location.hostname; });
      expect(scripts).toBe(0);
      await form.locator('[name="name"]').fill('Taro');
      await form.locator('[name="email"]').fill('taro@example.com');
      await form.locator('[name="company"]').fill('Example');
      await form.locator('[name="consent"]').check();
      for (let count = 1; count <= 2; count += 1) {
        await Promise.all([page.waitForEvent('download'), form.locator('button[type="submit"]').click()]);
        await expect(form.locator('button[type="submit"]')).toBeEnabled();
      }
      expect(bodies.map((body) => body.turnstileToken)).toEqual(tokens);
      const notice = page.locator('#document-request-result');
      if (tokens[0]) {
        await expect(notice).toContainText('We will also email you a link that works for 7 days.');
        expect(await page.evaluate(() => (window as unknown as { __turnstile: unknown }).__turnstile))
          .toEqual({ sitekey: '0x4AAAAAAG9jFa779N5lZQw5', action: 'document-request', language: 'en' });
      } else {
        await expect(notice).not.toContainText('email you a link');
      }
      expect(scripts).toBe(1);
    });
  }
});
