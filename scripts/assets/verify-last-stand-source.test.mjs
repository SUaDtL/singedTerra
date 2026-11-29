import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { verifyLastStandPayload } from './verify-last-stand.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function fixture(windowsOrder = false) {
  const repo = mkdtempSync(join(tmpdir(), 'last-stand-source-'));
  const root = join(repo, 'client/public/last-stand');
  mkdirSync(join(root, 'Build'), { recursive: true });
  const html = '<a id="last-stand-return" href="../#campaigns/last-stand">Return to Campaigns</a><a id="retry">Retry</a>';
  writeFileSync(join(root, 'index.html'), html);
  const files = {};
  for (const suffix of ['loader.js', 'framework.js', 'data', 'wasm']) {
    const name = `Build/game.${suffix}`; writeFileSync(join(root, name), suffix); files[name] = sha(suffix);
  }
  for (const name of ['Unity/Assets/model.cs', 'Unity/ProjectSettings/settings.asset',
    'Unity/Packages/manifest.json', 'Unity/Packages/com.unity.render-pipelines.universal/package.json',
    'Unity/Packages/com.unity.render-pipelines.universal/Shader.shader', 'Tools/build_web.py','Tools/unity_shader_log.py','Tools/unity_build_resources.py','Tools/make_web_entry.py','Tools/web-index-template.html']) {
    const path = join(repo, 'campaign-unity', name); mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, name.endsWith('package.json') ? '{"version":"17.3.0"}' : 'source\n');
  }
  const sourceFiles = {};
  function inventory(dir) {
    for (const entry of readdirSync(dir, {withFileTypes:true})) {
      const path=join(dir,entry.name);
      if(entry.isDirectory()) inventory(path);
      else sourceFiles[path.slice(join(repo,'campaign-unity').length+1).replaceAll('\\','/')] = {mode:'lf-text',sha256:sha(readFileSync(path,'utf8').replaceAll('\r\n','\n'))};
    }
  }
  inventory(join(repo,'campaign-unity'));
  const ordered = Object.fromEntries(Object.entries(sourceFiles).sort(([a],[b])=>windowsOrder ? (a.toLowerCase()<b.toLowerCase()?-1:1) : (a<b?-1:1)));
  const closure = {roots:['Unity/Assets','Unity/ProjectSettings','Unity/Packages'],explicitFiles:['Tools/build_web.py','Tools/unity_shader_log.py','Tools/unity_build_resources.py'],files:Object.fromEntries(Object.entries(ordered).filter(([name])=>!['Tools/make_web_entry.py','Tools/web-index-template.html'].includes(name))),sha256:sha(JSON.stringify(ordered))};
  closure.sha256=sha(JSON.stringify(closure.files));
  const wrapperFiles=Object.fromEntries(Object.entries(ordered).filter(([name])=>['Tools/make_web_entry.py','Tools/web-index-template.html'].includes(name)));
  const toolchain={editorVersion:'6000.3.27f2',urpVersion:'17.3.0',files:{'Unity.exe':{mode:'raw',sha256:sha('editor')}}};
  toolchain.sha256=sha(JSON.stringify(toolchain.files));
  const receipt={schema:'singedterra-last-stand-export/v2',status:'pass',complete:true,build:'Web-fixture',
    scene:'Assets/Scenes/LastStandPrototype.unity',sourceBeforeSha256:closure.sha256,sourceAfterSha256:closure.sha256,
    sourceFiles:closure.files,wrapperFiles,toolchain,artifacts:{...files,'index.html':sha(html)},wrapperSha256:sha(html)};
  const docs=join(repo,'campaign-unity/docs/last-stand-web'); mkdirSync(docs,{recursive:true});
  const receiptText=JSON.stringify(receipt); writeFileSync(join(docs,'receipt-sanitized.json'),receiptText);
  const vendorFiles=Object.fromEntries(Object.entries(ordered).filter(([name])=>name.startsWith('Unity/Packages/com.unity.render-pipelines.universal/')));
  const lock={schema:'singedterra-last-stand-source/v2',complete:true,closure,wrapperFiles,toolchain,
    receiptSha256:sha(receiptText),vendor:{path:'Unity/Packages/com.unity.render-pipelines.universal',version:'17.3.0',sha256:sha(JSON.stringify(vendorFiles))}};
  const lockText=JSON.stringify(lock); writeFileSync(join(docs,'source-lock.json'),lockText);
  writeFileSync(join(root, 'asset-manifest.json'), JSON.stringify({schema:'singedterra-last-stand-web/v1',
    source:{build:'Web-fixture',receipt:'campaign-unity/docs/last-stand-web/receipt-sanitized.json',receiptSha256:sha(receiptText),
      sourceLockSha256:sha(lockText),sourceInventorySha256:closure.sha256,originalIndexSha256:sha(html)},
    wrapperSha256:sha(html),files}));
  return {repo, root, files};
}
for (const [label, name] of [['source', 'Unity/Assets/model.cs'], ['tool', 'Tools/build_web.py'], ['resource owner', 'Tools/unity_build_resources.py'],
  ['vendor', 'Unity/Packages/com.unity.render-pipelines.universal/Shader.shader'],
  ['unexpected package', 'Unity/Packages/new.json']]) {
  test(`fresh export admission rejects ${label} drift`, () => {
    const { repo, root } = fixture();
    try {
      writeFileSync(join(repo, 'campaign-unity', name), 'changed');
      assert.throws(() => verifyLastStandPayload(root, repo), /source|receipt|inventory|closure/i);
    } finally { rmSync(repo, {recursive:true,force:true}); }
  });
}

test('verified complete pin admits absent ignored vendor without claiming inspection', () => {
  const {repo, root}=fixture();
  try {
    rmSync(join(repo,'campaign-unity/Unity/Packages/com.unity.render-pipelines.universal'),{recursive:true});
    assert.equal(verifyLastStandPayload(root,repo).files,4);
  } finally {rmSync(repo,{recursive:true,force:true});}
});
for (const [name, change] of [
  ['missing resource owner', (repo)=>rmSync(join(repo,'campaign-unity/Tools/unity_build_resources.py'))],
  ['missing pin', (repo)=>rmSync(join(repo,'campaign-unity/docs/last-stand-web/source-lock.json'))],
  ['changed pin', (repo)=>writeFileSync(join(repo,'campaign-unity/docs/last-stand-web/source-lock.json'),'{}')],
  ['partial vendor', (repo)=>rmSync(join(repo,'campaign-unity/Unity/Packages/com.unity.render-pipelines.universal/Shader.shader'))],
  ['wrapper source', (repo)=>writeFileSync(join(repo,'campaign-unity/Tools/make_web_entry.py'),'changed')],
]) {
  test(`fresh export admission rejects ${name}`, () => {
    const {repo,root}=fixture();
    try {change(repo);assert.throws(()=>verifyLastStandPayload(root,repo),/source|receipt|closure|inventory|wrapper|ENOENT/i);}
    finally {rmSync(repo,{recursive:true,force:true});}
  });
}

test('admits recorded Windows mixed-case inventory ordering', () => {
  const {repo, root} = fixture(true);
  try { assert.doesNotThrow(() => verifyLastStandPayload(root, repo)); }
  finally { rmSync(repo, {recursive:true, force:true}); }
});

test('current wrapper binding admits refresh without rewriting export pins', () => {
  const {repo,root}=fixture();
  try {
    const manifestPath=join(root,'asset-manifest.json');
    const manifest=JSON.parse(readFileSync(manifestPath));
    const receipt=JSON.parse(readFileSync(join(repo,'campaign-unity/docs/last-stand-web/receipt-sanitized.json')));
    const wrapperPath=join(repo,'campaign-unity/Tools/make_web_entry.py');
    writeFileSync(wrapperPath,'changed wrapper input');
    manifest.wrapperFiles={...receipt.wrapperFiles,'Tools/make_web_entry.py':{mode:'lf-text',sha256:sha('changed wrapper input')}};
    const html='<a id="last-stand-return" href="../#campaigns/last-stand">Return to Campaigns</a><a id="retry">Retry</a> refreshed';
    writeFileSync(join(root,'index.html'),html);manifest.wrapperSha256=sha(html);
    writeFileSync(manifestPath,JSON.stringify(manifest));
    assert.doesNotThrow(()=>verifyLastStandPayload(root,repo));
    writeFileSync(wrapperPath,'unbound drift');
    assert.throws(()=>verifyLastStandPayload(root,repo),/wrapper source/);
  } finally {rmSync(repo,{recursive:true,force:true});}
});

test('portable wrapper refresh verifies the candidate before publishing either file', () => {
  const {repo,root,files}=fixture();
  try {
    const tools=join(repo,'campaign-unity/Tools');
    for (const name of ['make_web_entry.py','web-index-template.html'])
      copyFileSync(new URL('../../campaign-unity/Tools/'+name,import.meta.url),join(tools,name));
    const verifier=join(repo,'scripts/assets');
    mkdirSync(verifier,{recursive:true});
    for (const name of ['verify-last-stand.mjs','verify-last-stand-source.mjs'])
      copyFileSync(new URL(name,import.meta.url), join(verifier,name));
    const call=(probe='')=>spawnSync('python',['-B','-c',[
      'from pathlib import Path', 'import sys, os', 'import package_last_stand_web as pack',
      'repo = Path(sys.argv[1])', probe, 'pack.refresh_packaged_wrapper(repo)',
    ].join('\n'),repo],
      {cwd:new URL('../../campaign-unity/Tools/',import.meta.url), encoding:'utf8'});
    const index=join(root,'index.html'),manifest=join(root,'asset-manifest.json');
    const oldIndex=readFileSync(index),oldManifest=readFileSync(manifest);
    for (const directory of [join(repo,'client'),join(repo,'client/public'),root]) {
      const saved=join(repo,'original-directory');
      renameSync(directory,saved);
      try {
        symlinkSync(saved,directory,process.platform==='win32'?'junction':'dir');
        const rejected=call();
        assert.notEqual(rejected.status,0);
        assert.match(rejected.stderr,/directory|linked/i);
        assert.deepEqual(readFileSync(index),oldIndex);
        assert.deepEqual(readFileSync(manifest),oldManifest);
      } finally {
        unlinkSync(directory);
        renameSync(saved,directory);
      }
    }
    for (const [name,timing] of [['make_web_entry.py','after_verify'],['web-index-template.html','after_render']]) {
      const path=join(tools,name),original=readFileSync(path);
      const rejected=call([
        'run = pack.subprocess.run',
        'render = pack.render_web_entry',
        'def change():',
        '    path = repo / "campaign-unity" / "Tools" / '+JSON.stringify(name),
        '    path.write_bytes(path.read_bytes() + b"\\n")',
        'def after_run(argv, **kwargs):',
        '    result = run(argv, **kwargs)',
        '    if (argv[0] == "node") == '+(timing==='after_verify'?'True':'False')+': change()',
        '    return result',
        'def after_cached_render(*args):',
        '    result = render(*args)',
        timing==='after_render'?'    change()':'    pass',
        '    return result',
        'pack.subprocess.run, pack.render_web_entry = after_run, after_cached_render',
      ].join('\n'));
      assert.notEqual(rejected.status,0);
      assert.deepEqual(readFileSync(index),oldIndex);
      assert.deepEqual(readFileSync(manifest),oldManifest);
      writeFileSync(path,original);
    }
    const publicDir=join(repo,'client/public'),moved=join(repo,'previous-public');
    const redirected=call([
      'run = pack.subprocess.run',
      'def after_verification(argv, **kwargs):',
      '    result = run(argv, **kwargs)',
      '    if argv[0] == "node":',
      "        run(['node','-e',\"const f=require('node:fs'); const [a,b]=process.argv.slice(1); f.renameSync(a,b); f.symlinkSync(b,a,process.platform==='win32'?'junction':'dir')\",str(repo/'client/public'),str(repo/'previous-public')],check=True)",
      '    return result',
      'pack.subprocess.run = after_verification',
    ].join('\n'));
    try {
      assert.notEqual(redirected.status,0);
      assert.match(redirected.stderr,/directory|linked/i);
      assert.deepEqual(readFileSync(join(moved,'last-stand/index.html')),oldIndex);
      assert.deepEqual(readFileSync(join(moved,'last-stand/asset-manifest.json')),oldManifest);
    } finally {
      unlinkSync(publicDir);
      renameSync(moved,publicDir);
    }
    for (const path of [join(root,'Build/game.wasm'),join(repo,'campaign-unity/Unity/Assets/model.cs'),
      join(repo,'campaign-unity/docs/last-stand-web/receipt-sanitized.json')]){
      const original=readFileSync(path);
      writeFileSync(path,Buffer.concat([original,Buffer.from('changed')]));
      assert.notEqual(call().status,0);
      assert.deepEqual(readFileSync(index),oldIndex);
      assert.deepEqual(readFileSync(manifest),oldManifest);
      writeFileSync(path,original);
    }
    const run=call('pack.render_web_entry = lambda *args: sys.exit("used the cached renderer")');
    assert.equal(run.status,0,run.stderr);
    assert.match(readFileSync(index,'utf8'),/singedterra_campaign_state/);
    const fresh=JSON.parse(readFileSync(manifest));
    assert.deepEqual(fresh.files,files);
    assert.deepEqual(fresh.source,JSON.parse(oldManifest).source);
    assert.doesNotThrow(()=>verifyLastStandPayload(root,repo));
    // Simulate an interruption between the two atomic replacements.
    writeFileSync(manifest,oldManifest);
    assert.equal(call().status,0);
    assert.deepEqual(JSON.parse(readFileSync(manifest)),fresh);
  } finally {rmSync(repo,{recursive:true,force:true});}
});
