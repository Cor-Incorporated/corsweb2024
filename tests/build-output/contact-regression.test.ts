// Issue #323 B-1〜B-3: ビルド済み dist に対する /contact の回帰ガード（設定: vitest.dist.config.ts）。
// `npm run build` の後に `npm run test:dist` で実行する（CI: .github/workflows/ci.yml の verify ジョブ）。
// 判定基準は src/config/contact-guards.ts に一本化している（#322 の合成監視と共有）。
// このファイルには「dist をどう読むか」と「実物に対して判定が空振りしないこと」だけを書く。
//
// HTML の解析とランチャー初期化スクリプトの実行には jsdom を使う。jsdom は既定で iframe・外部
// スクリプトなどのサブリソースを読み込まないため、テスト中にネットワークへは出ない。
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';
import { JSDOM, VirtualConsole } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  CLOUDIA_CHAT_PATH,
  CLOUDIA_CHAT_PLACEHOLDER_TITLES,
  CLOUDIA_SPA_ROOT_ID,
  CONTACT_PAGE_PATHS,
  LAUNCHER_FALLBACK_LINK_SELECTOR,
  PRIVACY_PAGE_PATHS,
  findCalendarCopyMismatches,
  findContactSelfLoops,
  findLauncherFallbackSelfLinks,
  findPhoneInquiryLeads,
  findPhoneInquiryPhrases,
  findPhoneLeads,
  hasCalendarEmbed,
  inspectCloudiaChatDocument,
  isCloudiaChatHtmlServed,
  isContactPagePath,
} from '../../src/config/contact-guards';
import {
  CLOUDIA_UNAVAILABLE_COPY,
  CLOUDIA_UNAVAILABLE_PHONE_VISIBLE,
  UNAVAILABLE_LOCALES,
} from '../../src/components/contact/chat/cloudiaUnavailableCopy';
import { buildUnavailableNotice } from '../../src/components/contact/chat/cloudiaUnavailableNotice';
import { PHONE_INQUIRY_ACCIDENTS } from '../fixtures/phone-inquiry-accidents';
import { getLocalizedUrl } from '../../src/utils/i18n';

// 反証の実測では、壊した dist の複製を CONTACT_GUARD_DIST_DIR で渡す（既定は ./dist）。
const DIST_DIR = path.resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');
// その dist を作ったビルドの条件（ci.yml が渡す）。'0' = カレンダーなし、'1' = カレンダーあり（ダミー ID）。
// 未設定（ローカル実行）なら状態は検査しない。'0' / '1' 以外はここで落とす。
const EXPECT_CALENDAR = z
  .enum(['0', '1'])
  .optional()
  .parse(process.env.CONTACT_GUARD_EXPECT_CALENDAR || undefined);
const LOCALES = Object.keys(CONTACT_PAGE_PATHS) as ReadonlyArray<keyof typeof CONTACT_PAGE_PATHS>;
// 注入テストで使う架空のカレンダー埋め込み（カレンダーなしの dist で「ある状態」を作るとき用）。
const CALENDAR_IFRAME_FIXTURE =
  '<iframe src="https://calendar.google.com/calendar/embed?src=fixture%40example.invalid"></iframe>';

type DistPage = { readonly document: Document; readonly pageUrl: URL };
type LauncherRun = { readonly document: Document; readonly errors: readonly string[] };

function loadDistPage(urlPath: string): DistPage {
  const file = path.join(DIST_DIR, ...urlPath.split('/').filter(Boolean), 'index.html');
  if (!existsSync(file)) {
    throw new Error(`${file} が無い。先に npm run build を実行すること（dist=${DIST_DIR}）`);
  }
  const document: Document = new JSDOM(readFileSync(file, 'utf8')).window.document;
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
  if (!canonical) {
    throw new Error(`${urlPath}: canonical が無く、ページ URL を決められない`);
  }
  const pageUrl = new URL(canonical);
  if (pageUrl.pathname !== urlPath) {
    throw new Error(`${urlPath}: canonical のパスが一致しない（observed ${pageUrl.pathname}）`);
  }
  return { document, pageUrl };
}

function extractLauncher(page: DistPage): { readonly asideHtml: string; readonly script: string } {
  const aside = page.document.getElementById('cloudia-launcher');
  const scripts = Array.from(page.document.querySelectorAll('script:not([src])'), (script) => script.textContent ?? '')
    .filter((text) => text.includes('cloudia-launcher-fallback'));
  if (!aside || scripts.length !== 1) {
    throw new Error(
      `${page.pageUrl.pathname}: ランチャーを特定できない（aside=${Boolean(aside)}, 初期化スクリプト=${scripts.length} 本）`
    );
  }
  return { asideHtml: aside.outerHTML, script: scripts[0] };
}

// CloudiaLauncher の初期化スクリプトを、指定した URL のページとして実際に動かす。
// scriptRuns: ViewTransitions はランチャーの無いページ（/contact/chat/ のプレースホルダ）を経て戻ると、
// このスクリプトをもう一度実行する。その状態を再現するときは 2 を渡す。
function runLauncher(
  page: DistPage,
  url: URL,
  scriptRuns = 1,
  beforeScripts?: (window: JSDOM['window']) => void
): LauncherRun {
  const { asideHtml, script } = extractLauncher(page);
  const errors: string[] = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error: Error) => errors.push(error.message));
  const dom = new JSDOM(`<!doctype html><html><body>${asideHtml}</body></html>`, {
    url: url.href,
    runScripts: 'outside-only',
    virtualConsole,
  });
  beforeScripts?.(dom.window);
  for (let run = 0; run < scriptRuns; run += 1) dom.window.eval(script);
  dom.window.document.dispatchEvent(new dom.window.Event('astro:page-load'));
  return { document: dom.window.document, errors };
}

// 開いている間はフォールバックの待ち（8 秒）と iframe の確認（250ms ごと）のタイマーが動くので、
// 開いたテストは最後に window を閉じてタイマーを止める。
function clickLauncherButton(run: LauncherRun): HTMLElement {
  const button = run.document.getElementById('cloudia-launcher-open');
  if (!button) throw new Error('#cloudia-launcher-open が無い');
  button.click();
  return button;
}

function closeLauncherRun(run: LauncherRun): void {
  run.document.defaultView?.close();
}

// ランチャーが「受け付けられない」と分かった後の DOM を作る。jsdom では iframe の中身が読み込まれないので、
// 初期化スクリプト自身の守り（逃げ道の link が今のページを指すときは link を消し、終わりの文に替える）を通して、
// data-unavailable-message の文を差し込ませる。
function runLauncherUnavailable(page: DistPage): LauncherRun {
  const link = page.document.querySelector(LAUNCHER_FALLBACK_LINK_SELECTOR);
  if (!link) throw new Error(`${page.pageUrl.pathname}: ランチャーの逃げ道の link が無い`);
  return runLauncher(page, new URL(link.getAttribute('href') ?? '', page.pageUrl));
}

function shownFallbackMessage(run: LauncherRun): string | undefined {
  return run.document.querySelector('#cloudia-launcher-fallback [data-cloudia-fallback-message]')?.textContent?.trim();
}

// /contact/chat/ の代わりのページの文を locale の query で替える script を、build の出力の上で、指定した query で動かす。
// beforeScripts: 反証で、script が読む data 属性を壊してから動かすとき。
function runUnavailablePage(search: string, beforeScripts?: (document: Document) => void): LauncherRun {
  const page = loadDistPage(CLOUDIA_CHAT_PATH);
  const scripts = Array.from(page.document.querySelectorAll('script:not([src])'), (script) => script.textContent ?? '')
    .filter((text) => text.includes('data-cloudia-unavailable-page'));
  if (scripts.length !== 1) {
    throw new Error(`${CLOUDIA_CHAT_PATH}: 言語を替える script を特定できない（${scripts.length} 本）`);
  }
  beforeScripts?.(page.document);
  const errors: string[] = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error: Error) => errors.push(error.message));
  const dom = new JSDOM(`<!doctype html>${page.document.documentElement.outerHTML}`, {
    url: new URL(`${CLOUDIA_CHAT_PATH}${search}`, page.pageUrl).href,
    runScripts: 'outside-only',
    virtualConsole,
  });
  dom.window.eval(scripts[0]);
  return { document: dom.window.document, errors };
}

function unavailablePageText(run: LauncherRun) {
  const page = run.document.querySelector('[data-cloudia-unavailable-page]');
  return {
    lang: run.document.documentElement.lang,
    title: run.document.title,
    heading: page?.querySelector('h1')?.textContent ?? null,
    message: page?.querySelector('[data-cloudia-unavailable-message]')?.textContent ?? null,
  };
}

function lastMain(document: Document): Element {
  const mains = Array.from(document.querySelectorAll('main'));
  if (mains.length === 0) throw new Error('<main> が無い');
  return mains[mains.length - 1];
}

describe('B-1 5 言語の /contact に電話導線が無い（語レベル）', () => {
  it.each(LOCALES)('%s', (locale) => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    expect(findPhoneLeads(document)).toEqual([]);
  });
});

// スクリプトが表示する文言は実行後の DOM で見る（ADR-0021 §1）。CloudiaLauncher は、Cloudia が受け付けられないと
// 分かったときの文言を data-unavailable-message から差し込む。静的な照合では data-* は対象外なので、ここで見る。
describe('B-1 5 言語の /contact: ランチャー実行後に表示される文言にも電話導線が無い', () => {
  it.each(LOCALES)('%s', (locale) => {
    const page = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    const run = runLauncher(page, page.pageUrl);
    expect(run.errors).toEqual([]);
    expect(findPhoneLeads(run.document)).toEqual([]);
    // ボタンを押した後に差し込まれる文言（data-label-close）も見る。
    clickLauncherButton(run);
    expect(findPhoneLeads(run.document)).toEqual([]);
    closeLauncherRun(run);
    // 受け付けられないと分かったときに差し込む文言（data-unavailable-message）も、差し込んだ後の DOM で見る。
    const unavailable = runLauncherUnavailable(page);
    expect(unavailable.errors).toEqual([]);
    expect(shownFallbackMessage(unavailable)).toBe(
      unavailable.document.getElementById('cloudia-launcher')?.getAttribute('data-unavailable-message')
    );
    expect(findPhoneLeads(unavailable.document)).toEqual([]);
  });
});

// e2e（e2e/contact-cloudia.spec.ts）は CI で走らないので、開閉の文言と言語は dist の実物でも固定する。
describe('ランチャーのボタンは開いている間「閉じる」の文言になり、押すと閉じる（5 言語）', () => {
  const enLabels = (() => {
    const run = runLauncher(loadDistPage(CONTACT_PAGE_PATHS.en), loadDistPage(CONTACT_PAGE_PATHS.en).pageUrl);
    const button = run.document.getElementById('cloudia-launcher-open');
    return { open: button?.getAttribute('data-label-open'), close: button?.getAttribute('data-label-close') };
  })();

  it.each(LOCALES)('%s', (locale) => {
    const page = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    const run = runLauncher(page, page.pageUrl);
    const button = run.document.getElementById('cloudia-launcher-open');
    const labelOpen = button?.getAttribute('data-label-open');
    const labelClose = button?.getAttribute('data-label-close');
    const xLabel = run.document.getElementById('cloudia-launcher-close')?.getAttribute('aria-label');
    expect(run.errors).toEqual([]);
    expect(labelOpen).toBeTruthy();
    expect(labelClose).toBeTruthy();
    // × ボタンと同じ名前だと、読み上げで 2 つの「閉じる」が並ぶ。
    expect(labelClose).not.toBe(xLabel);
    if (locale !== 'en') {
      // 以前は ja 以外がすべて英語だった。
      expect(labelOpen).not.toBe(enLabels.open);
      expect(labelClose).not.toBe(enLabels.close);
    }

    expect(button?.textContent?.trim()).toBe(labelOpen);
    clickLauncherButton(run);
    expect(button?.getAttribute('aria-expanded')).toBe('true');
    expect(button?.textContent?.trim()).toBe(labelClose);
    clickLauncherButton(run);
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect(button?.textContent?.trim()).toBe(labelOpen);
    closeLauncherRun(run);
  });

  it('ja の旧URLのチャットリンクが表示言語と一致する', () => {
    const locale = 'ja';
    const english = loadDistPage(CONTACT_PAGE_PATHS.en).document.querySelector('[data-legacy-chat-link]');
    const link = loadDistPage(CONTACT_PAGE_PATHS[locale]).document.querySelector('[data-legacy-chat-link]');
    expect(link?.textContent?.trim()).toBeTruthy();
    expect(link?.textContent?.trim()).not.toBe(english?.textContent?.trim());
    expect(link?.getAttribute('href')).toBe(`/contact/chat/?source=contact-legacy&locale=${locale}`);
  });

  // ランチャーの無いページを経て戻ると、スクリプトがもう一度実行される。開閉を 2 回束縛すると、
  // 2 つの受け手の opened がずれる（Escape は最後の受け手にしか届かない）。いまは最後の受け手が
  // 勝つので見た目は合うが、内部の状態がずれたまま残る。見た目では分からないので、束縛の数を数える。
  // /contact では 1 回目の初期化がフォールバックのリンクを消すので、2 回目は早く抜けて二重にならない。
  // 二重になるのは /contact 以外のページなので、トップで確かめる。
  it('スクリプトが 2 回実行されても、ボタンの開閉は 1 回だけ束縛する（トップ）', () => {
    const page = loadDistPage('/');
    let openButtonClickBindings = 0;
    const run = runLauncher(page, page.pageUrl, 2, (window) => {
      const original = window.EventTarget.prototype.addEventListener;
      window.EventTarget.prototype.addEventListener = function (
        this: EventTarget,
        ...args: Parameters<EventTarget['addEventListener']>
      ) {
        if (args[0] === 'click' && (this as Element).id === 'cloudia-launcher-open') openButtonClickBindings += 1;
        return original.apply(this, args);
      };
    });
    expect(run.errors).toEqual([]);
    expect(openButtonClickBindings).toBe(1);

    const panel = run.document.getElementById('cloudia-launcher-panel');
    clickLauncherButton(run);
    expect(panel?.getAttribute('aria-hidden')).toBe('false');
    run.document.dispatchEvent(new run.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel?.getAttribute('aria-hidden')).toBe('true');
    const button = clickLauncherButton(run);
    expect(panel?.getAttribute('aria-hidden')).toBe('false');
    expect(button.textContent?.trim()).toBe(button.getAttribute('data-label-close'));
    closeLauncherRun(run);
  });
});

// /privacy は収集項目として「電話番号」が正当に載るため、語ではなく句・番号・tel: で判定する（#323 背景 1 の事故現場）。
describe('B-1 5 言語の /privacy に「電話で受け付ける」旨・電話番号・tel: が無い（#323 背景 1）', () => {
  it.each(LOCALES)('%s', (locale) => {
    const { document } = loadDistPage(PRIVACY_PAGE_PATHS[locale]);
    expect(findPhoneInquiryLeads(document)).toEqual([]);
  });
});

describe('B-2 カレンダーは会社概要にのみ表示される', () => {
  it.each(LOCALES)('%s: 旧問い合わせ案内にカレンダーや時間帯の案内を表示しない', (locale) => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    expect(document.getElementById('contact-calendar')).toBeNull();
    expect(hasCalendarEmbed(document)).toBe(false);
    expect(findCalendarCopyMismatches(document)).toEqual([]);
  });
});

// 無設定時は会社概要からもカレンダーと見出しを除き、カレンダーありのビルドでは
// 旧URLの遷移先となる区画の中に見出しと Google カレンダーが揃うことを確認する。
describe.runIf(EXPECT_CALENDAR !== undefined)('ビルド条件どおりの会社概要カレンダー', () => {
  it.each(LOCALES)('%s', (locale) => {
    const { document } = loadDistPage(getLocalizedUrl('/company/', locale));
    const section = document.getElementById('contact-calendar');
    if (EXPECT_CALENDAR === '0') {
      expect(section).toBeNull();
      expect(hasCalendarEmbed(document)).toBe(false);
    } else {
      expect(section?.querySelector('h2')?.textContent?.trim()).toBeTruthy();
      expect(section && hasCalendarEmbed(section)).toBe(true);
    }
  });
});

// /contact/chat/ の代わりのページで電話を書いてよいのは、data-contact-alternatives の塊の中だけ（ADR-0025 の 2026-12-22 の改訂）。
// ランチャーの無いページなので、静的な HTML が表示される文と同じ。
describe('B-1 /contact/chat/ の代わりのページは、連絡先の塊の外に電話導線が無い', () => {
  it('プレースホルダページ', () => {
    const { document } = loadDistPage(CLOUDIA_CHAT_PATH);
    expect(findPhoneLeads(document)).toEqual([]);
  });
});

// 浮きボタンの逃げ道は locale の query を付けて代わりのページを開く。静的な build では query を読めないので、
// ページの script が文を替える。替えた後の DOM で、言語ごとの文と電話の導線の無さを見る。
describe('/contact/chat/ の代わりのページは、locale の query の言語で終わりの文を出す', () => {
  const others = UNAVAILABLE_LOCALES.filter((locale) => locale !== 'ja');

  it.each(others)('%s', (locale) => {
    const run = runUnavailablePage(`?source=industry-medical&locale=${locale}`);
    expect(run.errors).toEqual([]);
    const message = CLOUDIA_UNAVAILABLE_COPY[locale].unavailable;
    const heading = locale === 'en' ? CLOUDIA_CHAT_PLACEHOLDER_TITLES.en : null;
    expect(unavailablePageText(run)).toEqual({ lang: locale, title: heading ?? message, heading, message });
    expect(findPhoneLeads(run.document)).toEqual([]);
  });

  it('埋めた文は ja 以外の公開言語で、電話の欄を持たない（連絡先は ContactAlternatives の塊に置く）', () => {
    const page = loadDistPage(CLOUDIA_CHAT_PATH).document.querySelector('[data-cloudia-unavailable-page]');
    const copies = JSON.parse(page?.getAttribute('data-unavailable-copies') ?? '{}') as Record<string, object>;
    expect(Object.keys(copies).sort()).toEqual([...others].sort());
    for (const copy of Object.values(copies)) expect(Object.keys(copy).sort()).toEqual(['message', 'title']);
  });

  // 今の埋める文は build の時の定数だが、後で値の出どころが変わっても、文は文字として入る（要素にならない）ことを守る。
  it('埋めた文に HTML の形が入っても、要素にならず文字のまま出る', () => {
    const markup = '<img src="x" data-injected><b data-injected>x</b>';
    const run = runUnavailablePage('?locale=en', (document) => {
      const page = document.querySelector('[data-cloudia-unavailable-page]');
      const copies = JSON.parse(page?.getAttribute('data-unavailable-copies') ?? '{}') as Record<string, { message: string }>;
      copies.en = { ...copies.en, message: `${copies.en.message}${markup}` };
      page?.setAttribute('data-unavailable-copies', JSON.stringify(copies));
    });
    expect(run.errors).toEqual([]);
    const page = run.document.querySelector('[data-cloudia-unavailable-page]');
    expect(page?.querySelectorAll('[data-injected]').length).toBe(0);
    expect(page?.querySelector('[data-cloudia-unavailable-message]')?.textContent).toBe(
      `${CLOUDIA_UNAVAILABLE_COPY.en.unavailable}${markup}`
    );
  });

  it.each([
    '',
    '?locale=ja',
    '?locale=fr',
    '?locale=EN',
    '?locale=en&locale=zh',
    '?locale=__proto__',
    '?locale=constructor',
    `?locale=${encodeURIComponent('zh"><script>alert(1)</script>')}`,
  ])('%j は ja のまま', (search) => {
    const run = runUnavailablePage(search);
    expect(run.errors).toEqual([]);
    expect(unavailablePageText(run)).toEqual({
      lang: 'ja',
      title: CLOUDIA_CHAT_PLACEHOLDER_TITLES.ja,
      heading: CLOUDIA_CHAT_PLACEHOLDER_TITLES.ja,
      message: CLOUDIA_UNAVAILABLE_COPY.ja.unavailable,
    });
  });
});

// 障害のときに「連絡の手段が 1 つも無い」に戻らないことを、build の出力と、script を動かした後の DOM で見る。
describe('AI チャットが使えないとき、メール・LINE・電話が出る（ADR-0025 の 2026-12-22 の改訂）', () => {
  const hrefs = (root: ParentNode) => Array.from(root.querySelectorAll('a[href]'), (link) => link.getAttribute('href'));
  const expected = {
    ja: ['mailto:company@cor-jp.com', '/line/', 'tel:+815017929351'],
    en: ['mailto:company@cor-jp.com', '/en/line/', 'tel:+815017929351'],
  } as const;

  it.each(LOCALES)('%s: /contact/chat/ の代わりのページは、その言語の塊だけを見せる', (locale) => {
    const run = runUnavailablePage(`?locale=${locale}`);
    const lists = Array.from(run.document.querySelectorAll('[data-cloudia-unavailable-page] > [data-contact-alternatives]'));
    const shown = lists.filter((list) => !list.hasAttribute('hidden'));
    expect(run.errors).toEqual([]);
    expect(lists).toHaveLength(LOCALES.length);
    expect(shown.map((list) => list.getAttribute('data-contact-alternatives'))).toEqual([locale]);
    expect(hrefs(shown[0])).toEqual(expected[locale]);
  });

  it.each(LOCALES)('%s: 浮きボタンの枠は、障害と分かってから電話を足す', (locale) => {
    const page = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    const before = runLauncher(page, page.pageUrl).document.querySelector('#cloudia-launcher-fallback [data-contact-alternatives]');
    expect(before && hrefs(before)).toEqual(expected[locale].slice(0, 2));
    const after = runLauncherUnavailable(page).document.querySelector('#cloudia-launcher-fallback [data-contact-alternatives]');
    expect(after && hrefs(after)).toEqual(expected[locale]);
  });

  it.each(LOCALES)('%s: JavaScript が無いとき、/contact の noscript に同じ連絡先がある', (locale) => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    const list = document.querySelector('noscript [data-contact-alternatives]');
    expect(list && hrefs(list)).toEqual(expected[locale]);
  });
});

describe('B-3 /contact/chat/ の <main> から /contact/ へ送り返さない', () => {
  it('プレースホルダページ', () => {
    const { document, pageUrl } = loadDistPage(CLOUDIA_CHAT_PATH);
    expect(document.querySelectorAll('main').length).toBeGreaterThan(0);
    expect(findContactSelfLoops(document, pageUrl)).toEqual([]);
    expect(document.querySelectorAll('body a[href*="/contact"], form, #cloudia-launcher')).toHaveLength(0);
    expect(document.querySelector('main [data-cloudia-nojs-en]')?.textContent).toContain(CLOUDIA_UNAVAILABLE_COPY.en.javascript);
    expect(document.querySelector('main')?.textContent).toContain(CLOUDIA_UNAVAILABLE_COPY.ja.javascript);
  });
});

// 枠の中だけ開けないときの逃げ道は、単独の /contact/chat/（embed なし）。/contact へ戻すと、/contact の主ボタンも
// 同じチャットを開くので、Cloudia 自体が配られないときに同じ所を回る（#323 背景 2・3）。
describe('B-3 ランチャーのフォールバックは /contact へ戻さず、単独のチャットを指す', () => {
  // ViewTransitions 後の /contact（末尾スラッシュ無し）と /contact/index.html も同じページとして扱う。
  const cases = LOCALES.flatMap((locale) => {
    const canonicalPath = CONTACT_PAGE_PATHS[locale];
    return [canonicalPath, canonicalPath.slice(0, -1), `${canonicalPath}index.html`].map(
      (visitedPath) => [locale, visitedPath] as const
    );
  });

  it.each(cases)('%s（%s で表示）', (locale, visitedPath) => {
    const page = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    const visitedUrl = new URL(visitedPath, page.pageUrl);
    const run = runLauncher(page, visitedUrl);
    expect(run.errors).toEqual([]);
    expect(findLauncherFallbackSelfLinks(run.document, visitedUrl)).toEqual([]);
    const links = Array.from(run.document.querySelectorAll(LAUNCHER_FALLBACK_LINK_SELECTOR));
    expect(links).toHaveLength(1);
    const target = new URL(links[0].getAttribute('href') ?? '', page.pageUrl);
    expect(target.pathname).toBe(CLOUDIA_CHAT_PATH);
    expect(isContactPagePath(target.pathname)).toBe(false);
    expect(target.searchParams.get('locale')).toBe(locale);
    expect(target.searchParams.get('embed')).toBeNull();
  });

  // 陽性対照: 別ページでも逃げ道は 1 本だけ在り、単独のチャットを指す（判定が常に空でないこと）。
  it.each(['/', '/en/'])('別ページ %s でもフォールバックは単独のチャットを指す', (homePath) => {
    const page = loadDistPage(homePath);
    const run = runLauncher(page, page.pageUrl);
    const links = Array.from(run.document.querySelectorAll(LAUNCHER_FALLBACK_LINK_SELECTOR));
    expect(run.errors).toEqual([]);
    expect(links).toHaveLength(1);
    const target = new URL(links[0].getAttribute('href') ?? '', page.pageUrl);
    expect(target.pathname).toBe(CLOUDIA_CHAT_PATH);
    expect(isContactPagePath(target.pathname)).toBe(false);
    expect(findLauncherFallbackSelfLinks(run.document, page.pageUrl)).toEqual([]);
  });
});

// F2: dist の実物に既知の事故入力を注入し、判定が赤になることを毎回確かめる。
// ページ構造が変わって判定が空振りし始めたら（素通り）、ここが先に落ちる。
// 件数を数える注入テストは「注入前との差分」で判定する。dist がすでに壊れているときは本体の
// B-1〜B-3 だけが落ち、ここは巻き添えで落ちない（失敗の報告先を 1 か所に保つ）。
describe('反証: dist の実物へ事故を注入すると検出する', () => {
  it('en の /contact に「phone」が出る', () => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS.en);
    lastMain(document).insertAdjacentHTML('beforeend', '<p>You can also reach us by phone.</p>');
    expect(findPhoneLeads(document).map((finding) => finding.match)).toContain('phone');
  });

  it.each(LOCALES)('%s の /privacy に削除済みの「電話でも受け付ける」文言が戻る（#323 背景 1）', (locale) => {
    const { document } = loadDistPage(PRIVACY_PAGE_PATHS[locale]);
    const before = findPhoneInquiryPhrases(document).length;
    lastMain(document).insertAdjacentHTML('beforeend', `<p>${PHONE_INQUIRY_ACCIDENTS[locale].privacy}</p>`);
    expect(findPhoneInquiryPhrases(document).length).toBeGreaterThan(before);
  });

  // #331 再レビュー MEDIUM-1: 「チャットが落ちたら電話を案内する」は #323 の回帰として最も起きやすい形。
  // 静的な照合では読めない（data-* は対象外）が、ランチャー実行後の DOM で検出する。
  it('/contact のランチャーの data-unavailable-message に電話の案内が入る（受け付けられないときに表示される）', () => {
    const page = loadDistPage(CONTACT_PAGE_PATHS.ja);
    page.document
      .getElementById('cloudia-launcher')
      ?.setAttribute('data-unavailable-message', 'お急ぎの方はお電話（092-000-0000）でご連絡ください');
    expect(findPhoneLeads(page.document)).toEqual([]);
    expect(findPhoneLeads(runLauncher(page, page.pageUrl).document)).toEqual([]);
    const kinds = findPhoneLeads(runLauncherUnavailable(page).document).map((finding) => finding.kind);
    expect(kinds).toEqual(expect.arrayContaining(['text', 'number']));
  });

  // ボタンを押した後にだけ表示される文言（data-label-close）も、押した後の DOM で検出する。
  it('ランチャーのボタンの「閉じる」の文言に電話の案内が入る（押した後に表示される）', () => {
    const page = loadDistPage(CONTACT_PAGE_PATHS.ja);
    page.document
      .getElementById('cloudia-launcher-open')
      ?.setAttribute('data-label-close', '閉じる（お急ぎはお電話 092-000-0000）');
    const run = runLauncher(page, page.pageUrl);
    expect(findPhoneLeads(run.document)).toEqual([]);
    clickLauncherButton(run);
    expect(findPhoneLeads(run.document).map((finding) => finding.kind)).toEqual(
      expect.arrayContaining(['text', 'number'])
    );
    closeLauncherRun(run);
  });

  it('ja の /privacy に語を伴わない番号（TEL 092-000-0000）が出る', () => {
    const { document } = loadDistPage(PRIVACY_PAGE_PATHS.ja);
    const before = findPhoneInquiryLeads(document).length;
    lastMain(document).insertAdjacentHTML('beforeend', '<p>お問合せ窓口 TEL 092-000-0000</p>');
    const after = findPhoneInquiryLeads(document);
    expect(after).toHaveLength(before + 1);
    expect(after.map((finding) => finding.kind)).toContain('number');
  });

  // 代わりのページが電話の行を出したときと同じ形（文は定数を true にしたときの組み立て。番号は架空）を足すと検出する。
  it('/contact/chat/ の代わりのページに、電話の行（定数を true にしたときの組み立て）が出る', () => {
    const { document } = loadDistPage(CLOUDIA_CHAT_PATH);
    const notice = buildUnavailableNotice({
      kind: 'unavailable',
      locale: 'ja',
      phoneVisible: true,
      phone: { display: '000-0000-0000', href: 'tel:+810000000000' },
    });
    if (!notice.phone) throw new Error('電話の行が組み立てられない（番号の形を見直す）');
    lastMain(document).insertAdjacentHTML(
      'beforeend',
      `<p data-cloudia-unavailable-phone>${notice.phone.lead}<br />${notice.phone.label}: <a href="${notice.phone.href}">${notice.phone.display}</a></p>`
    );
    expect(findPhoneLeads(document).map((finding) => finding.kind)).toEqual(
      expect.arrayContaining(['text', 'tel-link'])
    );
  });

  // 静的な照合は data 属性を読まない。言語を替えた後の DOM で検出する。
  it('/contact/chat/ の代わりのページの en の文に電話の案内が入る（locale=en で表示される）', () => {
    const inject = (document: Document) => {
      const page = document.querySelector('[data-cloudia-unavailable-page]');
      const copies = JSON.parse(page?.getAttribute('data-unavailable-copies') ?? '{}') as Record<string, { message: string }>;
      copies.en = { ...copies.en, message: `${copies.en.message} You can also reach us by phone.` };
      page?.setAttribute('data-unavailable-copies', JSON.stringify(copies));
    };
    const injected = loadDistPage(CLOUDIA_CHAT_PATH).document;
    inject(injected);
    expect(findPhoneLeads(injected)).toEqual([]);
    const run = runUnavailablePage('?locale=en', inject);
    expect(findPhoneLeads(run.document).map((finding) => finding.match)).toContain('phone');
  });

  it('en の /contact に tel: リンクが戻る', () => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS.en);
    lastMain(document).insertAdjacentHTML('beforeend', '<a href="tel:+810000000000">0000</a>');
    expect(findPhoneLeads(document).map((finding) => finding.kind)).toContain('tel-link');
  });

  // 語を伴わず番号だけが出る回帰（番号は架空）。
  it.each([
    ['ja', '092-000-0000'],
    ['en', '+81 92-000-0000'],
  ] as const)('%s の /contact に電話番号だけ（%s）が出る', (locale, number) => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    lastMain(document).insertAdjacentHTML('beforeend', `<p>${number}</p>`);
    expect(findPhoneLeads(document).map((finding) => finding.kind)).toContain('number');
  });

  // 陽性対照: 法令で番号を表示する特商法ページ（B-1 の対象外）では、サイト自身が出している
  // 表記（国内表記・+81 表記）を番号として検出できる。表記が変わって空振りし始めたらここが落ちる。
  it.each(['/legal/tokushoho/', '/en/legal/tokushoho/'])('特商法ページ %s の番号を検出できる', (legalPath) => {
    const { document } = loadDistPage(legalPath);
    expect(findPhoneLeads(document).map((finding) => finding.kind)).toContain('number');
  });

  it('format-detection の meta を足しても誤検出しない', () => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS.ja);
    const before = findPhoneLeads(document);
    document.head.insertAdjacentHTML('beforeend', '<meta name="format-detection" content="telephone=no">');
    expect(findPhoneLeads(document)).toEqual(before);
  });

  it.each(LOCALES)('%s: カレンダーが無いのに時間帯を断言する（#323 背景 4）', (locale) => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    lastMain(document).insertAdjacentHTML('beforeend',
      '<details><summary>所在地・打ち合わせ可能な時間を見る</summary></details>');
    expect(findCalendarCopyMismatches(document).map((finding) => finding.kind)).toEqual([
      'claim-without-calendar',
    ]);
  });

  // 旧ページにカレンダーを戻す事故を模擬する。
  it.each(LOCALES)('%s: カレンダーがあるのに見出しが時間帯を案内しない（calendar-without-claim）', (locale) => {
    const { document } = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    lastMain(document).insertAdjacentHTML('beforeend',
      `<details><summary>所在地を見る</summary>${CALENDAR_IFRAME_FIXTURE}</details>`);
    expect(findCalendarCopyMismatches(document).map((finding) => finding.kind)).toEqual([
      'calendar-without-claim',
    ]);
  });

  it.each(['/contact/', '../'])('/contact/chat/ の <main> に %s へのリンクが入る（#323 背景 2）', (href) => {
    const { document, pageUrl } = loadDistPage(CLOUDIA_CHAT_PATH);
    const before = findContactSelfLoops(document, pageUrl).length;
    lastMain(document).insertAdjacentHTML('beforeend', `<a href="${href}">お問い合わせページへ戻る</a>`);
    expect(findContactSelfLoops(document, pageUrl)).toHaveLength(before + 1);
  });

  it.each(LOCALES)('%s: 逃げ道が /contact へ戻ると自己リンクとして検出し、初期化スクリプトが終わりの文に替える（#323 背景 3）', (locale) => {
    const page = loadDistPage(CONTACT_PAGE_PATHS[locale]);
    expect(findLauncherFallbackSelfLinks(page.document, page.pageUrl)).toEqual([]);
    page.document.querySelector(LAUNCHER_FALLBACK_LINK_SELECTOR)?.setAttribute('href', CONTACT_PAGE_PATHS[locale]);
    expect(findLauncherFallbackSelfLinks(page.document, page.pageUrl)).toHaveLength(1);
    const run = runLauncher(page, page.pageUrl);
    expect(findLauncherFallbackSelfLinks(run.document, page.pageUrl)).toEqual([]);
    expect(shownFallbackMessage(run)).toBe(
      run.document.getElementById('cloudia-launcher')?.getAttribute('data-unavailable-message')
    );
  });
});

describe('C 判定基準 ↔ ビルド出力（#322 の合成監視と共有）', () => {
  it('/contact/chat/ のプレースホルダは「Cloudia 未配信」と判定される', () => {
    const { document, pageUrl } = loadDistPage(CLOUDIA_CHAT_PATH);
    const inspection = inspectCloudiaChatDocument(document, pageUrl);
    expect(inspection).toEqual({
      hasSpaRoot: false,
      entryScriptUrls: [],
      preloadScriptUrls: [],
      placeholderLocales: ['ja'],
    });
    expect(isCloudiaChatHtmlServed(inspection)).toBe(false);
  });

  it('ランチャーの readiness 判定は監視と同じ #root を見ている', () => {
    const { script } = extractLauncher(loadDistPage(CONTACT_PAGE_PATHS.ja));
    expect(script).toMatch(new RegExp(`getElementById\\((["'])${CLOUDIA_SPA_ROOT_ID}\\1\\)`, 'u'));
  });
});
