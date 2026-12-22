import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { devOnlyRoutes } from '../dev-only-routes.mjs';

function injectedFor(command: string): string[] {
  const injectRoute = vi.fn();
  devOnlyRoutes.hooks['astro:config:setup']({ command, injectRoute });
  return injectRoute.mock.calls.map(([route]) => route.pattern);
}

describe('開発中だけ開けるページ', () => {
  it('/styleguide は astro dev のときだけ足し、build・preview では足さない', () => {
    expect(injectedFor('dev')).toEqual(['/styleguide']);
    expect(injectedFor('build')).toEqual([]);
    expect(injectedFor('preview')).toEqual([]);
  });

  it('src/pages に、検証用のページを置かない（置くと本番の build に入る）', () => {
    for (const name of ['styleguide.astro', 'test-blog.astro']) {
      expect(existsSync(path.resolve('src/pages', name)), name).toBe(false);
    }
  });
});
