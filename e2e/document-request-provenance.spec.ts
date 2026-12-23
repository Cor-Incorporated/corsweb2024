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
