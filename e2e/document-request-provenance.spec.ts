import { expect, test } from '@playwright/test';
import { DOCUMENT_REQUEST_FORM_VISIBLE } from '../src/config/document-request';

const SLIDES = /^https:\/\/docs\.google\.com\/presentation\/d\/[a-zA-Z0-9_-]+\/preview$/;

// 資料を開くだけで送付依頼や相談が送信されないことを、実際のリンクを押して確かめる。
// 資料の外部サイトと記録 API には接続しない。
for (const locale of ['ja', 'en'] as const) {
  const prefix = locale === 'ja' ? '' : '/en';
  const path = `${prefix}/contact/materials/`;

  test(`${locale} 会社概要から資料を開き、フォームなしでスライドとPDFを選べる`, async ({ page, context }) => {
    const submissions: string[] = [];
    await context.route('**/api/contact/**', async (route) => {
      if (route.request().method() === 'POST') submissions.push(route.request().url());
      await route.abort();
    });
    await context.route(SLIDES, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Company slides</title>' }),
    );
    await page.addInitScript(() => {
      Object.assign(window, {
        materialEvents: [] as unknown[][],
        gtag(...args: unknown[]) {
          (window as unknown as { materialEvents: unknown[][] }).materialEvents.push(args);
        },
      });
    });
    await page.goto(`${prefix}/company/`);
    const company = page.locator('main section').filter({ has: page.locator('a[href*="source=company&"]') });
    await expect(company.locator(`a[href="${prefix}/works/"]`)).toBeVisible();
    await page.locator(`nav[aria-labelledby="company-links"] a[href="${path}"]`).click();
    await expect(page).toHaveURL(path);
    await expect(page.locator('main form')).toHaveCount(DOCUMENT_REQUEST_FORM_VISIBLE ? 1 : 0);
    await expect(page.locator('main a[href*="source=materials"]')).toHaveAttribute('href', `/contact/chat/?source=materials&locale=${locale}`);

    const [preview] = await Promise.all([
      page.waitForEvent('popup'),
      page.locator('main a[data-company-material="slides"]').click(),
    ]);
    await expect(preview).toHaveURL(SLIDES);
    await preview.close();
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('main a[data-company-material="pdf"]').click(),
    ]);
    expect(pdf.suggestedFilename()).toBe('cor-company-profile.pdf');
    expect(await pdf.failure()).toBeNull();
    const events = await page.evaluate(() => (window as unknown as { materialEvents: unknown[][] }).materialEvents);
    expect(events).toEqual([['event', 'company_slides_click'], ['event', 'company_pdf_click']]);
    expect(submissions).toEqual([]);
  });

  test.describe(`${locale} JavaScriptを使わない場合`, () => {
    test.use({ javaScriptEnabled: false });
    test('業種ページとフッターから資料へ進み、連絡先を入力せずにPDFを入手できる', async ({ page }) => {
      await page.goto(`${prefix}/industries/manufacturing/`);
      await expect(page.locator(`footer a[href="${path}"]`)).toBeVisible();
      await page.locator(`[data-proposal-cta] a[href="${path}"]`).click();
      await expect(page).toHaveURL(path);
      await expect(page.locator('main form')).toHaveCount(DOCUMENT_REQUEST_FORM_VISIBLE ? 1 : 0);
      await expect(page.locator('main a[data-company-material="slides"]')).toHaveAttribute('href', SLIDES);
      const [pdf] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('main a[download]').click(),
      ]);
      expect(pdf.suggestedFilename()).toBe('cor-company-profile.pdf');
      expect(await pdf.failure()).toBeNull();
    });
  });
}
