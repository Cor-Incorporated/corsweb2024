// @vitest-environment node
/**
 * News and case-study bodies are rendered with the same Markdown pipeline as
 * blog posts and inserted into the page as HTML. The stored-XSS gate that CI
 * runs (src/config/__tests__/content-safety.test.ts) only walks the blog
 * directory.
 *
 * Security property, independent of which fix is chosen: a body that the page
 * renderer emits as script-capable HTML must not stay that way for news or
 * case studies, or that same CI gate must fail when the body is in the
 * collection. The renderer is called the way Astro renders a content entry
 * (file URL plus collection), because paragraph raw HTML is dropped by
 * rehype-line-breaks only on that path.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AnyCollectionMetadata } from '@astrojs/internal-helpers/collections';
import { createMarkdownProcessor, type AstroMarkdownOptions } from '@astrojs/markdown-remark';
import { isHTMLString, unescapeHTML } from '@astrojs/runtime/server';
import { fromHtml } from 'hast-util-from-html';
import type { Element, Root, RootContent } from 'hast';
import remarkLinkCardPlus from 'remark-link-card-plus';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = process.cwd();

// Payloads the blog gate was written to catch, in forms the news/case page
// renderer still emits (markdown links, HTML blocks). A raw <img> or <a> alone
// in a paragraph is removed by rehype-line-breaks before rehype-raw.
const PAYLOADS = [
  '[x](&#106;avascript:alert(1))\n',
  '<div><img\n  src="x"\n  onerror="alert(1)"></div>\n',
  '<script>alert(1)</script>\n',
];

const COLLECTIONS = ['news', 'cases'] as const;
type Collection = (typeof COLLECTIONS)[number];

const FIXTURE_NAMES: Record<Collection, string> = {
  news: 'src/content/news/ja/stored-xss-probe.md',
  cases: 'src/content/cases/ja/stored-xss-probe.md',
};

const URL_PROPERTIES = new Set(['href', 'src', 'xlinkhref', 'action', 'formaction']);

type Render = (markdown: string, collection: Collection, filePath: string) => Promise<string>;
let renderEmittedHtml: Render;

function collectionOf(name: Collection): AnyCollectionMetadata {
  return {
    name,
    type: 'build-time',
    loader: { name: 'glob' },
    descriptors: {},
  };
}

beforeAll(async () => {
  const configUrl = pathToFileURL(path.join(ROOT, 'astro.config.mjs')).href;
  const { default: config } = (await import(configUrl)) as {
    default: { markdown: AstroMarkdownOptions & { processor: { options: AstroMarkdownOptions } } };
  };
  const { processor: { options }, ...markdown } = config.markdown;
  const loaded = await Promise.all(
    (options.remarkPlugins ?? []).map(async (entry) => {
      const [plugin, pluginOptions] = Array.isArray(entry) ? entry : [entry];
      const fn = typeof plugin === 'string' ? (await import(plugin)).default : plugin;
      return [fn, pluginOptions] as [unknown, unknown];
    })
  );
  const kept = loaded.filter(([fn]) => fn !== remarkLinkCardPlus);
  const processor = await createMarkdownProcessor({
    ...markdown,
    ...options,
    remarkPlugins: kept as AstroMarkdownOptions['remarkPlugins'],
  });
  renderEmittedHtml = async (markdownSource, collection, filePath) => {
    // vite-plugin-markdown/content-entry-type.js renderToString passes these.
    const { code } = await processor.render(markdownSource, {
      frontmatter: {},
      fileURL: pathToFileURL(filePath),
      collection: collectionOf(collection),
    });
    const emitted = unescapeHTML(code);
    if (!isHTMLString(emitted)) {
      throw new Error('rendered markdown was not marked as HTML to emit');
    }
    return String(emitted);
  };
}, 60_000);

function scriptCapable(html: string): string[] {
  const tree = fromHtml(html, { fragment: true });
  const walk = (nodes: RootContent[]): string[] =>
    nodes.flatMap((node) => {
      if (node.type !== 'element') return [];
      return [...sinksOf(node), ...walk(node.children)];
    });
  return walk((tree as Root).children);
}

function sinksOf(element: Element): string[] {
  const tag = element.tagName.toLowerCase();
  const found: string[] = [];
  if (tag === 'script' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
    found.push(`<${tag}>`);
  }
  for (const [name, value] of Object.entries(element.properties ?? {})) {
    const key = name.toLowerCase();
    const text = [value]
      .flat()
      .map((part) => String(part))
      .join(' ');
    if (key.startsWith('on') && key.length > 2) found.push(`${tag} ${name}`);
    else if (URL_PROPERTIES.has(key) && schemeOf(text) === 'javascript') found.push(`${tag} ${name}`);
  }
  return found;
}

function schemeOf(value: string): string | null {
  const cleaned = value.replace(/^[\u0000- ]+|[\u0000- ]+$/g, '').replace(/[\t\n\r]/g, '');
  return /^([a-z][a-z0-9+.-]*):/i.exec(cleaned)?.[1].toLowerCase() ?? null;
}

async function emittedSinks(collection: Collection): Promise<string[]> {
  const filePath = path.join(ROOT, FIXTURE_NAMES[collection]);
  const found: string[] = [];
  for (const payload of PAYLOADS) {
    const html = await renderEmittedHtml(payload, collection, filePath);
    found.push(...scriptCapable(html).map((sink) => `${collection}: ${sink}`));
  }
  return found;
}

function runContentSafetyGate(directories: Collection[]): Promise<string> {
  const outputDir = mkdtempSync(path.join(tmpdir(), 'content-safety-gate-'));
  const outputFile = path.join(outputDir, 'result.json');
  const fixturePaths = directories.map((collection) => path.join(ROOT, FIXTURE_NAMES[collection]));
  for (const fixturePath of fixturePaths) {
    // category keeps a parallel cases-directory test from treating the probe as an unknown pillar.
    writeFileSync(fixturePath, `---\ncategory: grift\n---\n${PAYLOADS.join('\n')}`, 'utf8');
  }
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('VITEST') || key === 'NODE_CHANNEL_FD') delete env[key];
  }
  const vitest = createRequire(import.meta.url).resolve('vitest/vitest.mjs');
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        vitest,
        'run',
        'src/config/__tests__/content-safety.test.ts',
        '--reporter=json',
        `--outputFile.json=${outputFile}`,
      ],
      { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('content-safety gate timed out'));
    }, 150_000);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      cleanup();
      reject(error);
    });
    child.on('close', () => {
      clearTimeout(timer);
      let report = '';
      try {
        report = readFileSync(outputFile, 'utf8');
      } catch {
        report = '';
      }
      cleanup();
      resolve(`${report}\n${stdout}\n${stderr}`);
    });
  });

  function cleanup() {
    for (const fixturePath of fixturePaths) {
      rmSync(fixturePath, { force: true });
    }
    rmSync(outputDir, { recursive: true, force: true });
  }
}

describe('news and case-study stored XSS', () => {
  it('does not ship script-capable HTML from news or case bodies, or the CI content-safety gate rejects it', async () => {
    const sinks = (await Promise.all(COLLECTIONS.map((collection) => emittedSinks(collection)))).flat();
    if (sinks.length === 0) {
      expect(sinks).toEqual([]);
      return;
    }
    const stillDangerous = COLLECTIONS.filter((collection) =>
      sinks.some((sink) => sink.startsWith(`${collection}:`))
    );
    const report = await runContentSafetyGate(stillDangerous);
    const unblocked = stillDangerous.filter((collection) => !report.includes(FIXTURE_NAMES[collection]));
    expect(
      unblocked,
      `script-capable HTML is emitted (${sinks.join(', ')}) and the content-safety gate does not reject those files`
    ).toEqual([]);
  }, 180_000);
});
