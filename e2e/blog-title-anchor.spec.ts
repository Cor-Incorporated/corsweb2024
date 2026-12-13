import { expect, test } from '@playwright/test';

const publishedAnchors = {
  ja: '阿部寛のホームページに挑み続けたらすごいhpができた話',
  en: 'how-constantly-taking-on-hiroshi-abes-homepage-led-to-an-incredible-website',
};

for (const [locale, anchor] of Object.entries(publishedAnchors)) {
  test(locale + 'の記事は元の固定リンクで表示され、見出しとリンクの読み上げ名を持つ', async ({ page }) => {
    const prefix = locale === 'ja' ? '' : '/' + locale;
    await page.goto(prefix + '/blog/abe-hiroshi-website-challenge/#' + encodeURIComponent(anchor));
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toHaveCount(1);
    await expect(heading).toHaveAttribute('id', anchor);
    await expect(heading).toBeInViewport();
    const title = (await heading.locator('.lb-clause').allTextContents()).map(text => text.trim()).join(' ');
    await expect(heading).toHaveAccessibleName(title);
    const link = page.getByRole('link', {name: title, exact: true});
    await expect(link).toHaveAttribute('href', '#' + anchor);
    const target = await link.boundingBox();
    expect(target?.width).toBeGreaterThanOrEqual(44);
    expect(target?.height).toBeGreaterThanOrEqual(44);
    await link.focus();
    await expect(link).toBeFocused();
    await expect(link).toHaveAccessibleName(title);
    await page.keyboard.press('Enter');
    expect(decodeURIComponent(new URL(page.url()).hash.slice(1))).toBe(anchor);
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeAttached();
  });
}

for (const width of [320, 390, 1440]) {
  test(`${width}pxの記事見出しは固定リンクと重ならず、最終行に話の1文字を残さない`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/blog/zundamon-lt-project/');
    await page.evaluate(() => document.fonts.ready);
    // 端末間の字幅の差を含め、CIの390pxで観測された折り返しを再現する。
    for (const spacing of ['0px', '0.5px', '1px']) {
      const lines = await page.getByRole('heading', { level: 1 }).evaluate((heading, spacing) => {
        const clause = heading.querySelector<HTMLElement>('.lb-clause')!;
        clause.style.letterSpacing = spacing;
        const walker = document.createTreeWalker(clause, NodeFilter.SHOW_TEXT);
        const link = heading.parentElement!.querySelector('a')!.getBoundingClientRect();
        const range = document.createRange();
        const byLine = new Map<number, string>();
        let overlaps = false;
        let clearance = Number.POSITIVE_INFINITY;
        let nearest = '';
        while (walker.nextNode()) {
          const text = walker.currentNode as Text;
          for (let i = 0; i < text.length; i++) {
            range.setStart(text, i);
            range.setEnd(text, i + 1);
            // WebKitは行頭の文字に、前の行末の幅0の矩形も返す。
            const box = Array.from(range.getClientRects()).find(rect => rect.width > 0);
            if (!box) continue;
            byLine.set(box.top, (byLine.get(box.top) ?? '') + text.data[i]);
            const overlapX = Math.min(box.right, link.right) - Math.max(box.left, link.left);
            const overlapY = Math.min(box.bottom, link.bottom) - Math.max(box.top, link.top);
            overlaps ||= overlapX > 0 && overlapY > 0;
            if (overlapX > 0) {
              const gap = link.top - box.bottom;
              if (gap < clearance) {
                clearance = gap;
                nearest = text.data[i];
              }
            }
          }
        }
        const adjacent = link.left >= heading.getBoundingClientRect().right;
        if (adjacent) {
          clearance = link.left - heading.getBoundingClientRect().right;
        }
        return {
          last: [...byLine.values()].at(-1),
          overlaps,
          clearance,
          nearest,
          adjacent,
          text: [...byLine.values()].join(''),
          linkWidth: link.width,
          linkHeight: link.height,
        };
      }, spacing);
      expect(lines.last).toMatch(/.話$/u);
      expect(lines.overlaps).toBe(false);
      // 折り返したリンクは文字矩形と 0.25px まで近づき、Firefox では交差する。間隔を残す。
      expect(lines.clearance).toBeGreaterThanOrEqual(4);
      if (!lines.adjacent) expect(lines.nearest.length).toBeGreaterThan(0);
      expect(lines.text).toBe('【Marp×VOICEVOX×VTubeStudio】ずんだもんにLT発表してもらった話');
      expect(Math.min(lines.linkWidth, lines.linkHeight)).toBeGreaterThanOrEqual(44);
    }
  });
}
