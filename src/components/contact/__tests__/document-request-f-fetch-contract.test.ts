import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const source = readFileSync(resolve(__dirname, '../DocumentRequestForm.astro'), 'utf8');
const match = source.match(/<script is:inline data-astro-rerun>([\s\S]*?)<\/script>/);
if (!match) throw new Error('資料請求の inline script が見つからない');
const script = match[1];

const PDF_URL = '/api/contact/document?t=v1.COR-TEST-0001.cor-company-profile-ja.1800000000.sig';

function mount() {
  document.body.innerHTML = `
    <form
      data-document-request
      action="/api/contact/document-request"
      method="post"
      data-msg-success="受け付けました"
      data-msg-duplicate="受け付け済み"
      data-msg-uncertain="不明"
      data-msg-error-name="名前"
      data-msg-error-email="メール"
      data-msg-error-consent="同意"
      data-msg-error-industry="業種"
      data-msg-error-discovery="経路"
      data-msg-error-invalid="入力"
      data-msg-error-storage="保存"
      data-msg-error-rate="回数"
      data-msg-error-delivery="表示できません"
    >
      <input name="name" value="山田太郎" />
      <input name="email" value="taro@example.com" />
      <input name="company" value="例株式会社" />
      <select name="industry"><option value="medical" selected>medical</option></select>
      <input type="checkbox" name="consent" value="yes" checked />
      <input type="hidden" name="locale" value="ja" />
      <input type="hidden" name="formToken" value="${'b'.repeat(32)}" />
      <input name="website" value="" />
      <button type="submit">送信</button>
      <a hidden data-document-download>もう一度</a>
    </form>
    <div id="document-request-result"></div>
  `;
  const gtag = vi.fn();
  (window as unknown as { gtag: unknown }).gtag = gtag;
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const opened: string[] = [];
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    opened.push(this.getAttribute('href') ?? '');
  });
  new Function(script)();
  return { gtag, fetchMock, clickSpy, opened };
}

function submit() {
  (document.querySelector('[data-document-request]') as HTMLFormElement)
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

/** ボットの確認と受付の応答を待つ、つながった promise をすべて進める。 */
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('F取得契約（フロント）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('応答の期限つきの URL を開き、予備のリンクにも同じ URL を入れる', async () => {
    const { fetchMock, opened } = mount();
    fetchMock.mockResolvedValueOnce({ status: 200, json: async () => ({ ok: true, status: 'stored', delivered: false, duplicate: false, receiptId: 'COR-TEST-0001', downloadUrl: PDF_URL }) });
    submit();
    await flush();
    expect(opened).toEqual([PDF_URL]);
    const link = document.querySelector('[data-document-download]') as HTMLAnchorElement;
    expect(link.hidden).toBe(false);
    expect(link.getAttribute('href')).toBe(PDF_URL);
  });

  it.each([
    ['null', null],
    ['なし', undefined],
    ['別の場所', 'https://example.com/api/contact/document?t=x'],
    ['別のパス', '/assets/cor-company-profile.pdf'],
  ])('URL が%sなら何も開かず、受け付けたことと資料を渡せないことを伝える', async (_label, downloadUrl) => {
    const { fetchMock, opened } = mount();
    fetchMock.mockResolvedValueOnce({ status: 200, json: async () => ({ ok: true, status: 'stored', delivered: false, duplicate: false, receiptId: 'COR-TEST-0001', downloadUrl }) });
    submit();
    await flush();
    expect(opened).toEqual([]);
    expect(document.querySelector('#document-request-result')?.textContent).toBe('表示できません COR-TEST-0001');
    expect((document.querySelector('[data-document-download]') as HTMLAnchorElement).hidden).toBe(true);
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
        downloadUrl: PDF_URL,
      }),
    });
    submit();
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
        downloadUrl: PDF_URL,
      }),
    });
    submit();
    await flush();
    expect(clickSpy).toHaveBeenCalled();
    expect(gtag).not.toHaveBeenCalled();
  });
});