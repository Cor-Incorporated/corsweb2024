import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIST = resolve(process.env.CONTACT_GUARD_DIST_DIR ?? 'dist');

describe('検証用のページがビルド結果に入らない', () => {
  it('dist があり、/test-blog/ と /styleguide/ は無い', () => {
    expect(existsSync(join(DIST, 'index.html'))).toBe(true);
    for (const page of ['test-blog', 'styleguide']) expect(existsSync(join(DIST, page)), page).toBe(false);
  });
});
