// model が返した JSON の文字列の中の、二重に escape された改行を本物の改行に戻す。
//
// model が文字列の中の改行を `\\n`（JSON の上でバックスラッシュ 2 つ + n）と書くと、JSON.parse の後に
// 「バックスラッシュ + n」の 2 字が文字列として残り、画面にそのまま出る。model の出し方は指示だけでは
// 止められないので、parse の後に Worker の側で受け止める。
//
// 戻す物は次の 2 つだけ。
//   - `\r\n`（4 字）→ 改行 1 つ
//   - `\n`（2 字）  → 改行 1 つ
// 戻さない物:
//   - 直前がバックスラッシュの `\n`（`\\n`）。すでに escape された字面として残す。
//   - `\t`・単独の `\r`。`\times`・`\rightarrow` のような綴りと取り違える害の方が、戻す利益より重い。
// 既知の取りこぼし: `C:\new` や `\neq` のように、バックスラッシュの直後が n の綴りは改行に変わる。
// 受付の返事の知識（company-knowledge.ts・公開知識の一覧）にバックスラッシュは無く、受付の返事に path や
// 数式は出ない前提で、この害を受け入れる。
//
// 直す対象は model が書いた文だけ（reply・summary・structuredLead の値）。客が打った文・連絡先の欄には使わない。
const ESCAPED_LINE_BREAK = /(?<!\\)\\(?:r\\n|n)/g;

export function restoreEscapedLineBreaks(text: string): string {
  return text.replace(ESCAPED_LINE_BREAK, '\n');
}

/**
 * model の structuredLead の、文字列の値だけを戻した写しを返す（元の object は変えない）。
 * object でない値は、そのまま返して、後ろの normalizeStructuredLead に捨てさせる。
 */
export function restoreEscapedLineBreaksInValues(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, typeof value === 'string' ? restoreEscapedLineBreaks(value) : value]),
  );
}
