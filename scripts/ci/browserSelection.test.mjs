import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {prepareRollbackSource} from './prepareRollbackSource.mjs';

const workflow=readFileSync('.github/workflows/ci.yml','utf8').replace(/\r\n/g,'\n');
const cli=['node_modules/@playwright/test/cli.js','test'];
const ordinaryEnv = { ...process.env };
delete ordinaryEnv.LAST_STAND_ROLLBACK_GIT_DIR;
delete ordinaryEnv.CANDIDATE_SOURCE_SHA;
function selected(extra=[], file='e2e/last-stand-playable-loop.spec.ts', env=ordinaryEnv) {
  const run=spawnSync(process.execPath,[...cli,file,'--project=desktop-fine','--list','--reporter=json',...extra],
    {encoding:'utf8',timeout:30_000,env});
  assert.equal(run.status,0,'Actual Playwright selector must find its journey: '+run.stderr);
  const titles=[];
  const visit=s=>{for(const spec of s.specs??[])for(const t of spec.tests)titles.push(spec.title);
    for(const child of s.suites??[])visit(child);};
  for(const suite of JSON.parse(run.stdout).suites)visit(suite);
  return titles;
}
test('actual CI grep arguments select each maintained journey exactly once', () => {
  const expected=[['Last Stand wave checkpoint journey','Last Stand earned waves and complete checkpoints survive reload'],
    ['Last Stand shared Campaigns journey','Last Stand Campaigns journey preserves no-award exit and a stronger redeploy']];
  const union=[];
  for(const [step,title] of expected) {
    const block=workflow.slice(workflow.indexOf(`      - name: ${step}`)).split('\n      - ')[0];
    const grep=block.match(/--grep "([^"]+)"/)?.[1];
    assert.ok(grep,'Actual workflow grep argument required');
    const cases=selected(['--grep',grep]);assert.deepEqual(cases,[title]);union.push(...cases);
  }
  assert.deepEqual(union.sort(),selected().sort(),'Every maintained journey must have exactly one lane');
});

test('verified historical source selects ordinary play while WebMCP-era rollback keeps positive discovery', t => {
  const parent = realpathSync(tmpdir());
  const root = mkdtempSync(join(parent, 'st-webmcp-source-test-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), parent);
    rmSync(root, { recursive: true, force: true });
  });
  const source = join(root, 'source');
  execFileSync('git', ['init', '--quiet', '--template=', source]);
  const git = (...args) => execFileSync('git', ['-C', source, '-c', 'user.name=Fixture',
    '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8' }).trim();
  const write = (path, text) => {
    const file = join(source, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  for (const path of ['client/public/last-stand/index.html', 'client/public/last-stand/asset-manifest.json',
    'campaign-unity/Tools/make_web_entry.py', 'campaign-unity/Tools/web-index-template.html']) {
    write(path, 'historical data');
  }
  write('unrelated.txt', 'not part of the qualified package');
  git('config', 'uploadpack.allowFilter', 'true');
  git('add', '.');
  git('commit', '-qm', 'historical player');
  const historical = git('rev-parse', 'HEAD');
  write('client/src/webmcp/gameTools.ts', 'data only');
  git('add', '.');
  git('commit', '-qm', 'WebMCP-era player');
  const current = git('rev-parse', 'HEAD');

  const prepare = (sourceSha, preWebMcpSha) => prepareRollbackSource({ temp: root, remote: pathToFileURL(source).href, sourceSha, preWebMcpSha });
  const old = prepare(historical, historical);
  const now = prepare(current, '');
  const reference = (dir, ...args) => execFileSync('git', ['--git-dir', dir, ...args], { encoding: 'utf8' }).trim();
  assert.equal(reference(old, 'remote'), '');
  assert.equal(reference(old, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(reference(now, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(reference(old, 'show', 'HEAD:campaign-unity/Tools/make_web_entry.py'), 'historical data');
  assert.equal(existsSync(join(old, 'client')), false);
  assert.notEqual(spawnSync('git', ['--git-dir', old, 'cat-file', '-e', git('rev-parse', 'HEAD:unrelated.txt')]).status, 0);
  assert.throws(() => prepare(historical, current), /another candidate/);
  const file = 'e2e/webmcp.spec.ts';
  const list = (dir, sha) => selected([], file, { ...process.env, LAST_STAND_ROLLBACK_GIT_DIR: dir, CANDIDATE_SOURCE_SHA: sha }).sort();
  assert.deepEqual(list(old, historical), [
    'plays First Salvo with ordinary controls when WebMCP is unavailable',
    'pre-WebMCP rollback loads the playable Unity scene and returns to Campaigns',
  ]);
  assert.deepEqual(list(now, current), selected([], file).sort());
  assert.throws(() => list(old, current));
  reference(old, 'update-ref', '-d', 'refs/qualification/pre-webmcp');
  assert.deepEqual(list(old, historical), selected([], file).sort(), 'Missing game source cannot waive positive discovery');
  reference(now, 'update-ref', 'refs/qualification/pre-webmcp', current);
  assert.throws(() => list(now, current));
});

test('only the packaged WebMCP scene runs in the prepared CI and candidate tier lane', () => {
  const file = 'e2e/webmcp.spec.ts';
  const step = workflow.split('      - name: Last Stand WebMCP scene\n')[1]?.split('\n      - ')[0];
  assert.ok(step, 'Required CI WebMCP scene step is missing');
  assert.equal(workflow.split(file).length, 2);
  assert.match(step, /if: matrix\.suite == 'tier'\n/);
  assert.match(step, /VITE_BASE: \/singedTerra\/\n          E2E_DENY_EXTERNAL_NETWORK: '1'/);
  const sandboxStep = 'run: node scripts/ci/prepareLastStandBrowser.mjs';
  assert.ok(workflow.includes(sandboxStep) && workflow.indexOf(sandboxStep) < workflow.indexOf(step));
  const command = step.match(/run: (.+)/)?.[1];
  assert.equal(command, `node node_modules/@playwright/test/cli.js test ${file} --config=playwright.config.ts --project=desktop-fine --workers=1 --retries=0 --output=test-results/webmcp --grep "@last-stand"`);

  const pages = readFileSync('.github/workflows/deploy-pages.yml','utf8').replace(/\r\n/g,'\n');
  const candidate = pages.split('\n  candidate-test:\n')[1].split('\n  candidate-matrix:\n')[0];
  const guarded = `if [ "$BROWSER_SUITE" = tier ]; then\n            ${command}\n          fi`;
  assert.ok(candidate.includes(guarded), 'The same scene must run once against the served candidate in the tier lane');
  assert.equal(candidate.split(file).length, 2);
  assert.ok(candidate.includes(sandboxStep) && candidate.indexOf(sandboxStep) < candidate.indexOf(guarded));
  assert.ok(candidate.indexOf(guarded) < candidate.indexOf('      - name: Prove browser execution'));

  const core = workflow.match(/name: General browser shard\n[^\n]+\n[^\n]+--grep-invert "([^"]+)"/)?.[1];
  assert.ok(core && candidate.includes(`core) npm run test:e2e -- --grep-invert "${core}"`));
  const full = selected(['--grep', '@last-stand'], file);
  const ordinary = selected(['--grep-invert', core], file);
  assert.deepEqual(full, ['the first ready keyboard action reaches the packaged Unity scene and Return leaves it']);
  assert.deepEqual(ordinary.sort(), [
    'discovers the production game and plays a local practice turn',
    'plays First Salvo with ordinary controls when WebMCP is unavailable',
    'transfers tool ownership to the Last Stand document and back',
  ]);
});
