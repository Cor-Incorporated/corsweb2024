import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startDocumentPdfFetch } from '../documentRequestPdfFetch';

const source = readFileSync(resolve(__dirname, '../DocumentRequestForm.astro'), 'utf8');
const match = source.match(/<script is:inline>([\s\S]*?)<\/script>/);
if (!match) throw new Error('資料請求の inline script が見つからない');
const script = match[1];

const PDF_URL = '/assets/cor-company-profile.pdf';

function mount() {
  document.body.innerHTML = `
    <form
      data-document-request
      data-pdf-href="${PDF_URL}"
      action="/api/contact/document-request"
      method="post"
      data-msg-success="受け付けました"
      data-msg-duplicate="受け付け済み"
      data-msg-notify-pending="通知待ち"
      data-msg-uncertain="不明"
      data-msg-error-name="名前"
      data-msg-error-email="メール"
      data-msg-error-consent="同意"
      data-msg-error-industry="業種"
      data-msg-error-discovery="経路"
      data-msg-error-invalid="入力"
      data-msg-error-storage="保存"
      data-msg-error-rate="回数"
    >
      <input name="name" value="山田太郎" />
      <input name="email" value="taro@example.com" />
      <input name="company" value="" />
      <select name="industry"><option value="medical" selected>medical</option></select>
      <input type="checkbox" name="consent" value="yes" checked />
      <input type="hidden" name="locale" value="ja" />
      <input type="hidden" name="formToken" value="${'b'.repeat(32)}" />
      <input name="website" value="" />
      <button type="submit">送信</button>
    </form>
    <div id="document-request-result"></div>
  `;
  const gtag = vi.fn();
  (window as unknown as { gtag: unknown }).gtag = gtag;
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  new Function(script)();
  return { gtag, fetchMock, clickSpy };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

describe('F取得契約（フロント）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('startDocumentPdfFetch は click のみで保存完了イベントを送らない', () => {
    const click = vi.fn();
    const anchor = { href: '', download: '', rel: '', click } as unknown as HTMLAnchorElement;
    const doc = {
      createElement: () => anchor,
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    } as unknown as Document;
    expect(startDocumentPdfFetch(PDF_URL, doc)).toBe(true);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('通知 pending でも受付 stored なら PDF 取得を開始し、保存完了は数えない', async () => {
    const { gtag, fetchMock, clickSpy } = mount();
    fetchMock.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        ok: true,
        status: 'stored',
        delivered: false,
        duplicate: false,
        notification: 'pending',
        receiptId: 'COR-TEST-0001',
      }),
    });
    (document.querySelector('[data-document-request]') as HTMLFormElement)
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    expect(clickSpy).toHaveBeenCalled();
    expect(gtag.mock.calls).toEqual([['event', 'document_request_submit_success']]);
    expect(gtag.mock.calls.some((call) => String(call[1]).includes('pdf'))).toBe(false);
  });

  it('重複受付でも PDF 取得は試み、GA4 の受付成功は重複では送らない', async () => {
    const { gtag, fetchMock, clickSpy } = mount();
    fetchMock.mockResolvedValueOnce({
      status: 202,
      json: async () => ({
        ok: true,
        status: 'stored',
        delivered: false,
        duplicate: true,
        notification: 'queued',
        receiptId: 'COR-TEST-0001',
      }),
    });
    (document.querySelector('[data-document-request]') as HTMLFormElement)
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    expect(clickSpy).toHaveBeenCalled();
    expect(gtag).not.toHaveBeenCalled();
  });
});