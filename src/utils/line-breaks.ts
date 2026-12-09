// 文と塊の区切りを、build の時に決める純粋な関数。
// 決まりは docs/design/layout-rules.md の R1。文字は 1 字も変えず、元の文字を切り出すだけ。
// - 日本語・中国語は「。」「！」「？」で文に分ける。括弧の中の句点では分けない。
//   直後の閉じ括弧（」』）)）と脚注の印は前の文に付ける。
// - 日本語は「、」、中国語は「，」「、」の後で塊に分ける。丸括弧・角括弧の中の読点では分けない。
//   5 字以下の出だしは次の塊と続ける。
// - 英語などの題は「, 」「: 」「 — 」の後で塊に分ける。本文を分けるかは呼び出し側が決める。
// - 日本語は、折ると読みにくい語（「約」と数字、「Cor.」と次の字、文末の「？」「！」の直前の 3 字までと閉じかぎ括弧）を
//   nowrap の語として印を付ける（markNoBreak）。描画側が span.lb-nb で包み、折り返しの候補から外す。

export type InlinePart = {
  text: string;
  href?: string;
  external?: boolean;
  /** 途中で折らない語（描画側が span.lb-nb で包む）。文字は変えない。 */
  nowrap?: boolean;
};

/** 読点までの塊。link は塊の途中で切らない。 */
export type InlineClause = InlinePart[];

/** 文。中に塊を持つ。 */
export type InlineSentence = InlineClause[];

const CJK_LOCALES = new Set(['ja']);
const SENTENCE_END = new Set(['。', '！', '？']);
const OPENING = new Set(['（', '(', '「', '『', '【', '〔', '［', '[']);
const CLOSING = new Set(['」', '』', '）', ')']);
const CLOSING_ALL = new Set(['）', ')', '」', '』', '】', '〕', '］', ']']);
/** 塊の区切りを作らない括弧（丸括弧・角括弧）。かぎ括弧は含めない。 */
const SQUARE_PAIRS = new Map([
  ['（', '）'],
  ['(', ')'],
  ['【', '】'],
  ['〔', '〕'],
  ['［', '］'],
  ['[', ']'],
]);
const SQUARE_CLOSING = new Map([...SQUARE_PAIRS].map(([open, close]) => [close, open] as const));

function languageOf(locale: string): string {
  return (locale.toLowerCase().split(/[-_]/)[0] ?? '').trim();
}

export function isCjkLocale(locale: string): boolean {
  return CJK_LOCALES.has(languageOf(locale));
}

/** 文の終わりの直後（閉じ括弧と脚注の印を含む）の位置。括弧の中の句点は文の終わりにしない。 */
function sentenceEnds(text: string, locale: string): number[] {
  if (!isCjkLocale(locale)) return [];
  const ends: number[] = [];
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (SENTENCE_END.has(char) && depth === 0) {
      let end = i + 1;
      while (end < text.length && CLOSING.has(text[end])) end += 1;
      if (text[end] === '※') {
        const noteMarker = text.slice(end).match(/^※[0-9]+/);
        if (noteMarker) end += noteMarker[0].length;
      }
      ends.push(end);
      i = end - 1;
      continue;
    }
    if (OPENING.has(char)) depth += 1;
    else if (CLOSING_ALL.has(char)) depth = Math.max(0, depth - 1);
  }
  return ends;
}

/**
 * 区切りの文字（列）の直後の位置。文末の区切りは塊を作らないので除く。
 * 丸括弧・角括弧の中の読点では塊を作らない（かぎ括弧の中の読点では作る）。
 */
function afterDelimiter(text: string, delimiters: readonly string[], suppressInsideBrackets = true): number[] {
  const ends: number[] = [];
  const openCounts = new Map<string, number>();
  const isSuppressed = (): boolean => [...openCounts.values()].some((count) => count > 0);
  let i = 0;
  while (i < text.length) {
    const delimiter = delimiters.find((candidate) => text.startsWith(candidate, i));
    if (delimiter) {
      const end = i + delimiter.length;
      if (end < text.length && !(suppressInsideBrackets && isSuppressed())) ends.push(end);
      i = end;
      continue;
    }
    const char = text[i];
    const open = SQUARE_CLOSING.get(char);
    if (open) {
      openCounts.set(open, Math.max(0, (openCounts.get(open) ?? 0) - 1));
    } else if (SQUARE_PAIRS.has(char)) {
      openCounts.set(char, (openCounts.get(char) ?? 0) + 1);
    }
    i += 1;
  }
  return ends;
}

/** 5 字以下の出だし（句読点を除いた長さ）は、次の塊と 1 つにする。 */
function mergeShortLead(text: string, ends: number[]): number[] {
  if (ends.length === 0) return ends;
  const first = ends[0];
  const lead = text.slice(0, first).replace(/[、，]$/, '');
  return [...lead].length <= 5 ? ends.slice(1) : ends;
}

function clauseEnds(text: string, locale: string, suppressInsideBrackets = true): number[] {
  const language = languageOf(locale);
  if (language === 'ja') return mergeShortLead(text, afterDelimiter(text, ['、'], suppressInsideBrackets));
  return afterDelimiter(text, [', ', ': ', ' — '], suppressInsideBrackets);
}

function rangesFromEnds(text: string, ends: number[]): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  let start = 0;
  for (const end of ends) {
    if (end > start) ranges.push([start, end]);
    start = end;
  }
  if (start < text.length) ranges.push([start, text.length]);
  return ranges;
}

/** 文に分ける。日本語・中国語以外と空の文字列は分けない（空は 0 個）。 */
export function splitSentences(text: string, locale: string): string[] {
  if (!text) return [];
  if (!isCjkLocale(locale)) return [text];
  return rangesFromEnds(text, sentenceEnds(text, locale)).map(([start, end]) => text.slice(start, end));
}

/** 塊に分ける。日本語・中国語のほか、英語などの題は「, 」「: 」「 — 」の後で分ける。 */
export function splitClauses(text: string, locale: string): string[] {
  if (!text) return [];
  return rangesFromEnds(text, clauseEnds(text, locale)).map(([start, end]) => text.slice(start, end));
}

function totalLength(parts: readonly InlinePart[]): number {
  return parts.reduce((sum, part) => sum + part.text.length, 0);
}

/** parts の [start, end) を切り出す。link の属性はそのまま残す。 */
function sliceParts(parts: readonly InlinePart[], start: number, end: number): InlinePart[] {
  const result: InlinePart[] = [];
  let offset = 0;
  for (const part of parts) {
    const partStart = offset;
    const partEnd = offset + part.text.length;
    offset = partEnd;
    const from = Math.max(start, partStart);
    const to = Math.min(end, partEnd);
    if (from < to) result.push({ ...part, text: part.text.slice(from - partStart, to - partStart) });
  }
  return result;
}

/** link の途中に落ちた区切りは、link の終わりへ寄せる（link の文字を切らない）。 */
function snapCuts(parts: readonly InlinePart[], cuts: readonly number[]): number[] {
  const length = totalLength(parts);
  const linkRanges: Array<[number, number]> = [];
  let offset = 0;
  for (const part of parts) {
    const start = offset;
    offset += part.text.length;
    if (part.href) linkRanges.push([start, offset]);
  }
  const snapped = cuts
    .map((cut) => {
      if (cut <= 0 || cut >= length) return -1;
      const range = linkRanges.find(([start, end]) => start < cut && cut < end);
      return range ? range[1] : cut;
    })
    .filter((cut) => cut > 0 && cut < length);
  return [...new Set(snapped)].sort((a, b) => a - b);
}

function groups(parts: readonly InlinePart[], cuts: readonly number[]): InlinePart[][] {
  const length = totalLength(parts);
  const edges = [0, ...cuts, length];
  const result: InlinePart[][] = [];
  for (let i = 0; i < edges.length - 1; i += 1) {
    const group = sliceParts(parts, edges[i], edges[i + 1]);
    if (group.length > 0) result.push(group);
  }
  return result;
}

/**
 * 文と塊に分ける。日本語・中国語以外の本文は分けない（1 文 1 塊）。
 * link をまたいで数え、link の途中では切らない。
 */
export function groupSentences(parts: readonly InlinePart[], locale: string): InlineSentence[] {
  const clean = parts.filter((part) => part.text.length > 0);
  if (clean.length === 0) return [];
  const text = clean.map((part) => part.text).join('');
  if (!isCjkLocale(locale)) return [[clean.map((part) => ({ ...part }))]];
  const sentences = groups(clean, snapCuts(clean, sentenceEnds(text, locale)));
  return sentences.map((sentence) => {
    const sentenceText = sentence.map((part) => part.text).join('');
    return groups(sentence, snapCuts(sentence, clauseEnds(sentenceText, locale))).map((clause) => markNoBreak(clause, locale));
  });
}

/** 題を塊に分ける。文の span は作らない。日本語・中国語は句点でも切る（R1 の題）。 */
export function groupClauses(parts: readonly InlinePart[], locale: string): InlineClause[] {
  const clean = parts.filter((part) => part.text.length > 0);
  if (clean.length === 0) return [];
  const text = clean.map((part) => part.text).join('');
  if (!isCjkLocale(locale)) return groups(clean, snapCuts(clean, clauseEnds(text, locale)));
  return groups(clean, snapCuts(clean, sentenceEnds(text, locale))).flatMap((sentence) => {
    const sentenceText = sentence.map((part) => part.text).join('');
    return groups(sentence, snapCuts(sentence, clauseEnds(sentenceText, locale, false))).map((clause) => markNoBreak(clause, locale));
  });
}

/**
 * 途中で折らない語。日本語だけ。いずれも文字を切り出すだけで、変えない。
 *  1. 「約」と数字（と、数字に続く万・千・億・小数点・カンマ・単位の字 1 つ。か月も 1 つ）: 「約8か月」「約586万行」「約7,000名」
 *  2. 「Cor.」と、続くひらがな 2 字まで: 「Cor.では」（社名の「.」のあとで折れない）
 *  3. 文末の「？」「！」の直前の 3 字まで（字は書記素で数える。絵文字・異体字の印・ZWJ の並びを割らない）と閉じかぎ括弧:
 *     「だっけ？」」（1 字と「？」だけが次の行に残らない）
 */
const NO_BREAK_WORD = /約[0-9０-９][0-9０-９,，.．]*[万千億百]?(?:か月|ヶ月|[行件名社人日年円倍割回個本枚台％%])?|Cor\.[ぁ-ん]{1,2}/gu;
const SENTENCE_TAIL = /[！？]」?/gu;
const TAIL_STOP = /[、。！？]/u;
const TAIL_GRAPHEMES = 3;

const graphemeSegmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });

/** 文末の「？」「！」の手前、書記素で最大 TAIL_GRAPHEMES 個の始まりの位置（読点・句点・文末の記号の手前では止める）。 */
function tailStart(text: string, tailAt: number): number {
  const before = [...graphemeSegmenter.segment(text.slice(0, tailAt))];
  let start = tailAt;
  let count = 0;
  for (let i = before.length - 1; i >= 0 && count < TAIL_GRAPHEMES; i -= 1) {
    if (TAIL_STOP.test(before[i].segment)) break;
    start = before[i].index;
    count += 1;
  }
  return start;
}

/** 折らない範囲 [始まり, 終わり) を、始まりの順に並べ、重なりを 1 つにまとめる。 */
function noBreakRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const match of text.matchAll(NO_BREAK_WORD)) {
    const start = match.index ?? 0;
    ranges.push([start, start + match[0].length]);
  }
  for (const match of text.matchAll(SENTENCE_TAIL)) {
    const at = match.index ?? 0;
    const start = tailStart(text, at);
    if (start < at) ranges.push([start, at + match[0].length]);
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

/**
 * parts の中の、link でない文字列から、途中で折らない語を nowrap の part に切り出す。
 * 日本語以外は parts をそのまま返す。連結した文字は元と同じ。
 */
export function markNoBreak(parts: readonly InlinePart[], locale: string): InlinePart[] {
  if (!isCjkLocale(locale)) return parts.map((part) => ({ ...part }));
  const result: InlinePart[] = [];
  for (const part of parts) {
    if (part.href || part.nowrap || !part.text) {
      result.push({ ...part });
      continue;
    }
    let last = 0;
    for (const [start, end] of noBreakRanges(part.text)) {
      if (start > last) result.push({ text: part.text.slice(last, start) });
      result.push({ text: part.text.slice(start, end), nowrap: true });
      last = end;
    }
    if (last < part.text.length) result.push({ text: part.text.slice(last) });
  }
  return result;
}
