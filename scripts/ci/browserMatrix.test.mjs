import assert from 'node:assert/strict';
import test from 'node:test';
import * as journey from '../../e2e/helpers/lastStandJourney.mjs';
import {browserMatrix} from './browserMatrix.mjs';
import {tierJourneyControlGeometry} from '../../e2e/helpers/lastStandTierJourney.mjs';
import {assertLastStandMatrix,lastStandMatrixResultFiles} from './lastStandMatrixResult.mjs';
import {mkdtempSync,mkdirSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import * as partitionOwner from '../../e2e/helpers/lastStandMatrix.mjs';
import {assertDependencyFreeWaveGuards} from './lastStandDependencyFreeFixture.mjs';

const readJourneySource=()=>readFileSync('e2e/helpers/lastStandJourney.mjs','utf8').replace(/\r\n?/g,'\n');

test('matrix guards run before npm install without third-party packages',()=>{
  assertDependencyFreeWaveGuards(`
    await assert.rejects(import('typescript'),{code:'ERR_MODULE_NOT_FOUND'},'The isolated checkout genuinely lacks TypeScript');
    const {spawnSync}=await import('node:child_process');
    const {NODE_TEST_CONTEXT,...environment}=process.env;
    const result=spawnSync(process.execPath,['--test','--test-reporter=tap',
      '--test-skip-pattern=matrix guards run before npm install without third-party packages','scripts/ci/browserMatrix.test.mjs'],
      {cwd:process.cwd(),env:{...environment,NODE_PATH:''},encoding:'utf8',timeout:20000,maxBuffer:128*1024});
    assert.ifError(result.error);assert.equal(result.status,0,result.stderr||result.stdout);
    assert.match(result.stdout,/^# pass 18$/m);assert.match(result.stdout,/^# skipped 0$/m);
  `,{additionalSources:['scripts/ci/browserMatrix.test.mjs','scripts/ci/browserMatrix.mjs',
    'scripts/ci/lastStandDependencyFreeFixture.mjs','scripts/ci/lastStandMatrixResult.mjs','scripts/ci/lastStandQualification.mjs',
    'scripts/ci/lastStandWaveMatrixResult.mjs','scripts/ci/lastStandWaveQualification.mjs']});
});

test('startup routing has an independent owner instead of repeating on every gameplay shard',()=>{
  const {include:lanes}=browserMatrix();
  assert.equal(lanes.length,18,'Startup routing and entry captures must leave the gameplay critical path');
  assert.deepEqual(lanes.filter(l=>l.journey_section==='entry').map(l=>[l.lane,l.journey_shard]),[['last-stand-12','']]);
  assert.deepEqual(partitionOwner.lastStandJourneySection('entry',{host:'linux',profile:'linux-functional'}),
    {name:'entry',entry:true,lifecycle:false,recovery:false});
  assert.throws(()=>partitionOwner.lastStandJourneySection('entry',{host:'linux',profile:'linux-functional',shard:'1/10'}));
});

test('independent recovery runs beside lifecycle while preserving every original viewport',()=>{
  const {include:lanes}=browserMatrix(),campaigns=lanes.filter(l=>l.suite==='campaigns');
  assert.equal(campaigns.length,12,'Independent recovery cannot remain serial on the lifecycle critical path');
  assert.deepEqual(campaigns.filter(l=>l.journey_section==='lifecycle').map(l=>l.journey_shard),
    Array.from({length:10},(_,i)=>`${i+1}/10`));
  assert.deepEqual(campaigns.filter(l=>l.journey_section==='recovery').map(l=>l.journey_shard),
    ['']);
  assert.equal(typeof partitionOwner.lastStandJourneySection,'function');
  const scope={host:'linux',profile:'linux-functional',shard:'1/10'};
  assert.deepEqual(partitionOwner.lastStandJourneySection(undefined,scope),{name:'full',entry:true,lifecycle:true,recovery:true});
  assert.deepEqual(partitionOwner.lastStandJourneySection('lifecycle',scope),{name:'lifecycle',entry:false,lifecycle:true,recovery:false});
  assert.deepEqual(partitionOwner.lastStandJourneySection('recovery',{...scope,shard:undefined}),{name:'recovery',entry:false,lifecycle:false,recovery:true});
  for(const value of ['',null,'skip','full','recovery; skip'])
    assert.throws(()=>partitionOwner.lastStandJourneySection(value,scope));
  for(const changed of [{host:'win32'},{profile:'windows-player'},{shard:'1/10'}])
    assert.throws(()=>partitionOwner.lastStandJourneySection('recovery',{...scope,shard:undefined,...changed}));
  assert.throws(()=>partitionOwner.lastStandJourneySection('lifecycle',{...scope,shard:undefined}));
});

test('Campaigns viewport partitions cover all ten profiles without a full-proof claim', () => {
  assert.equal(typeof journey.lastStandViewportPartition, 'function',
    'The measured serial viewport loops need an explicit, closed partition owner');
  const whole = journey.lastStandViewportPartition(undefined, {host:'linux', profile:'linux-functional'});
  const pieces = Array.from({length:10}, (_,i) => journey.lastStandViewportPartition(`${i+1}/10`,
    {host:'linux',profile:'linux-functional'}));
  assert.equal(whole.shard, null);
  assert.deepEqual(pieces.flatMap(p=>p.viewports), whole.viewports);
  assert.deepEqual(pieces.flatMap(p=>p.entryViewports), whole.entryViewports);
  assert.deepEqual(pieces.flatMap(p=>p.phaseViewports),whole.phaseViewports,
    'Partition exactly the original five-phase matrix, without expanding its scope');
  assert.ok(pieces.every(p=>p.captureViewport===whole.captureViewport),
    'Gameplay stays at its original standard viewport; only existing layout inspections are sharded');
  for(const value of ['', '0/10', '11/10', '1/9', '01/10', '1', '1/10; echo bad'])
    assert.throws(()=>journey.lastStandViewportPartition(value,{host:'linux',profile:'linux-functional'}));
  assert.throws(()=>journey.lastStandViewportPartition('1/10',{host:'win32',profile:'windows-player'}));
});

// Inert unit fixtures only. These never become browser or qualification evidence.
function matrixFixture() {
  const head='a'.repeat(40),inputs={'unit-fixture.mjs':'b'.repeat(64)};
  const checks=['unfinished reload abandoned without award','ordinary defeat successfully saved one pending award',
    'pending defeat in actual browser-local storage','successful pending defeat survives reload',
    'one Claim pays exactly one salvage','one salvage commits Cannon Attack level1',
    'purchase reload retains permanent level and spent balance','same first foe one-hit defeated by real 30 damage',
    'background terminal produces one persisted manual result','background Claim cannot award twice',
    '.loader.js: real Retry recovered genuine scene','.wasm: real Retry recovered genuine scene',
    'corrupt bytes preserved by Retry','blocked writes recover through real Retry','pause stops combat ticks',
    'no unclassified browser/Unity/shader/request errors in any scope'].map(name=>({name,pass:true}));
  const served=Object.fromEntries(Array.from({length:17},(_,i)=>[`unit-runtime-${i}`,{sha256:'c'.repeat(64),bytes:1}]));
  const recoveryNames=new Set(['.loader.js: real Retry recovered genuine scene','.wasm: real Retry recovered genuine scene',
    'corrupt bytes preserved by Retry','blocked writes recover through real Retry']);
  const entryRoutes=[['retired save cannot promote a removed campaign','first-salvo'],
    ['remembered retired campaign selects Last Stand','last-stand'],
    ['legacy Ash Road route selects Last Stand','last-stand'],['remembered Skirmishes','standard'],
    ['Return before remembered Ash Road','last-stand'],['validated ST1 before remembered Ash Road','imported-challenge'],
    ['invite before validated ST1','online'],['invite before explicit Return','online'],['rejoin before validated ST1','online'],
    ['invalid mixed signals recover retired selection','last-stand'],['invalid Return spelling recovers retired selection','last-stand']]
    .map(([name,selected])=>({name,selected}));
  const entryChecks=['global fresh startup remains Skirmishes','zero Unity runtime payload before ordinary launch',
    'entry loss disclosure is rendered','entry disclosure names no-award unfinished loss',
    'unfinished Return abandoned without award','unfinished reload abandoned without award',
    'retired campaign has no library entry','retired campaign has no start or resume entry',
    'retired campaign bytes preserved through native Last Stand Return','native Return offers only Last Stand',
    'no unclassified browser/Unity/shader/request errors in any scope'];
  const unfinishedActions=[['Deploy','deploy'],['ConfirmCancel','confirmation-cancel'],['SettingsClose','menu-close'],
    ['ConfirmProceed','abandon'],['Deploy','deploy']].map(([name,action])=>({name,action,x:0,y:0}));
  const unfinishedTrace=[...unfinishedActions.flatMap(a=>['pointerdown','pointerup'].map(kind=>({kind,area:'gameplay',
    button:0,target:'unity-canvas',x:a.x,y:a.y,focused:true,hidden:false}))),
    ...['keydown','keyup','keydown','keyup'].map(kind=>({kind,area:'outer',code:'Enter',target:'last-stand-return'}))];
  const reports=Array.from({length:12},(_,i)=>{
    const section=i<10?'lifecycle':i===10?'recovery':'entry',shard=i<10?`${i+1}/10`:null;
    const partition=journey.lastStandViewportPartition(shard??undefined,{host:'linux',profile:'linux-functional'});
    const profiles=section==='entry'?partition.entryViewports:section==='recovery'?partition.phaseViewports:partition.viewports;
    const screenshots=profiles.flatMap(selected=>{
      const viewport=selected.name;
      const labels=section==='entry'?['entry']:section==='recovery'?['storage-corrupt','storage-blocked','loader-fault','wasm-fault']:
        ['layout-garage','layout-workshop',...(i<5?['garage','battle','result','workshop','background-result']:[])];
      return labels.map(label=>{const phase=label.replace('layout-','');return {file:label==='entry'?`entry-${viewport}.png`:
        label.startsWith('layout-')?`layout-${viewport}-${phase}-0.png`:`${phase}-${viewport}.png`,
        viewport:{width:selected.width,height:selected.height},sha256:'e'.repeat(64),load:1,
        scope:phase.endsWith('-fault')?phase:'healthy',
        state:{load:1,timeOrigin:1000,phase:phase==='background-result'?'result':phase.startsWith('storage-')?'garage':phase},
        layout:{load:1,timeOrigin:1000,phase:phase==='background-result'?'result':phase.startsWith('storage-')?'garage':phase}};});
    });
    return {status:'pass',qualification:{host:'linux',profile:'linux-functional',functional:'viewport-section-pass'},
      viewport_partition:{shard,section,viewports:section==='lifecycle'?profiles.map(v=>v.name):[],
        phase_viewports:section==='entry'?[]:partition.phaseViewports.map(v=>v.name),
        entry_viewports:section==='entry'?profiles.map(v=>v.name):[],gameplay_viewport:section!=='recovery'?'standard':null},
      binding:{current_head:head,portable_text_inputs:inputs,served,served_after:served},
      checks:section==='entry'?entryChecks.map(name=>({name,pass:true})):checks.filter(c=>c.name==='no unclassified browser/Unity/shader/request errors in any scope' ||
        (section==='recovery'?recoveryNames.has(c.name):!recoveryNames.has(c.name) && c.name!=='unfinished reload abandoned without award')),screenshots,
      ...(section==='entry'?{routes:entryRoutes,input_trace:journey.validateGameplayInput(unfinishedTrace,unfinishedActions),
        actions:unfinishedActions,
        retired_campaign_preservation:{before_sha256:'f'.repeat(64),after_launch_sha256:'f'.repeat(64),
          native_return:'observed unchanged',retirement:'observed Last Stand only'},campaign_entry:profiles.map(viewport=>({viewport,
        order:['last-stand'],bounds:{x:0,y:0,width:100,height:44}}))}:{})};
  });
  return {reports,expected:{head,inputs}};
}

test('classic matrix admits the current purchase observation and rejects incorrect wallet, level or damage',async()=>{
  const run=(gameKey,check,savedWave)=>journey.purchaseJourneyCannon({gameKey,check,savedWave});
  for(const fault of [null,{wallet:1},{level:0},{cannonDamage:20}]){
    const sample=matrixFixture(),observations=[];
    await run(async(name,action)=>{
      assert.equal(name,'ShopCard_cannonAttackBuy');assert.equal(action,'purchase');
      return {wallet:0,level:1,cannonDamage:30,...fault};
    },(pass,name)=>observations.push({name,pass}),{credits:2});
    assert.equal(observations.length,1);
    assert.equal(observations[0].name,'two salvage commits Cannon Attack level1');
    // Keep the classic contract fixture intact while checking the current observation.
    for(const report of sample.reports.filter(r=>r.viewport_partition.section==='lifecycle'))
      report.checks=report.checks.concat(observations);
    if(fault)assert.throws(()=>assertLastStandMatrix(sample.reports,sample.expected),/Every assertion must pass/);
    else assert.doesNotThrow(()=>assertLastStandMatrix(sample.reports,sample.expected));
  }
});

test('matrix qualification requires all actual branches, profiles and exact source/runtime bindings', () => {
  const {reports,expected}=matrixFixture();
  const result=assertLastStandMatrix(reports,expected);
  assert.equal(result.status,'pass');assert.equal(result.shards.length,12);
  assert.match(result.scope,/no Windows\/media qualification/);
  const faults=[
    reports=>reports.pop(),reports=>reports.push(reports[0]),reports=>{reports[9]=reports[0];},
    reports=>{reports[0].binding.current_head='d'.repeat(40);},
    reports=>{reports[0].binding.portable_text_inputs={};},
    reports=>{reports[0].binding.served_after={};},
    reports=>{reports[0].qualification.functional='pass';},
    reports=>{reports[0].qualification.host='win32';},
    reports=>{reports[0].status='failed';},
    reports=>{reports[0].error='real failure';},
    reports=>{reports[0].checks[0].pass=false;},
    reports=>{reports[0].checks=reports[0].checks.filter(c=>c.name!=='background Claim cannot award twice');},
    reports=>{reports[0].screenshots.shift();},
    reports=>{reports[0].screenshots[0].viewport.width=1;},
    reports=>{reports[0].screenshots[0].state.phase='result';},
    reports=>{reports[0].screenshots[0].layout.phase='result';},
    reports=>{reports[0].screenshots[0].layout.load=2;},
    reports=>{const c=reports[0].screenshots[0];delete c.load;delete c.state.load;delete c.layout.load;},
    reports=>{reports[0].screenshots[0].layout.timeOrigin=2000;},
    reports=>{reports[10].screenshots.at(-1).scope='healthy';},
    reports=>{reports[10].viewport_partition.section='lifecycle';},
    reports=>{reports[10].viewport_partition.shard='6/10';},
    reports=>{reports[0].viewport_partition.section='full';},
    reports=>{reports[0].viewport_partition.viewports=['wrong'];},
    reports=>{reports[0].viewport_partition.phase_viewports=[];},
    reports=>{reports[0].viewport_partition.gameplay_viewport='wide';},
  ];
  for(const fault of faults){const sample=structuredClone(matrixFixture());fault(sample.reports);
    assert.throws(()=>assertLastStandMatrix(sample.reports,sample.expected));}
});

test('independent unfinished exits have one required entry owner instead of repeating every gameplay journey',()=>{
  const {reports,expected}=matrixFixture();
  assert.doesNotThrow(()=>assertLastStandMatrix(reports,expected));
  assert.ok(reports.slice(0,10).every(r=>!r.checks.some(c=>c.name==='unfinished reload abandoned without award')));
  assert.ok(reports[11].checks.some(c=>c.name==='unfinished reload abandoned without award'));
});

test('recovery qualification refuses every missing original fault profile and branch',()=>{
  const baseline=matrixFixture(),recovery=baseline.reports[10];
  for(const capture of recovery.screenshots){
    const sample=structuredClone(baseline);
    sample.reports[10].screenshots=sample.reports[10].screenshots.filter(s=>s.file!==capture.file);
    assert.throws(()=>assertLastStandMatrix(sample.reports,sample.expected),capture.file);
  }
  for(const check of recovery.checks){
    const sample=structuredClone(baseline);
    sample.reports[10].checks=sample.reports[10].checks.filter(c=>c.name!==check.name);
    assert.throws(()=>assertLastStandMatrix(sample.reports,sample.expected),check.name);
  }
});

test('historical entry aggregate retains its archived confirmed Return action contract',()=>{
  const actions=[['Deploy','deploy'],['ConfirmCancel','confirmation-cancel'],['SettingsClose','menu-close'],
    ['ConfirmProceed','abandon'],['Deploy','deploy']];
  const baseline=matrixFixture();
  assert.deepEqual(baseline.reports[11].actions.map(a=>[a.name,a.action]),actions);
  assert.doesNotThrow(()=>assertLastStandMatrix(baseline.reports,baseline.expected));
  for(const fault of [r=>r.actions.splice(1,1),r=>r.actions.push({...r.actions[0]}),
    r=>r.actions.reverse(),r=>{r.actions[1].action='abandon';},
    r=>{r.input_trace.actions=2;},r=>{r.input_trace.observed_edges=4;},r=>{r.input_trace.outer_keyboard_edges=2;}]){
    const sample=structuredClone(baseline);fault(sample.reports[11]);
    assert.throws(()=>assertLastStandMatrix(sample.reports,sample.expected));
  }
});

test('entry qualification requires every original routing case and actual reachable viewport capture',()=>{
  const baseline=matrixFixture(),entry=baseline.reports[11];
  const faults=[
    r=>r.routes.push({...r.routes[0]}),r=>r.routes[0].selected='wrong',r=>r.campaign_entry.pop(),
    r=>r.campaign_entry[0].viewport.width=1,r=>r.campaign_entry[0].order=['ash-road','last-stand'],
    r=>r.campaign_entry[0].bounds.width=43,r=>r.campaign_entry[0].bounds.x=2000,
    r=>r.campaign_entry[0].bounds.y=2000,r=>r.campaign_entry[0].bounds.width='100',
    r=>r.input_trace.actions=1,r=>r.input_trace.observed_edges=2,r=>r.input_trace.matched=false,
    r=>r.input_trace.outer_keyboard_edges=0,r=>r.actions.pop(),r=>r.actions[0].name='Seed',
    r=>r.retired_campaign_preservation.native_return='unexecuted-in-lifecycle-section',
    r=>r.retired_campaign_preservation.retirement='unexecuted-in-lifecycle-section',
    r=>r.retired_campaign_preservation.after_launch_sha256='d'.repeat(64),
    r=>r.campaign_entry[0].order.push('ash-road'),
    r=>r.screenshots[0].load=0,r=>r.screenshots[0].scope='loader-fault',
    r=>r.viewport_partition.entry_viewports=[],r=>r.viewport_partition.phase_viewports=['approved-standard'],
  ];
  for(const expected of entry.routes)faults.push(r=>r.routes=r.routes.filter(v=>v.name!==expected.name));
  for(const capture of entry.screenshots)faults.push(r=>r.screenshots=r.screenshots.filter(v=>v.file!==capture.file));
  for(const check of entry.checks)faults.push(r=>r.checks=r.checks.filter(v=>v.name!==check.name));
  for(const fault of faults){
    const sample=structuredClone(baseline);fault(sample.reports[11]);
    assert.throws(()=>assertLastStandMatrix(sample.reports,sample.expected));
  }
});

test('section ownership and six guarded call sites preserve Windows and disjoint Linux coverage',()=>{
  // Parse the bounded guarded blocks with Node's built-in parser, without
  // evaluating them. Direct owner tests establish admission; this is not
  // browser execution or proof of behavior inside the guarded branches.
  const source=readJourneySource();
  const commonStart=source.indexOf('    if(section.entry || section.lifecycle){');
  const entryStart=source.indexOf('    if(section.entry){',commonStart);
  const preparationStart=source.indexOf('    if(section.entry || section.lifecycle){',entryStart);
  const entryEnd=source.indexOf('    // Loaded after this module is initialized:',preparationStart);
  const exitsStart=source.indexOf('    if(section.entry){',entryEnd);
  const mainStart=source.indexOf('    if(section.lifecycle){',exitsStart);
  const recoveryStart=source.indexOf('    if(section.recovery){',mainStart);
  const recoveryEnd=source.indexOf("    scope='healthy';\n    report.input_trace=",recoveryStart);
  const bounds=[[commonStart,entryStart],[entryStart,preparationStart],[preparationStart,entryEnd],
    [exitsStart,mainStart],[mainStart,recoveryStart],[recoveryStart,recoveryEnd]];
  const blocks=bounds.map(([start,end])=>{
    assert.ok(start>=0&&end>start&&end-start<128*1024,'One bounded complete section block');
    return source.slice(start,end);
  });
  const conditions=blocks.map(block=>{
    const guard=block.match(/^\s*if\((section\.[^\n]+)\)\{/);assert.ok(guard,'An explicit section guard owns the block');
    // Appending else requires the captured block to end at its complete if,
    // not inside its body or after an unrelated trailing statement.
    assert.doesNotThrow(()=>new Script('(async function(section){\n'+block+'\nelse {}\n})'));
    return guard[1].replace(/\s/g,'');
  });
  const expectedConditions=['section.entry||section.lifecycle','section.entry','section.entry||section.lifecycle',
    'section.entry','section.lifecycle','section.recovery'];
  assert.deepEqual(conditions,expectedConditions);
  assert.equal([...source.matchAll(/^    if\(section\.(?:entry|lifecycle|recovery)[^\n]*\)\{/gm)].length,6,
    'Every common, entry, lifecycle and recovery block has one declared owner');
  const first=blocks.map(block=>block.slice(block.indexOf('{')+1).trimStart());
  assert.match(first[0],/^await\s+goto\(''\)/);
  assert.match(first[1],/^const\s+routeCases\s*=\s*\[/);
  assert.match(first[2],/^await\s+page\.setViewportSize\(/);
  assert.match(first[3],/^await\s+gameClick\('Deploy','deploy'\)/);
  assert.match(first[4],/^report\.effects_only_audio\s*=\s*await\s+configureEffectsOnlyJourneyAudio\(/);
  assert.match(first[5],/^if\(!section.lifecycle\)\{\s*await\s+goto\(''\)/);
  assert.match(first[5],/for\(const extension of \['\.loader\.js','\.wasm'\]\)\{\s*scope=[^\n]+;\s*const manifest=JSON\.parse\(readFileSync\(/);
  for(const [host,profile,name,expected]of [
    ['win32','windows-player',undefined,[0,1,2,3,4,5]],
    ['linux','linux-functional',undefined,[0,1,2,3,4,5]],
    ['linux','linux-functional','entry',[0,1,2,3]],
    ['linux','linux-functional','lifecycle',[0,2,4]],
    ['linux','linux-functional','recovery',[5]],
  ]){
    const section=partitionOwner.lastStandJourneySection(name,{host,profile,shard:name==='lifecycle'?'1/10':undefined});
    const admitted=conditions.flatMap((condition,index)=>{
      const enabled=condition==='section.entry||section.lifecycle'?section.entry||section.lifecycle:
        section[condition.slice('section.'.length)];
      return enabled?[index]:[];
    });
    assert.deepEqual(admitted,expected,host+' '+(name??'full')+' owns exactly its declared guarded operations');
  }
});

test('CI browser allocation contains every disjoint suite and exactly four general shards', () => {
  const {include:lanes}=browserMatrix();
  assert.equal(lanes.length,18);
  assert.equal(new Set(lanes.map(l=>l.lane)).size,18);
  assert.deepEqual(lanes.filter(l=>l.suite==='core').map(l=>l.shard),[1,2,3,4]);
  assert.equal(lanes.filter(l=>l.suite==='product').length,1);
  assert.equal(lanes.filter(l=>l.suite==='tier').length,1);
  assert.deepEqual(lanes.filter(l=>l.suite==='campaigns' && l.journey_section==='lifecycle').map(l=>l.journey_shard),
    Array.from({length:10},(_,i)=>`${i+1}/10`));
  const whole=journey.lastStandViewportPartition();
  assert.deepEqual(whole.viewports.map(v=>[v.name,v.width,v.height]),[
    ['approved-standard',1366,768],['approved-wide',1920,1080],['approved-portrait',390,844],
    ['approved-landscape',844,390],['approved-compact',720,640],['wide',1600,900],
    ['standard',1280,720],['compact',800,600],['narrow-landscape',568,320],['portrait',390,844],
  ]);
});

test('transport discovery counts journeys and retains failures without counting sandbox results', t => {
  const root=mkdtempSync(join(tmpdir(),'singedterra-matrix-discovery-'));
  const directories=['journey-current-a','journey-current-b','ci-browser-sandbox-owned'];
  t.after(()=>{for(const name of directories){unlinkSync(join(root,name,'result.json'));rmdirSync(join(root,name));}rmdirSync(root);});
  for(const name of directories){mkdirSync(join(root,name));writeFileSync(join(root,name,'result.json'),
    JSON.stringify({status:name.endsWith('-b')?'failed':'pass'}));}
  assert.deepEqual(lastStandMatrixResultFiles(root).sort(),directories.slice(0,2).map(name=>join(root,name,'result.json')).sort());
});

test('native Return inspects the Last Stand-only library without launching retired code', async () => {
  for(const items of [['last-stand'],['last-stand','ash-road'],[]]) {
    const report={retired_campaign_preservation:{}};
    const run=journey.verifyRetiredCampaignReturn({
      report,selected:async item=>assert.equal(item,'last-stand'),check:(value,name)=>assert.ok(value,name),
      page:{locator:()=>({evaluateAll:async fn=>fn(items.map(item=>({dataset:{commandItem:item}})))})},
    });
    if(items.length!==1)await assert.rejects(run,/native Return offers only Last Stand/);
    else {await run;assert.equal(report.retired_campaign_preservation.retirement,'observed Last Stand only');}
  }
  const viewport={width:1280,height:720},operations=[];
  const state={load:1,timeOrigin:1000,scope:'healthy',phase:'garage',saveState:'ready',hasCheckpoint:true};
  const layout={...state,controls:[{name:'Deploy',label:'RESUME RUN',active:true,interactable:true}]};
  await journey.resumeReturnedJourney({captureViewport:viewport,
    states:[state],layouts:[layout],report:{},
    resize:async actual=>{assert.equal(actual,viewport);operations.push('resize');},
    gameClick:async(name,action)=>{assert.deepEqual(operations,['resize'],
      'The next Unity deployment restores the canonical profile after native Return');
      assert.deepEqual([name,action],['Deploy','resume']);operations.push('resume');}});
  assert.deepEqual(operations,['resize','resume']);

});

test('resize measures controls only after the browser and Unity have settled on the same viewport', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const viewport={width:1280,height:720}, box={x:0,y:104,width:1280,height:616};
  const wide={width:1920,height:976};
  async function run({dpr=1, transition=false, reflow=false, stale=false, foreign=false, targetHeight=44}={}) {
    const backing={width:box.width*dpr,height:box.height*dpr};
    const layout=(size,height,width)=>({...size,load:1,timeOrigin:foreign?101:100,coordinates:'top-left',
      controls:[{name:'Menu',active:true,interactable:true,x:0,y:0,width,height}],shopControls:[],settingsControls:[]});
    const previous=layout(wide,48,56),current=layout(backing,targetHeight*dpr,52*dpr);
    const layouts=[transition||stale?previous:reflow?layout(backing,40.698,52):current];
    let samples=0,measurements=0;
    const page={
      setViewportSize:async actual=>assert.deepEqual(actual,viewport),waitForTimeout:async()=>{},
      locator:()=>({evaluate:async read=>{
        samples++;
        const pixels=stale || (transition && samples===1)?wide:backing;
        if((transition || reflow) && !stale && samples===3)layouts.push(current);
        const element={...pixels,getBoundingClientRect:()=>box};
        return runInNewContext('('+read.toString()+')(element)',{element,innerWidth:1280,innerHeight:720,
          devicePixelRatio:dpr,performance:{timeOrigin:100},requestAnimationFrame:frame=>frame(samples*200)});
      }}),
      evaluate:async()=>({width:1280,height:720,scrollWidth:1280,scrollHeight:720,nav:{bottom:104},
        link:{x:0,y:0,right:44,bottom:44},loss:{x:0,y:44,right:44,bottom:88}}),
    };
    const {resize}=journey.createJourneyActions({page,layouts,load:1,keyboardFocus:async()=>{},check:(ok,name)=>assert.ok(ok,name),
      geometry:async()=>{measurements++;tierJourneyControlGeometry(layouts.at(-1),box);}});
    const result=resize(viewport,{capture:false}).then(()=>null,error=>error);
    for(let step=0;step<9;step++){await new Promise(done=>setImmediate(done));t.mock.timers.tick(50);}
    t.mock.timers.tick(8_000);
    return {error:await result,measurements,records:layouts.length};
  }
  assert.deepEqual(await run({transition:true}),{error:null,measurements:1,records:2});
  assert.deepEqual(await run({reflow:true}),{error:null,measurements:1,records:2});
  assert.deepEqual(await run({dpr:2}),{error:null,measurements:1,records:1});
  const small=await run({targetHeight:43});
  assert.match(small.error.message,/44 CSS pixel target: Menu/);assert.equal(small.measurements,1);
  for(const invalid of [{stale:true},{foreign:true}]) {
    const result=await run(invalid);
    assert.match(result.error.message,/canvas.*layout/i);assert.equal(result.measurements,0);
  }
});

test('actual HUD geometry reads CSS bounds and backing pixels in one DOM snapshot', async () => {
  for(const fault of [undefined,'hidden','collapsed','zero-area','backing-size']) {
    let reads=0;
    const box={x:0,y:0,width:fault==='zero-area'?0:1280,height:720},element={width:fault==='backing-size'?1290:1280,height:720,
      getBoundingClientRect:()=>box};
    const layout={coordinates:'top-left',width:1280,height:720,
      controls:[{name:'Menu',x:10,y:10,width:44,height:44,active:true,interactable:true}],shopControls:[],settingsControls:[],graphics:[]};
    const {geometry}=journey.createJourneyActions({check:(ok,name)=>assert.ok(ok,name),layouts:[layout],trace:[],load:1,
      page:{viewportSize:()=>({width:1280,height:720}),locator:()=>({
        boundingBox:async()=>{reads++;return fault==='hidden'?null:box;},
        evaluate:async fn=>{reads++;return runInNewContext('('+fn.toString()+')(element)',{element,
          document:{hidden:false,hasFocus:()=>true,activeElement:element},performance:{timeOrigin:1000,now:()=>42},
          getComputedStyle:()=>({visibility:fault==='hidden'?'hidden':fault==='collapsed'?'collapse':'visible'})});},
      })}});
    const run=geometry('Menu');
    if(fault)await assert.rejects(run);
    else {const result=await run;assert.equal(result.item.name,'Menu');assert.equal(result.canvas.width,1280);
      assert.deepEqual(JSON.parse(JSON.stringify(result.documentState)),{timeOrigin:1000,t:42,focused:true});
      assert.equal(reads,1,'Separate CSS/backing reads add a slow renderer roundtrip to every geometry check');}
  }
});

test('actual phase inspection captures once while preserving geometry and focus checks',async()=>{
  const viewport={name:'standard',width:1280,height:720},captures=[];let geometry=0,focus=0,frame=0;
  const {phaseMatrix}=journey.createJourneyActions({
    assert,check:(ok,name)=>assert.ok(ok,name),states:[{phase:'garage',paused:false}],
    load:1,layouts:[{width:1280,height:616,load:1,timeOrigin:100}],report:{screenshots:[]},
    matrix:{viewports:[],phaseViewports:[viewport],captureViewport:viewport},captureViewport:viewport,
    geometry:async()=>{geometry++;},keyboardFocus:async()=>{focus++;},screenshot:async name=>{captures.push(name);},
    page:{setViewportSize:async()=>{},viewportSize:()=>viewport,waitForTimeout:async()=>{},
      locator:()=>({evaluate:async()=>({width:1280,height:720,backingWidth:1280,backingHeight:616,
        expectedBackingWidth:1280,expectedBackingHeight:616,origin:100,frame:frame+=400})}),evaluate:async()=>({width:1280,height:720,
        scrollWidth:1280,scrollHeight:720,nav:{bottom:80},link:{x:0,y:0,right:40,bottom:40},loss:{x:50,y:0,right:100,bottom:40}})},
  });
  await phaseMatrix('garage');
  assert.equal(geometry,1);assert.equal(focus,1);
  assert.deepEqual(captures,['garage-standard'],'Phase metadata needs one fresh native capture, not a duplicate layout image');
});

test('actual journey check journals every observation without rewriting the growing report each time',()=>{
  let clock=0,observerError;const snapshots=[],journal=[],report={status:'running',checks:[],inert_payload:'x'.repeat(5000)};
  const check=journey.createJourneyCheck({
    report,resultPath:'owned-result.json',now:()=>clock,
    throwObserverFailure:()=>{if(observerError)throw observerError;},
    writeSnapshot:(_path,value)=>snapshots.push(JSON.parse(JSON.stringify(value))),
    append:(_path,bytes)=>journal.push(JSON.parse(bytes)),
  });
  for(let i=0;i<50;i++)check(true,'observed-'+i,{i});
  assert.equal(snapshots.length,1,'Do not repeatedly serialize a growing multi-megabyte report inside one sampling interval');
  assert.equal(journal.length,50);assert.equal(report.checks.length,50);
  assert.deepEqual(journal.map(row=>row.name),Array.from({length:50},(_,i)=>'observed-'+i));
  assert.throws(()=>check(false,'intentional failure'),/intentional failure/);
  assert.equal(snapshots.length,2);assert.equal(snapshots.at(-1).checks.at(-1).pass,false);
  assert.equal(journal.at(-1).pass,false,'A failed assertion must be durably retained before throwing');
  clock=1000;check(true,'later observation');assert.equal(snapshots.length,3);
  observerError=new Error('prior observer failure');
  assert.throws(()=>check(true,'cannot admit observation'),error=>error===observerError);
  assert.equal(journal.length,52);
  const appendError=new Error('owned journal disk failure');
  const failedCheck=journey.createJourneyCheck({
    report:{status:'running',checks:[]},resultPath:'owned-result.json',now:()=>0,
    throwObserverFailure:()=>{},append:()=>{throw appendError;},
    writeSnapshot:()=>assert.fail('A journal failure cannot be hidden by a passing snapshot'),
  });
  assert.throws(()=>failedCheck(true,'must fail persistence'),error=>error===appendError);
});

test('polling snapshot deferral retains journals, failed snapshots and outcome cadence',()=>{
  const report={checks:[]},journal=[],snapshots=[];let clock=0,appendError;
  const check=journey.createJourneyCheck({report,resultPath:'inert-result',now:()=>clock,throwObserverFailure:()=>{},
    append:(_path,line)=>{if(appendError)throw appendError;journal.push(JSON.parse(line));},
    writeSnapshot:(_path,value)=>snapshots.push(structuredClone(value))});
  check(true,'first clock',{t:1},{snapshot:false});clock=10000;
  check(true,'next clock',{t:2},{snapshot:false});
  assert.equal(journal.length,2);assert.equal(snapshots.length,0);
  check(true,'admitted counters',{tick:132});
  assert.equal(snapshots.length,1);assert.deepEqual(snapshots[0].checks,journal);
  assert.throws(()=>check(false,'invalid clock',{t:0},{snapshot:false}),/invalid clock/);
  assert.equal(snapshots.length,2);assert.deepEqual(snapshots[1].checks,journal);
  assert.equal(journal.at(-1).pass,false,'Snapshot deferral cannot suppress a failed check');
  appendError=new Error('journal unavailable');
  assert.throws(()=>check(true,'cannot admit without journal',{}, {snapshot:false}),error=>error===appendError);
  assert.equal(snapshots.length,2);assert.equal(journal.length,4);
});
