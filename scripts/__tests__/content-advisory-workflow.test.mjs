// @vitest-environment node
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';

const workflow = yaml.load(readFileSync('.github/workflows/content-advisory.yml', 'utf8'));
const job = workflow.jobs.advisory;

describe('content advisory workflow trust boundary', () => {
  it('accepts all Japanese collections and CMS/fork branches without making a required check', () => {
    // pull_request_target は、公開 repo で既定で制限される（2026-12-06 の回から startup_failure）。pull_request で動かす
    expect(workflow.on.pull_request_target, 'pull_request_target は使わない').toBeUndefined();
    expect(workflow.on.pull_request).toEqual({
      types: ['opened', 'synchronize', 'reopened'],
      paths: ['src/content/*/ja/**', '.github/workflows/content-advisory.yml'],
    });
    expect(workflow.permissions).toEqual({});
    expect(job.permissions).toEqual({ contents: 'read', 'pull-requests': 'write' });
    expect(job['continue-on-error']).toBe(true);
    expect(job['runs-on']).toBe('ubuntu-latest');
    expect(readFileSync('scripts/cms/pr-status-core.mjs', 'utf8')).not.toContain('Japanese content advisory');
  });

  it('executes only the trusted base revision, with no PR head checkout or dependency install', () => {
    const checkout = job.steps.filter((step) => step.uses?.startsWith('actions/checkout@'));
    expect(checkout).toHaveLength(1);
    // PR の頭ではなく base 側を checkout して、その script を使う（PR の code・設定・依存は実行しない）
    expect(checkout[0].with).toEqual({ ref: '${{ github.event.pull_request.base.sha }}', 'persist-credentials': false });
    const runs = job.steps.filter((step) => step.run);
    expect(runs.map((step) => step.run)).not.toEqual(expect.arrayContaining([
      expect.stringMatching(/npm (ci|install)|git fetch|gh pr checkout/),
    ]));
    const inspect = runs.find((step) => step.run === 'node scripts/content-advisory.mjs');
    expect(inspect.env).toEqual({
      GH_TOKEN: '${{ github.token }}',
      GH_REPO: '${{ github.repository }}',
      PR_NUMBER: '${{ github.event.pull_request.number }}',
      HEAD_SHA: '${{ github.event.pull_request.head.sha }}',
      BASE_SHA: '${{ github.event.pull_request.base.sha }}',
    });
    expect(JSON.stringify(workflow)).not.toContain('secrets.');
    for (const step of job.steps.filter((step) => step.uses)) expect(step.uses).toMatch(/@[a-f0-9]{40}$/);
  });

  it('keeps failure visible and archives the hidden report directory', () => {
    expect(job.steps.find((step) => step.if === 'failure()').run).toContain('::warning');
    const artifact = job.steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'));
    expect(artifact.if).toBe('always()');
    expect(artifact.with.path).toBe('.content-advisory/');
    expect(artifact.with['include-hidden-files']).toBe(true);
    expect(artifact.with['retention-days']).toBe(7);
  });
});
