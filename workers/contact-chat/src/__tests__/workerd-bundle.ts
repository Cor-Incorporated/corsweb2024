import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const here = fileURLToPath(new URL('.', import.meta.url));
const workerRoot = join(here, '../..');
const relayRoot = join(workerRoot, '../notice-slack-relay');

/** wrangler bundle の named export は workerd が handler と誤認するので default のみ残す。 */
function workerdEntryOnly(source: string): string {
  const alias = source.match(/(\w+_default) as default/)?.[1];
  if (!alias) throw new Error('bundle has no default export');
  return source.replace(
    /export\s*\{[\s\S]*?\};\s*\n\/\/# sourceMappingURL/,
    `export {\n  ${alias} as default\n};\n//# sourceMappingURL`,
  );
}

export async function bundleContactChatForWorkerd(): Promise<{ contact: string; relay: string }> {
  const out = join(workerRoot, '.test-bundle');
  const relayOut = join(relayRoot, '.test-bundle');
  await exec('npx', ['wrangler', 'deploy', '--dry-run', `--outdir=${out}`], { cwd: workerRoot });
  await exec(
    'npx',
    [
      'wrangler',
      'deploy',
      '--dry-run',
      `--outdir=${relayOut}`,
      '--config',
      'wrangler.bundle.toml',
    ],
    { cwd: relayRoot },
  );
  const [contactRaw, relayRaw] = await Promise.all([
    readFile(join(out, 'index.js'), 'utf8'),
    readFile(join(relayOut, 'relay-entry.js'), 'utf8'),
  ]);
  return { contact: workerdEntryOnly(contactRaw), relay: workerdEntryOnly(relayRaw) };
}