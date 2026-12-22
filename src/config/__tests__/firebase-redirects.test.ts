import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

type Redirect = { source: string; destination: string; type: number };

const firebase = JSON.parse(readFileSync(path.resolve('firebase.json'), 'utf8')) as {
  hosting: { redirects: Redirect[] };
};
const redirects = firebase.hosting.redirects;
const RETIRED_SOURCE = /^\/(?:zh|ko|es)(?:$|[/{])|^\/og\/(?:zh|ko|es)\//;

describe('firebase.json の転送の規則', () => {
  it('/pricing は、トップの料金の欄（#fees）へ向く。欄の id が変わったら落ちる', () => {
    const pricing = redirects.filter(({ source }) => source === '/pricing' || source === '/pricing/');
    expect(pricing).toEqual([
      { source: '/pricing', destination: '/#fees', type: 301 },
      { source: '/pricing/', destination: '/#fees', type: 301 },
    ]);
    expect(readFileSync(path.resolve('src/components/home/ServicesReframed.astro'), 'utf8')).toContain('<section id="fees"');
  });

  // 本番の Firebase Hosting は、数字を含むパラメータ名（:s0 など）の規則を効かせない（preview で実測。
  // 手元の emulator では効くので、emulator だけでは気づけない）。名前は英字だけにする。
  it('パラメータの名前は英字だけ（数字を含む名前は本番で効かない）', () => {
    const bad = redirects.flatMap(({ source, destination }) =>
      [...`${source} ${destination}`.matchAll(/:([A-Za-z0-9_]+)/g)]
        .map((match) => match[1])
        .filter((name) => !/^[A-Za-z]+$/.test(name))
    );
    expect(bad).toEqual([]);
  });

  it('廃止した言語（zh・ko・es）の規則は、すべて 301 で、en の URL へ向く', () => {
    const retired = redirects.filter(({ source }) => RETIRED_SOURCE.test(source));
    expect(retired.length).toBeGreaterThan(30);
    const wrong = retired.filter(({ destination, type }) => type !== 301 || !/^\/(?:en|og\/en)(?:$|[/])/.test(destination));
    expect(wrong).toEqual([]);
  });

  it('言語のトップ・深さ 1〜4・index.html の形・tag 一覧・feed・OG 画像が、3 言語ぶんそろっている', () => {
    for (const language of ['zh', 'ko', 'es']) {
      const sources = new Set(redirects.map(({ source }) => source));
      for (const expected of [
        `/${language}{,/}`,
        `/${language}/:a`,
        `/${language}/:a/:b`,
        `/${language}/:a/:b/:c`,
        `/${language}/:a/:b/:c/:d`,
        `/${language}/index.html`,
        `/${language}/:a/index.html`,
        `/${language}/:a/:b/index.html`,
        `/${language}/:a/:b/:c/index.html`,
        `/${language}/:a/:b/:c/:d/index.html`,
        `/${language}/blog/tags/**`,
        `/${language}/rss.xml`,
        `/${language}/news.xml`,
        `/og/${language}/:slug.png`,
        `/og/${language}/:slug.svg`,
      ]) {
        expect(sources.has(expected), `${expected} の規則が無い`).toBe(true);
      }
    }
  });

  it('index.html の形・tag 一覧の規則は、深さの規則より前に置く（先に当たった規則が使われる）', () => {
    for (const language of ['zh', 'ko', 'es']) {
      const order = redirects.map(({ source }) => source);
      const depthOne = order.indexOf(`/${language}/:a`);
      for (const before of [`/${language}/:a/index.html`, `/${language}/blog/tags/**`, `/${language}/rss.xml`]) {
        expect(order.indexOf(before), `${before} は ${language} の深さの規則より前`).toBeLessThan(depthOne);
      }
    }
  });
});
