import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { lastStandQualificationProfile, lastStandJourneyConfiguration } from '../../e2e/helpers/lastStandJourney.mjs';

function assertLastStandCandidateSetup(workflow) {
  const candidate = workflow.slice(workflow.indexOf('\n  candidate-test:'), workflow.indexOf('\n  candidate-matrix:'));
  const browser = candidate.slice(candidate.indexOf('      - name: Run the selected browser suite'),
    candidate.indexOf('      - name: Prove browser execution'));
  const profile = browser.match(/\n          LAST_STAND_QUALIFICATION_PROFILE: ([^\n]+)/)?.[1];
  const spec = readFileSync('e2e/last-stand-playable-loop.spec.ts', 'utf8');
  assert.match(spec,/\.\.\.lastStandJourneyConfiguration\(\)/,'Use the maintained runner configuration owner');
  const selected = lastStandJourneyConfiguration(profile ? { LAST_STAND_QUALIFICATION_PROFILE: profile } : {}).profileName;
  assert.equal(lastStandQualificationProfile(selected, 'linux').name, 'linux-functional');

  const steps = [...candidate.matchAll(/      - [\s\S]*?(?=\n      - |$)/g)];
  const setup = command => {
    const step = steps.find(item => item[0].includes(command));
    assert.ok(step, `Candidate requires ${command}`);
    assert.doesNotMatch(step[0], /continue-on-error|\|\|\s*(true|:)/);
    assert.deepEqual([...step[0].matchAll(/\n        if: ([^\n]+)/g)].map(match=>match[1]),
      ["matrix.suite == 'campaigns' || matrix.suite == 'tier'"],
      'Every Last Stand lane requires exactly the same non-optional setup');
    assert.ok(step.index < candidate.indexOf('      - name: Run the selected browser suite'),
      'Prerequisites must precede every candidate browser lane');
    return step;
  };
  const compiler = setup('sudo apt-get install --yes --no-install-recommends mono-mcs');
  assert.match(compiler[0], /\/usr\/bin\/mono --version/);
  assert.match(compiler[0], /\/usr\/bin\/mono \/usr\/lib\/mono\/4\.5\/mcs\.exe --version/);
  const evidence = setup('run: node scripts/ci/prepareLastStandEvidence.mjs');
  const sandbox = setup('run: node scripts/ci/prepareLastStandBrowser.mjs');
  assert.ok(evidence.index < sandbox.index, 'Evidence must exist before the sandbox probe');
  assert.doesNotMatch(candidate, /CHROME_DEVEL_SANDBOX|--no-sandbox|apparmor_restrict_unprivileged_userns/);
}

function assertReleaseWorkflow(ci, pages, generalConfig, productConfig, lobbySpec) {
  assert.match(ci, /Migration-history disposable Git regressions[\s\S]*node --test scripts\/checks\/migration_classification\.test\.mjs/);
  assert.match(ci, /Release-candidate policy and digest regressions[\s\S]*node --test scripts\/ci\/releaseCandidate\.test\.mjs scripts\/ci\/releaseWorkflow\.test\.mjs/);
  assert.doesNotMatch(pages, /pull_request_target|\n  push:/);
  assert.match(pages, /workflow_run:\n    workflows: \[CI\]\n    types: \[completed\]\n    branches: \[main\]/);
  const gate = pages.slice(pages.indexOf('\n  gate:'), pages.indexOf('\n  build:'));
  assert.match(gate, /github\.event\.workflow_run\.event == 'push'/);
  assert.match(gate, /github\.event\.action == 'completed'/);
  assert.match(gate, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(gate, /github\.event\.workflow_run\.head_branch == 'main'/);
  assert.match(gate, /github\.event\.workflow_run\.head_repository\.full_name == github\.repository/);
  assert.match(gate, /github\.event\.workflow_run\.repository\.full_name == github\.repository/);
  assert.match(gate, /ref: \$\{\{ github\.event_name == 'workflow_dispatch' && 'refs\/heads\/main' \|\| github\.sha \}\}/);
  assert.doesNotMatch(pages, /ref:.*workflow_run|run-id:.*workflow_run|artifact-ids:.*workflow_run/);
  assert.match(gate, /timeout-minutes: 5/);
  for (const id of ['build', 'candidate-test', 'candidate-matrix', 'freshness', 'publish', 'live-smoke']) {
    const block = pages.match(new RegExp(`\\n  ${id}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:|$)`))?.[1];
    assert.ok(block, `Missing job ${id}`);
    assert.match(block, /ref: \$\{\{ needs\.gate\.outputs\.expected_main_sha \}\}/);
  }
  assert.match(pages, /workflow_dispatch:[\s\S]*rollback_run_id:[\s\S]*rollback_source_sha:[\s\S]*expected_current_main_sha:[\s\S]*confirmation:/);
  assert.equal(pages.match(/npm run build/g)?.length, 1);
  assert.match(pages, /releaseCandidate\.mjs gate/);
  assert.match(pages, /required_ci_run_attempt: \$\{\{ steps\.release\.outputs\.required_ci_run_attempt \}\}/);
  assert.equal(pages.match(/github-pages-\$\{\{ github\.run_id \}\}/g)?.length, 2);
  assert.match(pages, /artifact-ids: \$\{\{ needs\.build\.outputs\.artifact_id \}\}/);
  assert.match(pages, /needs: \[gate, build, candidate-test, candidate-matrix, freshness\]/);
  assert.match(pages, /E2E_LIVE_URL: http:\/\/127\.0\.0\.1:4173\/\$\{\{ github\.event\.repository\.name \}\}\//);
  assert.match(pages, /VITE_BASE: \$\{\{ needs\.build\.outputs\.base_path \}\}/);
  assert.equal(pages.match(/VITE_SUPABASE_ANON_KEY: \$\{\{ secrets\.VITE_SUPABASE_ANON_KEY \}\}/g)?.length, 2);
  assert.match(pages, /npm run test:e2e -- --grep-invert "@live\|@last-stand" --workers=2/);
  assert.match(pages, /playwright test -c playwright\.product-completion\.config\.ts/);
  assert.match(pages, /artifact_name: github-pages-\$\{\{ github\.run_id \}\}/);
  const publishStart = pages.indexOf('\n  publish:');
  const smokeStart = pages.indexOf('\n  live-smoke:');
  const publish = pages.slice(publishStart, smokeStart);
  assert.match(publish, /pages: write/);
  assert.match(publish, /id-token: write/);
  assert.doesNotMatch(pages.slice(0, publishStart), /pages: write|id-token: write/);
  assert.doesNotMatch(pages, /needs\.build\.outputs\.supabase_origin/);
  assert.match(pages, /candidate_metadata_sha256: \$\{\{ steps\.built\.outputs\.candidate_metadata_sha256 \|\| steps\.rollback-meta\.outputs\.candidate_metadata_sha256 \}\}/);
  assert.match(pages, /CANDIDATE_METADATA_SHA256: \$\{\{ needs\.build\.outputs\.candidate_metadata_sha256 \}\}/);
  assert.match(pages, /E2E_EXPECTED_BACKEND_ORIGIN="\$\(node -e/);
  assert.match(publish, /if: github\.event_name == 'workflow_run'\n        run: node scripts\/ci\/releaseCandidate\.mjs revalidate-ci/);
  assert.match(publish, /REQUIRED_CI_RUN_ATTEMPT: \$\{\{ needs\.gate\.outputs\.required_ci_run_attempt \}\}/);
  assert.match(
    publish,
    /releaseCandidate\.mjs revalidate-ci[\s\S]*?\n      - id: deployment/,
  );
  assert.match(generalConfig, /process\.env\['E2E_DENY_EXTERNAL_NETWORK'\] === '1'/);
  assert.match(generalConfig, /server: 'http:\/\/127\.0\.0\.1:9'/);
  assert.match(productConfig, /process\.env\['E2E_LIVE_URL'\]/);
  assert.match(productConfig, /webServer: externalURL/);
  assert.match(productConfig, /process\.env\['E2E_DENY_EXTERNAL_NETWORK'\] === '1'/);
  assert.match(lobbySpec, /process\.env\['E2E_EXPECTED_BACKEND_ORIGIN'\]/);
  assert.match(lobbySpec, /candidate verification denies unmocked external traffic/);
}

const ci = readFileSync('.github/workflows/ci.yml', 'utf8').replace(/\r\n/g, '\n');
const pages = readFileSync('.github/workflows/deploy-pages.yml', 'utf8').replace(/\r\n/g, '\n');
const generalConfig = readFileSync('playwright.config.ts', 'utf8').replace(/\r\n/g, '\n');
const productConfig = readFileSync('playwright.product-completion.config.ts', 'utf8').replace(/\r\n/g, '\n');
const lobbySpec = readFileSync('e2e/lobby-layout.spec.ts', 'utf8').replace(/\r\n/g, '\n');

test('both historical qualification jobs materialize only the gated rollback SHA from the trusted checkout', () => {
  assert.ok(pages.includes('pre_webmcp_rollback_sha: ${{ steps.release.outputs.pre_webmcp_rollback_sha }}'));
  for (const [job, next, after, before] of [
    ['candidate-test', 'candidate-matrix', 'node scripts/ci/releaseCandidate.mjs verify client/dist', '      - name: Run the selected browser suite'],
    ['candidate-matrix', 'freshness', '      - name: Download all candidate Campaigns observations', '      - name: Verify complete source-bound candidate matrix'],
  ]) {
    const block = pages.split(`\n  ${job}:\n`)[1].split(`\n  ${next}:\n`)[0];
    const scope = block.split('      - name: Materialize authenticated rollback player sources\n');
    assert.equal(scope.length, 2);
    assert.ok(scope[0].includes(after) && scope[1].includes(before));
    assert.ok(scope[1].startsWith([
      '        run: node scripts/ci/prepareRollbackSource.mjs',
      '        env:',
      "          GH_TOKEN: ${{ github.event_name == 'workflow_dispatch' && github.token || '' }}",
      '          CANDIDATE_SOURCE_SHA: ${{ needs.gate.outputs.source_sha }}',
      '          PRE_WEBMCP_ROLLBACK_SHA: ${{ needs.gate.outputs.pre_webmcp_rollback_sha }}',
      '',
    ].join('\n')));
    assert.doesNotMatch(block, /ref: \$\{\{ (?:inputs|needs\.gate\.outputs\.source_sha)/);
  }
});

test('release graph gates and tests the exact trusted candidate', () => {
  assert.doesNotThrow(() => assertReleaseWorkflow(ci, pages, generalConfig, productConfig, lobbySpec));
});

test('Pages candidate runs the maintained Last Stand journey with Linux prerequisites and profile', () => {
  assertLastStandCandidateSetup(pages);
});

test('Pages rejects missing, incompatible or optional Last Stand candidate setup', () => {
  for (const [from, to] of [
    ['LAST_STAND_QUALIFICATION_PROFILE: linux-functional', 'LAST_STAND_QUALIFICATION_PROFILE: windows-player'],
    ['LAST_STAND_QUALIFICATION_PROFILE: linux-functional', 'OMITTED_PROFILE: linux-functional'],
    ['--no-install-recommends mono-mcs', '--no-install-recommends'],
    ['/usr/bin/mono --version', 'echo runtime skipped'],
    ['/usr/bin/mono /usr/lib/mono/4.5/mcs.exe --version', 'echo compiler skipped'],
    ['run: node scripts/ci/prepareLastStandEvidence.mjs', 'run: echo evidence skipped'],
    ['run: node scripts/ci/prepareLastStandBrowser.mjs', 'run: echo sandbox skipped'],
    ['run: node scripts/ci/prepareLastStandEvidence.mjs', "if: matrix.lane == 'product'\n        run: node scripts/ci/prepareLastStandEvidence.mjs"],
    ['run: node scripts/ci/prepareLastStandBrowser.mjs', 'continue-on-error: true\n        run: node scripts/ci/prepareLastStandBrowser.mjs'],
    ["if: matrix.suite == 'campaigns' || matrix.suite == 'tier'", "if: matrix.suite == 'campaigns'"],
    ["if: matrix.suite == 'campaigns' || matrix.suite == 'tier'", "if: matrix.suite == 'tier'"],
    ["if: matrix.suite == 'campaigns' || matrix.suite == 'tier'", 'if: false'],
  ]) {
    assert.notEqual(pages.replace(from, to), pages, `Mutation must apply: ${from}`);
    assert.throws(() => assertLastStandCandidateSetup(pages.replace(from, to)), from);
  }
});

test('policy rejects missing gates, untrusted triggers, and alternate artifacts', () => {
  const mutations = [
    pages.replace('needs: [gate, build, candidate-test, candidate-matrix, freshness]', 'needs: [build]'),
    pages.replace('needs: [gate, build, candidate-test, candidate-matrix, freshness]', 'needs: [gate, build, candidate-test, freshness]'),
    pages.replace('workflow_dispatch:', 'pull_request_target:\n  workflow_dispatch:'),
    pages.replace('types: [completed]', 'types: [requested]'),
    pages.replaceAll('ref: ${{ needs.gate.outputs.expected_main_sha }}', 'ref: refs/heads/main'),
    pages.replace('workflows: [CI]', 'workflows: [CodeQL]'),
    pages.replace("github.event.workflow_run.event == 'push'", 'true'),
    pages.replace("github.event.workflow_run.head_branch == 'main'", 'true'),
    pages.replace("github.event.workflow_run.conclusion == 'success'", 'true'),
    pages.replace('github.event.workflow_run.head_repository.full_name == github.repository', 'true'),
    pages.replace('github.event.workflow_run.repository.full_name == github.repository', 'true'),
    pages.replace("ref: ${{ github.event_name == 'workflow_dispatch' && 'refs/heads/main' || github.sha }}", 'ref: ${{ github.event.workflow_run.head_sha }}'),
    pages.replace('artifact-ids: ${{ needs.build.outputs.artifact_id }}', 'artifact-ids: ${{ github.event.workflow_run.id }}'),
    pages.replaceAll('github-pages-${{ github.run_id }}', 'github-pages-pr'),
    pages.replace('artifact-ids: ${{ needs.build.outputs.artifact_id }}', 'name: github-pages'),
    pages.replaceAll('npm run test:e2e -- --grep-invert "@live|@last-stand" --workers=2', 'echo skipped-general-suite'),
    pages.replace('npx playwright test -c playwright.product-completion.config.ts', 'echo skipped-product-suite'),
    pages.replace('node scripts/ci/releaseCandidate.mjs revalidate-ci', 'echo skipped-final-ci-check'),
    pages.replaceAll('CANDIDATE_METADATA_SHA256: ${{ needs.build.outputs.candidate_metadata_sha256 }}', 'CANDIDATE_METADATA_SHA256: omitted'),
  ];
  for (const mutated of mutations) {
    assert.notEqual(mutated,pages,'Every policy mutation must actually change the current workflow');
    assert.throws(() => assertReleaseWorkflow(ci, mutated, generalConfig, productConfig, lobbySpec));
  }
});

test('policy rejects a candidate config that silently rebuilds', () => {
  const mutated = productConfig.replace('webServer: externalURL', 'webServer: false && externalURL');
  assert.throws(() => assertReleaseWorkflow(ci, pages, generalConfig, mutated, lobbySpec));
});

test('policy rejects removal of the candidate-only external network deny boundary', () => {
  const mutated = generalConfig.replace("server: 'http://127.0.0.1:9'", "server: 'http://example.invalid:9'");
  assert.throws(() => assertReleaseWorkflow(ci, pages, mutated, productConfig, lobbySpec));
});

// Pages must not allocate an idle runner while the independent CI workflow runs.
test('ordinary Pages entry waits for completed CI without a push-triggered polling job', () => {
  assert.match(pages, /workflow_run:\n\s+workflows: \[CI\]\n\s+types: \[completed\]\n\s+branches: \[main\]/);
  assert.doesNotMatch(pages, /\n  push:/);
  assert.match(pages, /github\.event\.workflow_run\.event == 'push'/);
  assert.match(pages, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(pages, /github\.event\.workflow_run\.head_repository\.full_name == github\.repository/);
  assert.match(pages, /timeout-minutes: 5/);
});
