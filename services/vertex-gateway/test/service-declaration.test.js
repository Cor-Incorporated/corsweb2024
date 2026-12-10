import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// service.yaml（今の本番の設定の記録）と README の配備コマンドは、同じ事実の 2 か所の書き方。
// 片方だけ直すと、新規に構築した Gateway が本番と違う設定になる。両方の値を挙げて落ちるようにする。
// README は見出しごとの code block の「コマンド」だけを読む（行頭・行末の注の中の文字は数えない）。
const yaml = await readFile(new URL('../service.yaml', import.meta.url), 'utf8');
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

function bashBlockUnder(heading) {
  const start = readme.indexOf(heading);
  assert.ok(start >= 0, `README に見出し「${heading}」が見つかりません`);
  const rest = readme.slice(start + heading.length);
  const next = rest.search(/\n#{2,3} /);
  const section = next >= 0 ? rest.slice(0, next) : rest;
  const block = section.match(/```bash\n([\s\S]*?)```/);
  assert.ok(block, `README の「${heading}」の下に bash の code block が見つかりません`);
  return block[1];
}

// 継続行（末尾の \）をつなぎ、# で始まる行（注）を除いた、論理的な 1 行ずつのコマンド。
function commandsOf(block) {
  // 行頭の注と、行末の注（空白の後ろの # から行末まで）を除く。コマンドの引数に # は無い。
  const lines = block.split('\n').filter((line) => !line.trim().startsWith('#')).map((line) => line.replace(/\s+#.*$/, ''));
  return lines.join('\n').replace(/\\\n\s*/g, ' ').split('\n').map((line) => line.trim()).filter(Boolean);
}

function deployCommand(heading) {
  const found = commandsOf(bashBlockUnder(heading)).filter((line) => line.startsWith('gcloud run deploy cloudia-vertex-gateway'));
  assert.equal(found.length, 1, `「${heading}」の下に gcloud run deploy cloudia-vertex-gateway が 1 つだけ要ります（見つかった数: ${found.length}）`);
  return found[0];
}

const flag = (command, name) => {
  const match = command.match(new RegExp(`(?:^|\\s)${name}(?:\\s+|=)(\\S+)`));
  assert.ok(match, `コマンドに ${name} が見つかりません: ${command}`);
  return match[1];
};
const yamlValue = (pattern, label) => {
  const match = yaml.match(pattern);
  assert.ok(match, `service.yaml に ${label} が見つかりません`);
  return match[1];
};

const UPDATE = '### 稼働中の Gateway を更新する';
const CREATE = '### 新規に構築する';

test('both deploy commands deploy from source', () => {
  for (const heading of [UPDATE, CREATE]) {
    assert.equal(flag(deployCommand(heading), '--source'), 'services/vertex-gateway', `${heading} の --source`);
  }
});

test('the build command declares the same Cloud Run settings as service.yaml', () => {
  const command = deployCommand(CREATE);
  const pairs = [
    ['memory', yamlValue(/memory:\s*(\S+)/, 'memory'), flag(command, '--memory')],
    ['cpu', yamlValue(/cpu:\s*"?([^"\s]+)"?/, 'cpu'), flag(command, '--cpu')],
    ['concurrency', yamlValue(/containerConcurrency:\s*(\d+)/, 'containerConcurrency'), flag(command, '--concurrency')],
    ['timeout', yamlValue(/timeoutSeconds:\s*(\d+)/, 'timeoutSeconds'), flag(command, '--timeout')],
    ['max instances', yamlValue(/maxScale:\s*"(\d+)"/, 'maxScale'), flag(command, '--max-instances')],
    ['service account', yamlValue(/serviceAccountName:\s*(\S+)/, 'serviceAccountName'), flag(command, '--service-account')],
  ];
  for (const [label, fromYaml, fromCommand] of pairs) {
    assert.equal(fromCommand, fromYaml, `${label}: service.yaml は ${fromYaml}、README のコマンドは ${fromCommand}`);
  }
  assert.match(yaml, /run\.googleapis\.com\/startup-cpu-boost:\s*"true"/, 'service.yaml に startup cpu boost が無い');
  assert.match(command, /(?:^|\s)--cpu-boost(?:\s|$)/, 'README の新規構築コマンドに --cpu-boost が無い（service.yaml には startup cpu boost がある）');
});

test('the build command references the same secret (name and version) as service.yaml', () => {
  const envName = yamlValue(/- name:\s*(\S+)\s*\n\s*valueFrom:/, 'env の名前');
  const secretName = yamlValue(/secretKeyRef:\s*\n\s*name:\s*(\S+)/, 'secretKeyRef の name');
  const secretKey = yamlValue(/secretKeyRef:\s*\n\s*name:\s*\S+\s*\n\s*key:\s*(\S+)/, 'secretKeyRef の key');
  const reference = flag(deployCommand(CREATE), '--set-secrets');
  assert.equal(reference, `${envName}=${secretName}:${secretKey}`, `secret: service.yaml は ${envName}=${secretName}:${secretKey}、README のコマンドは ${reference}`);
  const grant = commandsOf(bashBlockUnder(CREATE)).find((line) => line.startsWith('gcloud secrets add-iam-policy-binding'));
  assert.ok(grant, '新規構築に secret への権限付与のコマンドが無い');
  assert.ok(grant.startsWith(`gcloud secrets add-iam-policy-binding ${secretName} `), `権限付与の secret 名が ${secretName} と違う: ${grant}`);
  const serviceAccount = yamlValue(/serviceAccountName:\s*(\S+)/, 'serviceAccountName');
  assert.ok(grant.includes(`serviceAccount:${serviceAccount}`), `権限付与の service account が ${serviceAccount} と違う: ${grant}`);
});

test('README never tells the reader to replace the service from service.yaml or to build into a registry that does not exist', () => {
  const commands = [...readme.matchAll(/```bash\n([\s\S]*?)```/g)].flatMap((m) => commandsOf(m[1])).join('\n');
  assert.doesNotMatch(commands, /gcloud run services replace/, 'README のコマンドに services replace が残っています');
  assert.doesNotMatch(commands, /gcloud builds submit/, 'README のコマンドに builds submit（存在しない registry へ送る手順）が残っています');
});
