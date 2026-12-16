// @vitest-environment node
/**
 * Bare URLs in blog, news, and case-study Markdown are rendered by the site
 * markdown processor (astro.config.mjs). Astro uses that same processor for
 * every content collection. These tests feed a page the attacker controls
 * through that processor and through the production HTML minifier, then parse
 * the HTML the way a browser does.
 *
 * The remote image and favicon are not downloaded. Their addresses are still
 * attacker-controlled and must not become executable markup.
 */
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AstroMarkdownOptions } from '@astrojs/markdown-remark';
import { minify } from 'html-minifier-terser';
import { fromHtml } from 'hast-util-from-html';
import type { Element, Root, RootContent } from 'hast';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = process.cwd();

const EXECUTABLE_ELEMENTS = new Set([
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'base',
  'form',
  'meta',
  'link',
]);

type Render = (markdown: string) => Promise<string>;
let renderCard: Render;
let htmlMinifierOptions: Record<string, unknown>;

beforeAll(async () => {
  const configUrl = pathToFileURL(path.join(ROOT, 'astro.config.mjs')).href;
  const { default: config } = (await import(configUrl)) as {
    default: {
      image?: unknown;
      markdown: AstroMarkdownOptions & {
        processor: {
          createRenderer: (shared: Record<string, unknown>) => Promise<{
            render: (markdown: string) => Promise<{ code: string }>;
          }>;
        };
        syntaxHighlight?: unknown;
        shikiConfig?: unknown;
        gfm?: unknown;
        smartypants?: unknown;
      };
    };
  };
  const minifierModule = (await import(
    'astro-compress/Target/Variable/HTML/html-minifier-terser.js'
  )) as { default: Record<string, unknown> };
  htmlMinifierOptions = minifierModule.default;
  const processor = await config.markdown.processor.createRenderer({
    image: config.image,
    syntaxHighlight: config.markdown.syntaxHighlight,
    shikiConfig: config.markdown.shikiConfig,
    gfm: config.markdown.gfm,
    smartypants: config.markdown.smartypants,
  });
  renderCard = async (markdown) => {
    const { code } = await processor.render(markdown);
    return minify(code, htmlMinifierOptions);
  };
}, 60_000);

const escapeAttribute = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

function pageHtml(imageAddress: string, faviconAddress: string) {
  return `<!doctype html><html><head>
<meta property="og:title" content="Card title">
<meta property="og:description" content="Card description">
<meta property="og:image" content="${escapeAttribute(imageAddress)}">
<link rel="icon" href="${escapeAttribute(faviconAddress)}">
</head><body>card</body></html>`;
}

function listen(html: string): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(html);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        reject(new Error('test server did not bind a TCP port'));
        return;
      }
      resolve({
        url: `http://127.0.0.1:${address.port}/card`,
        close: () =>
          new Promise((done, fail) => {
            server.close((error) => (error ? fail(error) : done()));
          }),
      });
    });
  });
}

function executableMarkup(html: string): string[] {
  const tree = fromHtml(html, { fragment: true });
  const walk = (nodes: RootContent[]): string[] =>
    nodes.flatMap((node) => {
      if (node.type !== 'element') return [];
      const element = node as Element;
      const tag = element.tagName.toLowerCase();
      const found: string[] = [];
      if (EXECUTABLE_ELEMENTS.has(tag)) found.push(`<${tag}>`);
      for (const name of Object.keys(element.properties ?? {})) {
        if (name.toLowerCase().startsWith('on')) found.push(`<${tag}> ${name}`);
      }
      return [...found, ...walk(element.children)];
    });
  return walk((tree as Root).children);
}

/** Download fails immediately. The address stays available to the card builder. */
const unreachableImage = 'https://127.0.0.1:1/plain.png';

describe('link card remote image and favicon addresses', () => {
  it('keeps a plain unreachable image address from becoming executable markup', async () => {
    const server = await listen(pageHtml(unreachableImage, unreachableImage));
    try {
      const html = await renderCard(`${server.url}\n`);
      expect(executableMarkup(html)).toEqual([]);
    } finally {
      await server.close();
    }
  }, 30_000);

  it.each([
    [
      'Open Graph image',
      'https://127.0.0.1:1/a.png" onerror="window.__linkCardImage=1',
      unreachableImage,
    ],
    [
      'favicon',
      unreachableImage,
      'https://127.0.0.1:1/f.png" onerror="window.__linkCardFavicon=1',
    ],
    [
      'Open Graph image that closes the tag',
      'https://127.0.0.1:1/a.png"><script>window.__linkCardScript=1</script><img alt="',
      unreachableImage,
    ],
  ])(
    'does not execute a %s address when the file cannot be downloaded',
    async (_label, imageAddress, faviconAddress) => {
      const server = await listen(pageHtml(imageAddress, faviconAddress));
      try {
        const html = await renderCard(`${server.url}\n`);
        expect(executableMarkup(html)).toEqual([]);
      } finally {
        await server.close();
      }
    },
    30_000
  );
});
