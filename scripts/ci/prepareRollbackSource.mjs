import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playerBlobs = [
  'client/public/last-stand/asset-manifest.json',
  'client/public/last-stand/index.html',
  'campaign-unity/Tools/make_web_entry.py',
  'campaign-unity/Tools/web-index-template.html',
];

export function prepareRollbackSource({ remote, sourceSha, preWebMcpSha, temp }) {
  assert.match(sourceSha, /^[0-9a-f]{40}$/, 'An exact rollback commit is required');
  assert.ok(preWebMcpSha === '' || preWebMcpSha === sourceSha, 'Historical scope belongs to another candidate');
  const dir = mkdtempSync(join(realpathSync(temp), 'last-stand-rollback-'));
  const git = (...args) => execFileSync('git', ['--git-dir', dir, '-c', 'credential.helper=',
    '-c', 'credential.helper=!gh auth git-credential', ...args], { timeout: 90_000, maxBuffer: 2 * 1024 * 1024 });
  execFileSync('git', ['init', '--bare', '--template=', dir]);
  git('remote', 'add', 'origin', remote);
  git('fetch', '--no-tags', '--depth=1', '--filter=blob:none', 'origin', sourceSha + ':refs/heads/rollback');
  git('symbolic-ref', 'HEAD', 'refs/heads/rollback');
  assert.equal(git('rev-parse', '--verify', 'HEAD^{commit}').toString().trim(), sourceSha);
  for (const path of playerBlobs) {
    assert.match(git('ls-tree', 'HEAD', '--', path).toString(), /^100644 blob [0-9a-f]{40}\t/, 'Missing regular source blob: ' + path);
    git('cat-file', 'blob', sourceSha + ':' + path);
  }
  git('remote', 'remove', 'origin');
  if (preWebMcpSha) git('update-ref', 'refs/qualification/pre-webmcp', sourceSha);
  return dir;
}

function prepareWorkflowReference(env) {
  if (env.GITHUB_EVENT_NAME === 'workflow_run') {
    assert.ok(!env.PRE_WEBMCP_ROLLBACK_SHA && !env.LAST_STAND_ROLLBACK_GIT_DIR, 'Current candidate cannot use a rollback reference');
    return;
  }
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.match(env.GITHUB_REPOSITORY ?? '', /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/);
  const dir = prepareRollbackSource({ remote: `https://github.com/${env.GITHUB_REPOSITORY}.git`,
    sourceSha: env.CANDIDATE_SOURCE_SHA, preWebMcpSha: env.PRE_WEBMCP_ROLLBACK_SHA, temp: env.RUNNER_TEMP });
  appendFileSync(env.GITHUB_ENV, `LAST_STAND_ROLLBACK_GIT_DIR=${dir}\nCANDIDATE_SOURCE_SHA=${env.CANDIDATE_SOURCE_SHA}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) prepareWorkflowReference(process.env);
