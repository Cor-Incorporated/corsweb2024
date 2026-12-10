import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// service.yaml（今の本番の設定の記録）と README の「新規に構築する」の値は、同じ事実の 2 か所の書き方。
// 片方だけ直すと、新規に構築した Gateway が本番と違う設定になる。両方の値を挙げて落ちるようにする。
const yaml = await readFile(new URL('../service.yaml', import.meta.url), 'utf8');
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

const yamlValue = (pattern, label) => {
  const match = yaml.match(pattern);
  assert.ok(match, `service.yaml に ${label} が見つかりません`);
  return match[1];
};
const readmeFlag = (flag) => {
  const match = readme.match(new RegExp(`${flag}(?:\\s+|=)(\\S+)`));
  assert.ok(match, `README に ${flag} が見つかりません`);
  return match[1];
};

test('service.yaml and the README build command declare the same Cloud Run settings', () => {
  const pairs = [
    ['memory', yamlValue(/memory:\s*(\S+)/, 'memory'), readmeFlag('--memory')],
    ['cpu', yamlValue(/cpu:\s*"?([^"\s]+)"?/, 'cpu'), readmeFlag('--cpu')],
    ['concurrency', yamlValue(/containerConcurrency:\s*(\d+)/, 'containerConcurrency'), readmeFlag('--concurrency')],
    ['timeout', yamlValue(/timeoutSeconds:\s*(\d+)/, 'timeoutSeconds'), readmeFlag('--timeout')],
    ['max instances', yamlValue(/maxScale:\s*"(\d+)"/, 'maxScale'), readmeFlag('--max-instances')],
    ['service account', yamlValue(/serviceAccountName:\s*(\S+)/, 'serviceAccountName'), readmeFlag('--service-account')],
  ];
  for (const [label, fromYaml, fromReadme] of pairs) {
    assert.equal(fromReadme, fromYaml, `${label}: service.yaml は ${fromYaml}、README は ${fromReadme}`);
  }
  assert.match(yaml, /run\.googleapis\.com\/startup-cpu-boost:\s*"true"/, 'service.yaml に startup cpu boost が無い');
  assert.match(readme, /--cpu-boost/, 'README の新規構築に --cpu-boost が無い（service.yaml には startup cpu boost がある）');
});

test('README deploys from source and never tells the reader to replace the service from service.yaml', () => {
  assert.match(readme, /gcloud run deploy cloudia-vertex-gateway[\s\S]*--source services\/vertex-gateway/);
  const commands = [...readme.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
  assert.doesNotMatch(commands, /gcloud run services replace/, 'README のコマンドに services replace が残っています');
  assert.doesNotMatch(commands, /gcloud builds submit/, 'README のコマンドに builds submit（存在しない registry へ送る手順）が残っています');
});
