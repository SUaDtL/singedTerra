import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {LAST_STAND_JOURNEY_INPUTS} from '../../e2e/helpers/lastStandJourney.mjs';
import * as journey from '../../e2e/helpers/lastStandJourney.mjs';
import {WAVE_JOURNEY_INPUTS,hashWaveJourneyInputs} from '../../e2e/helpers/lastStandWaveJourney.mjs';
import {currentQualificationInputs} from './lastStandQualification.mjs';
import {idleWaveFields,abandonedWaveSave} from './lastStandWaveSaveFixtures.mjs';
import {WAVE_ORACLE_SOURCES,CURRENT_WAVE_EDITION,COMBAT_DEPTH_WAVE_EDITION,waveOracleProfileKeys} from '../../e2e/helpers/lastStandWaveOracle.mjs';
import {lastStandViewportPartition,LAST_STAND_ENTRY_ROUTES} from '../../e2e/helpers/lastStandMatrix.mjs';
import {assertLastStandWaveMatrix,WAVE_ENTRY_ACTIONS} from './lastStandWaveMatrixResult.mjs';
import {assertCombinedWaveQualification,assertWaveBinding,assertWaveLifecycle,assertWaveTerminals,verifyWaveFiles,currentWaveExpected,WAVE_CONTRACT,WAVE_RUNTIME_KEYS,
  WAVE_LIFECYCLE_CHECKS,WAVE_ENTRY_CHECKS,WAVE_RECOVERY_CHECKS,WAVE_ERROR_CHECK} from './lastStandWaveQualification.mjs';

// Inert contract fixtures only. They are never browser reports or acceptance.
const hash='a'.repeat(64),head='b'.repeat(40),clone=value=>structuredClone(value);
const profiles=waveOracleProfileKeys();
const source=readFileSync(new URL('../../e2e/helpers/lastStandJourney.mjs',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const controlInputPaths=['e2e/helpers/lastStandControlReveal.mjs','e2e/helpers/lastStandTierJourney.mjs',
  'campaign-unity/Tools/contracts/last-stand-observation-v1.json',
  'campaign-unity/Tools/contracts/last-stand-observation-v2.json'];

test('rollback matrix binds the selected Git player while preserving the complete current Unity export',t=>{
  const root=resolve(import.meta.dirname,'../..'),temporary=mkdtempSync(join(tmpdir(),'last-stand-reference-'));
  t.after(()=>rmSync(temporary,{recursive:true,force:true}));
  const history=join(temporary,'history'),bare=join(temporary,'bare');
  mkdirSync(join(history,'client/public/last-stand'),{recursive:true});
  mkdirSync(join(history,'campaign-unity/Tools'),{recursive:true});
  const git=(...args)=>execFileSync('git',['-c','core.autocrlf=false','-c','core.hooksPath='+join(temporary,'no-hooks'),
    '-C',history,...args],{encoding:'utf8'}).trim();
  git('init','--quiet','--template=');
  const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
  const wrapper=Buffer.from('<html>Earlier player</html>\n');
  const manifest=JSON.parse(readFileSync(join(root,'client/public/last-stand/asset-manifest.json'),'utf8'));
  for(const [name,contents] of Object.entries({'Tools/make_web_entry.py':"raise RuntimeError('fixture must stay data')\n",
    'Tools/web-index-template.html':'<canvas></canvas>\n'})){
    writeFileSync(join(history,'campaign-unity',name),contents);
    manifest.wrapperFiles[name]={mode:'lf-text',sha256:digest(contents)};
  }
  manifest.wrapperSha256=digest(wrapper);
  const manifestBytes=Buffer.from(JSON.stringify(manifest)+'\n');
  writeFileSync(join(history,'client/public/last-stand/asset-manifest.json'),manifestBytes);
  writeFileSync(join(history,'client/public/last-stand/index.html'),wrapper);
  git('add','--','campaign-unity/Tools','client/public/last-stand');
  const commit=()=>{git('-c','user.name=Test','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','--quiet','-m','fixture');return git('rev-parse','HEAD');};
  const source=commit();
  git('clone','--quiet','--bare','--local',history,bare);
  const environment={LAST_STAND_ROLLBACK_GIT_DIR:bare,CANDIDATE_SOURCE_SHA:source};
  const current=currentWaveExpected(root,{}),rollback=currentWaveExpected(root,environment);
  assert.equal(rollback.runtime.manifest_sha256,digest(manifestBytes));
  assert.deepEqual(rollback.served['index.html'],{sha256:digest(wrapper),bytes:wrapper.length});
  assert.notEqual(rollback.runtime.wrapper_sha256,current.runtime.wrapper_sha256);
  const {'index.html':currentIndex,...currentRuntime}=current.served;
  const {'index.html':earlierIndex,...earlierRuntime}=rollback.served;
  assert.deepEqual(earlierRuntime,currentRuntime);
  assert.deepEqual(rollback.waveSources,current.waveSources);
  assert.throws(()=>journey.assertServedBytes({status:200,bytes:wrapper},currentIndex.sha256));
  assert.throws(()=>journey.assertServedBytes({status:200,bytes:readFileSync(join(root,'client/public/last-stand/index.html'))},earlierIndex.sha256));
  assert.throws(()=>currentWaveExpected(root,{...environment,CANDIDATE_SOURCE_SHA:'0'.repeat(40)}),/commit/);
  assert.throws(()=>currentWaveExpected(root,{CANDIDATE_SOURCE_SHA:source}),/together/);
  assert.throws(()=>currentWaveExpected(root,{LAST_STAND_ROLLBACK_GIT_DIR:bare}),/together/);
  assert.throws(()=>currentWaveExpected(root,{...environment,LAST_STAND_ROLLBACK_GIT_DIR:join(history,'.git')}),/Bare rollback/);
  const corruptions=[
    [value=>{value.wrapperSha256='0'.repeat(64);},/wrapper bytes differ/],
    [value=>{value.wrapperFiles['Tools/make_web_entry.py'].sha256='0'.repeat(64);},/wrapper source differs/],
    [value=>{delete value.wrapperFiles['Tools/web-index-template.html'];},/source inventory differs/],
    [value=>{value.source.receiptSha256='0'.repeat(64);},/export, runtime or source pins differ/],
    [value=>{delete value.files[Object.keys(value.files)[0]];},/export, runtime or source pins differ/],
  ];
  for(const [mutate,expectedError] of corruptions){
    const changed=structuredClone(manifest);
    mutate(changed);
    writeFileSync(join(history,'client/public/last-stand/asset-manifest.json'),JSON.stringify(changed)+'\n');
    git('add','--','client/public/last-stand/asset-manifest.json');
    const selected=commit();
    git('--git-dir='+bare,'fetch','--quiet','--no-tags',history,selected);
    git('--git-dir='+bare,'update-ref','HEAD',selected);
    assert.throws(()=>currentWaveExpected(root,{...environment,CANDIDATE_SOURCE_SHA:selected}),expectedError);
  }
});

test('current wave reader admits the complete packaged inventory and rejects missing, extra or changed served leaves',()=>{
  const expected={...expectedFixture(),...currentWaveExpected()},report=baseReport(expected);
  const check=value=>assertWaveBinding(value,expected,'linux','linux-functional','viewport-section-pass');
  assert.doesNotThrow(()=>check(report));
  for(const key of ['served','served_after'])for(const fault of ['missing','extra','changed']){
    const broken=clone(report),files=broken.binding[key],path=Object.keys(files)[0];
    if(fault==='missing')delete files[path];
    else if(fault==='extra')files['TemplateData/unexpected.png']={sha256:hash,bytes:1};
    else files[path]={...files[path],sha256:'0'.repeat(64)};
    assert.throws(()=>check(broken),undefined,key+':'+fault);
  }
});

test('journey preflight admits only the complete genuine export instead of a historical file count',()=>{
  const statement=source.match(/^    check\(.+,'complete .* public runtime inventory'\);$/m)?.[0];
  assert.ok(statement,'Actual journey inventory assertion is present');
  const check=(condition,message)=>assert.ok(condition,message);
  const admit=new Function('manifest','receipt','check','assert',statement);
  const manifest=JSON.parse(readFileSync('client/public/last-stand/asset-manifest.json','utf8'));
  const receipt=JSON.parse(readFileSync(manifest.source.receipt,'utf8'));
  assert.doesNotThrow(()=>admit(manifest,receipt,check,assert));
  for(const fault of ['missing','extra','changed']){
    const broken=clone(manifest),path=Object.keys(broken.files)[0];
    if(fault==='missing')delete broken.files[path];
    else if(fault==='extra')broken.files['TemplateData/unexpected.png']=hash;
    else broken.files[path]='0'.repeat(64);
    assert.throws(()=>admit(broken,receipt,check,assert),undefined,fault);
  }
});

test('journey cleanup checks drift for every admitted current runtime leaf',()=>{
  const statement=source.match(/        if\(Object.keys\(report.binding.served\).length===[\s\S]+?else report.served_recheck_scope=[^\n]+/)?.[0];
  assert.ok(statement,'Actual final served-byte comparison is present');
  const verify=new Function('report','manifest','assert',statement);
  const manifest=JSON.parse(readFileSync('client/public/last-stand/asset-manifest.json','utf8'));
  const served=currentWaveExpected().served,report={binding:{served,served_after:clone(served)}};
  verify(report,manifest,assert);assert.equal(report.served_recheck_scope,undefined);
  report.binding.served_after[Object.keys(served)[0]].sha256='0'.repeat(64);
  assert.throws(()=>verify(report,manifest,assert),/Served runtime bytes drifted/);
});

for(const path of controlInputPaths)test('source closure: wave producer binds actual '+path,()=>{
  const recorded=hashWaveJourneyInputs();
  assert.equal(recorded[path],createHash('sha256').update(readFileSync(resolve(path))).digest('hex'),
    'Wave input recorder must include the actual consumed input: '+path);
});

test('source closure: current wave reader rejects omitted or changed control input bindings',()=>{
  const expected={...expectedFixture(),inputs:currentQualificationInputs()},report=baseReport(expected);
  const check=r=>assertWaveBinding(r,expected,'linux','linux-functional','viewport-section-pass');
  assert.doesNotThrow(()=>check(report));
  for(const path of controlInputPaths)for(const fault of ['omitted','changed','invalid','raw-omitted','raw-invalid']){
    const broken=clone(report);
    if(fault==='omitted')delete broken.binding.portable_text_inputs[path];
    if(fault==='changed')broken.binding.portable_text_inputs[path]='0'.repeat(64);
    if(fault==='invalid')broken.binding.portable_text_inputs[path]='invalid hash';
    if(fault==='raw-omitted')delete broken.binding.input_files[path];
    if(fault==='raw-invalid')broken.binding.input_files[path]='invalid hash';
    assert.throws(()=>check(broken),undefined,fault+' '+path);
  }
});
// Reduced from the failed native checkpoint-reload capture: wallet 6, workshop,
// inactive Deploy and active Redeploy both labelled RESUME RUN. Inert guards only.
function deploymentFixture(phase='workshop',hasCheckpoint=true){
  const state={load:19,timeOrigin:1792728632683.2,scope:'healthy',phase,saveState:'ready',wallet:6,hasCheckpoint,t:100};
  const layout={load:state.load,timeOrigin:state.timeOrigin,scope:state.scope,phase,t:110,
    controls:['Deploy','Redeploy'].map(name=>({name,label:hasCheckpoint?'RESUME RUN':'DEPLOY',
      active:name===(phase==='garage'?'Deploy':'Redeploy'),interactable:true}))};
  return {state,layout};
}
test('deployment control binds observed phase, checkpoint intent and the exact current layout',()=>{
  assert.equal(typeof journey.lastStandDeploymentControl,'function');
  for(const phase of ['garage','workshop'])for(const checkpoint of [true,false]){
    const value=deploymentFixture(phase,checkpoint);
    assert.equal(journey.lastStandDeploymentControl(value.state,value.layout),phase==='garage'?'Deploy':'Redeploy');
  }
  for(const mutate of [v=>v.layout.phase='garage',v=>v.layout.load++,v=>v.layout.timeOrigin++,v=>v.layout.scope='other',
    v=>v.state.phase=v.layout.phase='battle',v=>v.state.saveState='failed',v=>v.state.hasCheckpoint='true',
    v=>v.layout.controls.forEach(c=>c.active=true),v=>v.layout.controls.forEach(c=>c.active=false),
    v=>{v.layout.controls[0].active=true;v.layout.controls[0].interactable=false;},
    v=>v.layout.controls[1].interactable=false,v=>v.layout.controls[1].name='Deploy',v=>v.layout.controls[1].label='DEPLOY',
    v=>v.layout.controls.push({...v.layout.controls[1]})]){
    const value=deploymentFixture();mutate(value);assert.throws(()=>journey.lastStandDeploymentControl(value.state,value.layout));
  }
});
test('actual earned checkpoint, purchase and terminal reload callers choose the observed primary control',async()=>{
  for(const index of [0,1,2]){
    const invoke=(gameClick,states,layouts)=>journey.deployObservedJourney({gameClick,states,layouts},index===0?'resume':'deploy');
    for(const phase of ['garage','workshop']){
      const value=deploymentFixture(phase,index===0),observed=[];
      await invoke(async(...args)=>observed.push(args),[value.state],[value.layout],journey.lastStandDeploymentControl);
      assert.deepEqual(observed,[[phase==='garage'?'Deploy':'Redeploy',index===0?'resume':'deploy']]);
      value.layout.phase='battle';
      await assert.rejects(invoke(()=>assert.fail('Mismatched layout must refuse before pointer input'),
        [value.state],[value.layout],journey.lastStandDeploymentControl));
    }
  }
});
test('native Return resumes through the current phase control after resize and rejects invalid observations',async()=>{
  for(const phase of ['workshop','garage']){
    const value=deploymentFixture(phase),states=[],layouts=[],report={},actions=[];
    await journey.resumeReturnedJourney({captureViewport:{width:1280,height:720},states,layouts,report,
      resize:async()=>{states.push(value.state);layouts.push(value.layout);},
      gameClick:async(...args)=>actions.push(args)});
    assert.deepEqual(actions,[[phase==='garage'?'Deploy':'Redeploy','resume']]);
    assert.deepEqual(report.return_resume,value);
  }
  for(const mutate of [v=>v.layout.phase='garage',v=>v.layout.load++,v=>v.layout.controls[1].interactable=false,
    v=>v.layout.controls.forEach(c=>c.active=true),v=>v.state.hasCheckpoint=false]){
    const value=deploymentFixture();mutate(value);
    await assert.rejects(journey.resumeReturnedJourney({captureViewport:{width:1280,height:720},
      states:[value.state],layouts:[value.layout],report:{},resize:async()=>{},
      gameClick:async()=>assert.fail('Invalid Return state must refuse pointer input')}));
  }
});

test('entry aggregate binds the resume action to its observed phase and preserved checkpoint',()=>{
  for(const phase of ['workshop','garage']){
    const {reports,expected}=matrixFixture(),entry=reports[11],observed=deploymentFixture(phase);
    observed.state.wallet=phase==='garage'?0:2;observed.state.runId=1;
    entry.return_resume=observed;
    const saved=JSON.parse(entry.lifecycle[0].saved);saved.credits=observed.state.wallet;entry.lifecycle[0].saved=JSON.stringify(saved);
    entry.actions[2].name=phase==='garage'?'Deploy':'Redeploy';
    entry.actions[2].resolved_layout={load:observed.state.load,timeOrigin:observed.state.timeOrigin,phase,t:120};
    assert.doesNotThrow(()=>assertLastStandWaveMatrix(reports,expected));
    for(const mutate of [e=>delete e.return_resume,e=>e.actions[2].name=phase==='garage'?'Redeploy':'Deploy',
      e=>e.return_resume.state.wallet++,e=>e.return_resume.state.runId++,e=>e.return_resume.layout.timeOrigin++,
      e=>{e.return_resume.state.load++;e.return_resume.layout.load++;},
      e=>{e.return_resume.state.timeOrigin++;e.return_resume.layout.timeOrigin++;},
      e=>e.return_resume.layout.t=121,
      e=>e.return_resume.layout.controls.forEach(c=>c.active=false)]){
      const broken=clone(reports);mutate(broken[11]);assert.throws(()=>assertLastStandWaveMatrix(broken,expected));
    }
  }
});

test('wave matrix requires exact resume control and keeps earned post-abandon garage distinct',()=>{
  const {reports,expected}=matrixFixture();assert.doesNotThrow(()=>assertLastStandWaveMatrix(reports,expected));
  const resume=rows=>rows.flatMap(r=>r.screenshots).find(s=>s.file.startsWith('resume-ready-'));
  const abandoned=rows=>rows.flatMap(r=>r.screenshots).find(s=>s.file.startsWith('garage-after-abandon-'));
  for(const mutate of [r=>resume(r).layout.controls[0].name='Deploy',r=>resume(r).layout.controls[0].active=false,
    r=>resume(r).layout.controls.push({...resume(r).layout.controls[0]}),r=>resume(r).layout.scope='other',
    r=>resume(r).state.wallet=0,r=>abandoned(r).state.hasCheckpoint=true,
    r=>abandoned(r).layout.controls[0].name='Redeploy',
    r=>{abandoned(r).state.phase=abandoned(r).layout.phase='workshop';}]){
    const copy=clone(reports);mutate(copy);assert.throws(()=>assertLastStandWaveMatrix(copy,expected));
  }
});
test('current matrix rejects missing admitted clock evidence instead of falling back to archived timing',()=>{
  const {reports,expected}=matrixFixture();
  for(const mutate of [e=>delete e.clock,e=>delete e.after.clockPending,e=>e.clock.elapsed_ms++,
    e=>{delete e.resumed.clockTimestamp;delete e.after.clockTimestamp;delete e.resumed.wave;delete e.after.wave;},
    e=>e.after.tick++,e=>e.after.clockTimestamp+=.05]){
    const copy=clone(reports);mutate(copy[0].lifecycle.find(r=>r.kind==='explicit-pause').evidence);
    assert.throws(()=>assertLastStandWaveMatrix(copy,expected));
  }
});
function expectedFixture(){return {head,inputs:Object.fromEntries(LAST_STAND_JOURNEY_INPUTS.map(p=>[p,hash])),
  runtime:Object.fromEntries(WAVE_RUNTIME_KEYS.map(p=>[p,p==='build'?'inert-test-build':hash])),
  served:Object.fromEntries(Array.from({length:17},(_,i)=>[`file-${i}`,{sha256:hash,bytes:1}])),
  waveSources:Object.fromEntries(WAVE_ORACLE_SOURCES.map(p=>[p,hash]))};}
function resumeFixture(){
  const encounter={rulesVersion:'last-stand-waves-v1',tier:1,fitting:1,wave:1,completedWave:1,tick:201,hull:114,kills:6,committedCannonDamage:20};
  const saved={...idleWaveFields(),credits:2,lastFinalizedRunId:0,checkpoint:{runId:1,encounter},pendingDefeat:null};
  const resumed={action:'resume',t:100,load:2,timeOrigin:1000,phase:'battle',saveState:'ready',runId:1,activeTier:1,
    fittingId:'repair',profileVersion:encounter.rulesVersion,hasCheckpoint:true,checkpointBlocked:false,
    checkpointWave:1,completedWave:1,wave:2,tick:201,hull:114,kills:6,cannonDamage:20,wallet:2,pendingRunId:0,paused:true,speed:0};
  return {kind:'checkpoint-resume',saved,resumed,stable:{...resumed,action:'menu',t:1300},stored:clone(saved),observedClock:{t:1301,timeOrigin:1000}};
}
function backgroundFixture(){
  const {before,after}=clone(intervalFixture().evidence),rules=CURRENT_WAVE_EDITION.rulesVersion;
  after.loop={...after.loop,profileVersion:rules,contentVersion:CURRENT_WAVE_EDITION.contentVersion,economyVersion:CURRENT_WAVE_EDITION.economyVersion,fittingId:'repair',cannonDamage:30,wallet:1};
  const checkpointState={...after.loop,t:220,action:'session',phase:'battle',saveState:'ready',paused:true,speed:0,
    pendingRunId:0,hasCheckpoint:true,checkpointBlocked:false,tick:3,wave:2,completedWave:1,checkpointWave:1,wallet:2};
  const saved={...idleWaveFields({runId:19,profileVersion:9}),credits:2,pendingDefeat:null,
    skills:{intel:0,copies:[0,0,0,0,0,0],loadout:[],firstAwards:[]},checkpoint:{runId:19,
    contentVersion:CURRENT_WAVE_EDITION.contentVersion,shop:{version:3,tier:1,fitting:1,economyVersion:CURRENT_WAVE_EDITION.economyVersion},
    loadout:{primary:'repair',secondary:null},combatResearch:{armorPiercing:0,areaControl:0,fieldEngineering:0},
    skills:{loadout:[],ranks:[0,0,0,0,0,0]},
    skillState:{spentMask:0,overdriveUntilTick:0,minefieldArmed:false,minefieldDamage:0},
    buildcraft:{arcShots:0,arcDamage:16,nextArcTick:1,shield:0,shieldCapacity:0,shieldRestored:0,shieldAbsorbed:0,nextShieldRechargeTick:20,lastShieldHitTick:0},
    encounter:{tier:1,fitting:1,rulesVersion:rules,tick:2,wave:1,completedWave:1,committedCannonDamage:30,
      mortarShots:0,railgunShots:0,nextMortarTick:1,nextRailgunTick:1,mortarDamage:18,railgunDamage:40}}};
  return {kind:'background-wave',interval:{begin:100,recovered:195,before},after,checkpointState,saved};
}
test('saved background checkpoint wave must name its cleared cohort',()=>{
  const good=backgroundFixture();assert.equal(journey.validateBackgroundCheckpoint(good),true);
  const broken=clone(good);broken.saved.checkpoint.encounter.wave=999;
  assert.throws(()=>journey.validateBackgroundCheckpoint(broken));
});

test('current background checkpoint requires the complete neutral Skills edition',()=>{
  const good=backgroundFixture();assert.equal(journey.validateBackgroundCheckpoint(good),true);
  for(const change of [s=>s.version=8,s=>delete s.skills,s=>delete s.checkpoint.skills,
    s=>delete s.checkpoint.skillState,s=>s.skills.copies[0]=1,s=>s.checkpoint.skillState.spentMask=1]){
    const broken=clone(good);change(broken.saved);
    assert.throws(()=>journey.validateBackgroundCheckpoint(broken),undefined,String(change));
  }
});
test('background armament counts may advance beyond the durable cleared boundary',()=>{
  const value=backgroundFixture();
  value.saved.checkpoint.encounter.fitting=3;value.saved.checkpoint.loadout.primary='mortar';value.saved.checkpoint.shop.fitting=3;value.saved.checkpoint.encounter.mortarShots=1;
  value.after.fitting='mortar';value.after.loop.fittingId='mortar';value.checkpointState.fittingId='mortar';
  value.after.loop.mortarShots=2;value.checkpointState.mortarShots=2;
  assert.equal(journey.validateBackgroundCheckpoint(value),true);
  const mixed=clone(value);mixed.checkpointState.contentVersion='last-stand-content-v1';
  assert.throws(()=>journey.validateBackgroundCheckpoint(mixed));
});
test('background checkpoint witness keeps running progression separate and rejects mismatched paused save boundaries',()=>{
  const good=backgroundFixture();assert.notEqual(good.after.loop.wallet,good.saved.credits);
  assert.equal(journey.validateBackgroundCheckpoint(good),true);
  const report=lifeReport(expectedFixture());assert.doesNotThrow(()=>assertWaveLifecycle(report));
  for(const mutate of [r=>delete r.checkpointState,r=>r.checkpointState.wallet--,r=>r.saved.credits++,
    r=>r.checkpointState.load++,r=>r.checkpointState.timeOrigin++,r=>r.checkpointState.scope='other',
    r=>r.checkpointState.sessionRun++,r=>r.checkpointState.runId++,r=>r.saved.checkpoint.runId++,
    r=>r.checkpointState.t=r.after.loop.t-.1,r=>r.checkpointState.paused=false,r=>r.checkpointState.speed=1,
    r=>r.checkpointState.phase='result',r=>r.checkpointState.saveState='failed',r=>r.checkpointState.checkpointBlocked=true,
    r=>r.checkpointState.hasCheckpoint=false,r=>r.checkpointState.pendingRunId=1,r=>r.saved.pendingDefeat={},
    r=>r.checkpointState.completedWave++,r=>r.checkpointState.checkpointWave++,r=>r.checkpointState.wave++,
    r=>r.checkpointState.tick=r.saved.checkpoint.encounter.tick-1,r=>r.checkpointState.activeTier++,
    r=>r.checkpointState.profileVersion='other',r=>r.checkpointState.fittingId='launcher',r=>r.checkpointState.cannonDamage++,
    r=>r.saved.history.current.runId++,r=>r.saved.history.current.highestClearedWave++]){
    const broken=clone(good);mutate(broken);assert.throws(()=>journey.validateBackgroundCheckpoint(broken),undefined,String(mutate));
    const aggregate=clone(report),index=aggregate.lifecycle.findIndex(r=>r.kind==='background-wave');aggregate.lifecycle[index]=broken;
    assert.throws(()=>assertWaveLifecycle(aggregate),undefined,String(mutate));
  }
});
function terminalFixture(mode){
  const load=mode==='foreground'?3:5,run=mode==='foreground'?2:3,identity={load,timeOrigin:load*1000,scope:'healthy'};
  const before={...identity,t:100,run,status:'Running',loop:{runId:run,phase:'battle'},fitting:'repair',tier:1};
  const terminal={...identity,t:200,run,action:'terminal',status:'Defeated',hp:0,tick:5080,kills:100};
  const staged={...identity,t:201,action:'defeat-staged',phase:'settling',tick:5080,kills:100,hull:0,saveState:'ready',
    sessionRun:run,runId:0,pendingRunId:0,hasCheckpoint:false,wallet:4};
  const result={...staged,action:'result',phase:'result',t:230};
  const saved={...idleWaveFields({runId:run,finalized:true}),checkpoint:null,pendingDefeat:null,lastFinalizedRunId:run,credits:4};
  const layouts=[{...identity,phase:'settling',t:202,controls:[{name:'Claim',active:false,interactable:false}]}];
  return {kind:'wave-terminal',mode,evidence:{before,terminal,staged,result,saved,layouts},
    ...(mode==='hidden'?{continuation:{completion:'hidden'},interval:{begin:110,recovered:240,before:{...before},events:[
      {...identity,t:105,kind:'visibilitychange',hidden:true,focused:false,globalTarget:true},
      {...identity,t:235,kind:'visibilitychange',hidden:false,focused:true,globalTarget:true}]}}:{})};
}
test('hidden terminal cannot use recovered bookkeeping to hide an earlier real visibility return',()=>{
 const valid=lifeReport(expectedFixture());assert.doesNotThrow(()=>assertWaveTerminals(valid));
 for(const change of [r=>r.interval.events[1].t=190,r=>r.interval.events[1].t=220,
  r=>{r.interval.events[1].t=220;r.interval.events.push({...r.interval.events[1],t:239});},r=>r.interval.events.shift(),
  r=>r.interval.events[1].load++,r=>r.interval.events[1].timeOrigin++,r=>r.interval.events[1].scope='other',
  r=>r.interval.events[1].globalTarget=false,r=>r.interval.before.run++,r=>r.interval.begin=99]){
  const value=lifeReport(expectedFixture()),row=value.lifecycle.find(r=>r.kind==='wave-terminal'&&r.mode==='hidden');
  change(row);assert.throws(()=>assertWaveTerminals(value),undefined,String(change));
 }
});
function deferredTerminalFixture(){
 const row=terminalFixture('hidden'),e=row.evidence,identity={load:e.before.load,timeOrigin:e.before.timeOrigin,scope:e.before.scope};
 Object.assign(e.before,{tick:0,selectedSpeed:1,clockTimestamp:1,clockPending:0});
 Object.assign(e.terminal,{t:60210,tick:256});Object.assign(e.staged,{t:60211,tick:256});
 Object.assign(e.result,{t:60230,tick:0});e.layouts[0].t=60212;
 row.interval={before:clone(e.before),begin:110,recovered:60130,ms:14300,events:[
  {...identity,t:105,kind:'visibilitychange',hidden:true,focused:false,globalTarget:true},
  {...identity,t:60120,kind:'visibilitychange',hidden:false,focused:true,globalTarget:true}]};
 const pair=(id,t,fromTick,previousTimestamp,timestamp,priorPending)=>{
  const elapsed=timestamp-previousTimestamp,a={...identity,id,run:e.before.run,t,action:'begin',fromTick,tick:fromTick,steps:0,
   previousTimestamp,timestamp,elapsed,priorPending,pending:priorPending+elapsed,speed:1,paused:false,failed:false};
  return [a,{...a,t:t+20,action:'end',tick:fromTick+128,steps:128,pending:a.pending-6.4}];
 };
 const callbacks=[...pair(1,30000,0,1,30.9,0),...pair(2,60200,128,30.9,61.1,23.5)];
 row.continuation=journey.validateBackgroundWaveTerminal({...row,callbackRecords:callbacks});return row;
}
test('deferred terminal retains full hidden dwell and capped debt through native return, distinct from hidden persistence',()=>{
 const row=deferredTerminalFixture(),callbacks=row.continuation.callbacks;
 assert.equal(row.continuation.completion,'after-native-return');
 assert.deepEqual(journey.validateBackgroundWaveTerminal(terminalFixture('hidden')),{completion:'hidden'});
 const report=lifeReport(expectedFixture());report.lifecycle=report.lifecycle.map(r=>r.kind==='wave-terminal'&&r.mode==='hidden'?row:r);
 assert.doesNotThrow(()=>assertWaveTerminals(report));
 for(const mode of ['hidden','unknown',undefined]){
  const broken=clone(report);broken.lifecycle.find(r=>r.mode==='hidden').continuation.completion=mode;
  assert.throws(()=>assertWaveTerminals(broken));
 }
 // A sub-tick callback can admit time without emitting a record; exact carry
 // must include that gap, without inventing a skipped model step.
 const fractional=clone(row),a=fractional.continuation.callbacks[0],b=fractional.continuation.callbacks[1];
 for(const record of [a,b]){record.previousTimestamp+=.02;record.priorPending+=.02;record.elapsed-=.02;}
 assert.doesNotThrow(()=>journey.validateBackgroundWaveTerminal({...fractional,callbackRecords:fractional.continuation.callbacks}));
 assert.equal(callbacks.at(-1).tick,row.evidence.terminal.tick);
});
test('deferred terminal rejects shortened hidden dwell, interrupted visibility, lost debt, cap overflow and stalled catch-up',()=>{
 const faults=[r=>r.interval.ms--,r=>r.interval.begin=0,r=>r.interval.before.run++,r=>r.evidence.before.selectedSpeed=2,
  r=>r.interval.events[1].t=r.interval.begin+r.interval.ms-1,
  r=>r.interval.events.splice(1,0,{...r.interval.events[1],t:106},{...r.interval.events[0],t:108}),
  r=>r.interval.events[1].focused=false,r=>r.interval.events[0].globalTarget=false,r=>r.interval.events[1].load++,
  r=>r.interval.events[1].timeOrigin++,r=>r.interval.events[1].scope='other',
  r=>r.evidence.result.t=r.interval.recovered+60001,r=>r.evidence.result.sessionRun++,
  r=>r.evidence.terminal.t=60199,r=>r.evidence.terminal.t=60221,r=>r.evidence.terminal.tick++,
  r=>r.continuation.callbacks.pop(),r=>r.continuation.callbacks[2].id++,r=>r.continuation.callbacks[2].load++,
  r=>r.continuation.callbacks[2].fromTick++,r=>r.continuation.callbacks[3].steps=129,
  r=>r.continuation.callbacks[2].paused=true,r=>r.continuation.callbacks[3].failed=true,
  r=>r.continuation.callbacks[2].speed=2,r=>r.continuation.callbacks[2].elapsed=-1,
  ...[.05,.05-.5e-9].map(gap=>r=>{for(const record of r.continuation.callbacks.slice(0,2)){
   record.previousTimestamp+=gap;record.priorPending+=gap;record.elapsed-=gap;}}),
  r=>{for(const record of r.continuation.callbacks.slice(2)){record.previousTimestamp+=.02;record.priorPending+=.02;record.elapsed-=.02;}},
  r=>r.continuation.callbacks[2].previousTimestamp-=1,r=>r.continuation.callbacks[3].timestamp++,
  r=>r.continuation.callbacks[2].priorPending-=.01,r=>r.continuation.callbacks[2].priorPending+=.01,
  r=>r.continuation.callbacks[3].pending-=.01,r=>r.continuation.callbacks[3].pending+=.01,
  r=>r.evidence.before.clockPending+=.01,r=>r.evidence.before.clockTimestamp+=.01];
 for(const fault of faults){const row=deferredTerminalFixture();fault(row);
  assert.throws(()=>journey.validateBackgroundWaveTerminal({...row,callbackRecords:row.continuation.callbacks}),undefined,String(fault));}
});
test('deferred terminal rejects a hidden automatic pause, checkpoint failure or replayed background cue',()=>{
 const row=deferredTerminalFixture(),before=row.evidence.before;
 const state={...before,sessionRun:before.run,t:31000,phase:'battle',paused:false,saveState:'ready',checkpointBlocked:false};
 const verify=(states,cues=[])=>journey.validateBackgroundWaveTerminal({...row,callbackRecords:row.continuation.callbacks,states,cues});
 assert.doesNotThrow(()=>verify([state]));
 for(const fault of [{paused:true},{checkpointBlocked:true},{saveState:'failed'}])assert.throws(()=>verify([{...state,...fault}]));
 assert.throws(()=>verify([state],[{...before,t:32000,action:'cue'}]));
 assert.throws(()=>verify([state],[{...before,t:60220,action:'cue'}]));
});
test('deferred terminal refuses an unsolicited settling pause before the same result',()=>{
 const row=deferredTerminalFixture(),state={...row.evidence.staged,t:60215,paused:true};
 const verify=states=>journey.validateBackgroundWaveTerminal({...row,callbackRecords:row.continuation.callbacks,states});
 assert.doesNotThrow(()=>verify([{...state,paused:false}]));
 assert.doesNotThrow(()=>verify([{...row.evidence.result,paused:true}]));
 assert.throws(()=>verify([state]),/automatic pause/);
});
test('deferred terminal cannot extend its actual native-return deadline using reported recovery time',()=>{
 const row=deferredTerminalFixture();
 row.evidence.result.t=row.interval.events[1].t+60000;
 row.interval.recovered=row.evidence.result.t;
 assert.doesNotThrow(()=>journey.validateBackgroundWaveTerminal({...row,callbackRecords:row.continuation.callbacks}));
 row.evidence.result.t++;
 row.interval.recovered=row.evidence.result.t;
 assert.throws(()=>journey.validateBackgroundWaveTerminal({...row,callbackRecords:row.continuation.callbacks}),/bounded foreground catch-up/);
});
test('background terminal cannot move its interval start after the source-bound model observation',()=>{
 const row=deferredTerminalFixture();row.interval.before={...row.interval.before,t:107};row.interval.events[0].t=108;
 assert.throws(()=>journey.validateBackgroundWaveTerminal({...row,callbackRecords:row.continuation.callbacks}),/source-bound model observation/);
});
function intervalFixture(kind='hidden'){
  const pause=kind==='explicit-pause';
  const id={load:kind==='hidden'?7:6,timeOrigin:7000,scope:'healthy'},model={...id,action:'tick',run:1,tick:0,
    hp:120,kills:0,spawned:0,cannon:0,launcher:0,scattergun:0,mortar:0,railgun:0,mortarDamage:18,railgunDamage:40,arc:0,arcDamage:16,shield:0,shieldCapacity:0,shieldRestored:0,shieldAbsorbed:0,
    secondaryFitting:'',armorPiercing:0,areaControl:0,fieldEngineering:0,healed:0,closeHits:0,rangedHits:0,alive:0,wave:1,completedWave:0,
    rules:CURRENT_WAVE_EDITION.rulesVersion+':playable-prototype-v1',contentVersion:CURRENT_WAVE_EDITION.contentVersion,economyVersion:CURRENT_WAVE_EDITION.economyVersion,
    status:'Running',paused:false,failed:false,catchingUp:false,
    callbackSteps:1,selectedSpeed:1,effectiveSpeed:1,clockTimestamp:1,clockPending:0,terminalElapsed:0,fitting:'repair',tier:1};
  const sample=(t,extra={})=>{const row={...model,t,...extra};return {...row,hull:row.hp,loop:{...id,t:t+1,action:'session',phase:'battle',runId:19,
    sessionRun:row.run,tick:row.tick,kills:row.kills,paused:row.paused,activeTier:1,cannonDamage:20,hull:row.hp,
    profileVersion:CURRENT_WAVE_EDITION.rulesVersion,contentVersion:CURRENT_WAVE_EDITION.contentVersion,economyVersion:CURRENT_WAVE_EDITION.economyVersion,
    mortarShots:row.mortar,railgunShots:row.railgun,arcShots:row.arc,arcDamage:row.arcDamage,shield:row.shield,shieldCapacity:row.shieldCapacity,activeSecondaryId:'',mortarDamage:row.mortarDamage,railgunDamage:row.railgunDamage}};};
  const before=sample(90),paused=sample(100,{action:'pause',paused:true,reason:'user'}),
    returned=sample(10100,{action:'visibility',paused:true,reason:'user',clockTimestamp:11}),
    resumed=sample(10200,{action:'pause',clockTimestamp:11.1}),
    after=sample(pause?10300:200,{tick:1,clockTimestamp:pause?11.15:1.05});
  const events=[{...id,t:110,globalTarget:true,kind:kind==='blur'?'blur':'visibilitychange',hidden:kind!=='blur',focused:false},
    {...id,t:pause?10150:190,globalTarget:true,kind:kind==='blur'?'focus':'visibilitychange',hidden:false,focused:true}];
  const oracle={0:before,1:after};
  const proof=pause?journey.validateExplicitPause({before,paused,returned,resumed,after,events,oracle}):
    journey.validateBackgroundInterval({kind,before,after,events,oracle});
  return {kind,evidence:proof};
}
function baseReport(expected,host='linux'){
  const rt=expected.runtime;
  return {contract:WAVE_CONTRACT,status:'pass',normal_speed:true,qualification:{host,profile:host==='linux'?'linux-functional':'windows-player',
    functional:'viewport-section-pass',merge_ready:false,natural_terminal:'pass',
    ...Object.fromEntries(['rendered_audio','native_blur','capture_cadence','procedural_cues'].map(k=>[k,host==='linux'?'unexecuted-requires-windows':'pass']))},
    binding:{current_head:head,portable_text_inputs:clone(expected.inputs),input_files:clone(expected.inputs),...rt,
      served:clone(expected.served),served_after:clone(expected.served)},
    wave_model:{format:'st-last-stand-wave-model-oracle/3',edition:clone(CURRENT_WAVE_EDITION),host,source_lf_sha256:clone(expected.waveSources),
      qualification:'compiled actual wave model bound to inspected player export',export_binding:{build:rt.build,
        sourceInventorySha256:rt.source_inventory_sha256,receiptSha256:rt.receipt_sha256,sourceLockSha256:rt.source_lock_sha256,manifestSha256:rt.manifest_sha256},
      commands:[0,1].map(()=>({exit:0,error:null,argv:['mono','fixture'],stdoutSha256:hash,stderrSha256:hash})),
      output_sha256:hash,executable_sha256:hash,profiles:clone(profiles),rows:profiles.length,maximumTicks:12000},
    checks:[{name:WAVE_ERROR_CHECK,pass:true}],actions:[],keyboard_actions:[],input_trace:{matched:true,actions:0,observed_edges:0,outer_keyboard_edges:2},
    keyboard_trace:{matched:true,actions:0,observed_edges:0},lifecycle:[],screenshots:[]};
}
function lifeReport(expected,host='linux'){
  const report=baseReport(expected,host),resume=resumeFixture(),foreground=terminalFixture('foreground'),hidden=terminalFixture('hidden');
  report.checks.push(...WAVE_LIFECYCLE_CHECKS.map(name=>({name,pass:true,...(name==='two salvage commits Cannon Attack level1'?{detail:{wallet:0,level:1,cannonDamage:30}}:{})})));
  report.keyboard_actions=[['ShopCard_cannonAttackBuy','purchase'],['SpeedRate','session'],['Claim','continue'],['Claim','continue']]
    .map(([name,action])=>({name,action,keys:['Enter']}));
  report.keyboard_trace={matched:true,actions:4,observed_edges:8};
  report.lifecycle=[resume,{kind:'checkpoint-abandon',before:clone(resume.saved),after:abandonedWaveSave(resume.saved)},
    backgroundFixture(),
    intervalFixture('explicit-pause'),intervalFixture(),{kind:'no-replay-telemetry',cues:[]},foreground,hidden,
    {kind:'terminal-reload',saved:clone(foreground.evidence.saved),state:{load:4,runId:0,pendingRunId:0,hasCheckpoint:false,wallet:4}}];
  return report;
}
function capture(phase,viewport,file){
  const actual=['checkpoint','resumed','background-checkpoint'].includes(phase)?'battle':phase==='resume-ready'?'workshop':
    phase==='garage-after-abandon'?'garage':phase==='background-result'?'result':phase.startsWith('storage-')?'garage':phase;
  const checkpoint=['resume-ready','checkpoint','resumed','background-checkpoint'].includes(phase);
  return {file,viewport:{width:viewport.width,height:viewport.height},sha256:hash,load:1,scope:phase.endsWith('-fault')?phase:'healthy',
    state:{load:1,timeOrigin:1000,scope:'healthy',phase:actual,paused:true,hasCheckpoint:checkpoint,saveState:'ready',wallet:phase==='resume-ready'?1:0},
    layout:{load:1,timeOrigin:1000,scope:'healthy',phase:actual,controls:[{name:actual==='workshop'?'Redeploy':'Deploy',
      label:checkpoint?'RESUME RUN':'DEPLOY',active:true,interactable:true}]}};
}
function matrixFixture(){
  const expected=expectedFixture(),reports=Array.from({length:12},(_,i)=>{
    const section=i<10?'lifecycle':i===10?'recovery':'entry',shard=i<10?`${i+1}/10`:null;
    const p=lastStandViewportPartition(shard??undefined,{host:'linux',profile:'linux-functional'});
    const report=section==='lifecycle'?lifeReport(expected):baseReport(expected);
    report.viewport_partition={section,shard,viewports:section==='lifecycle'?p.viewports.map(v=>v.name):[],
      phase_viewports:section==='entry'?[]:p.phaseViewports.map(v=>v.name),entry_viewports:section==='entry'?p.entryViewports.map(v=>v.name):[],
      gameplay_viewport:section==='recovery'?null:'standard'};
    if(section!=='lifecycle')report.checks.push(...(section==='entry'?WAVE_ENTRY_CHECKS:WAVE_RECOVERY_CHECKS).map(name=>({name,pass:true})));
    const viewports=section==='entry'?p.entryViewports:section==='recovery'?p.phaseViewports:p.viewports;
    for(const v of viewports){
      if(section==='lifecycle')for(const n of [0,1]){const shot=capture('garage',v,`layout-${v.name}-garage-${n}.png`);shot.state.wallet=n;report.screenshots.push(shot);}
      const phases=section==='entry'?['entry']:section==='recovery'?['storage-corrupt','storage-blocked','loader-fault','wasm-fault']:
        p.phaseViewports.length?['garage','battle','checkpoint','resume-ready','resumed','garage-after-abandon','background-checkpoint','result','background-result']:[];
      report.screenshots.push(...phases.map(phase=>capture(phase,v,`${phase}-${v.name}.png`)));
    }
    if(section==='entry'){
      report.actions=WAVE_ENTRY_ACTIONS.map(([name,action])=>({name,action,x:10,y:20}));
      report.return_resume=deploymentFixture();
      Object.assign(report.return_resume.state,{wallet:2,runId:1});
      report.actions[2].name='Redeploy';
      report.actions[2].resolved_layout={load:report.return_resume.state.load,timeOrigin:report.return_resume.state.timeOrigin,phase:'workshop',t:120};
      report.input_trace={matched:true,actions:WAVE_ENTRY_ACTIONS.length,observed_edges:WAVE_ENTRY_ACTIONS.length*2,outer_keyboard_edges:2};
      report.retired_campaign_preservation={before_sha256:hash,after_launch_sha256:hash,native_return:'observed unchanged',retirement:'observed Last Stand only'};
      report.routes=clone(LAST_STAND_ENTRY_ROUTES);report.campaign_entry=p.entryViewports.map(viewport=>({viewport,order:['last-stand'],bounds:{x:0,y:0,width:44,height:44}}));
      report.lifecycle=[{kind:'new-run-cancel',layout:{selection:'ConfirmCancel'},confirmation:{runId:1},cancelled:{runId:1,paused:true},saved:JSON.stringify(resumeFixture().saved)}];
    }
    return report;
  });return {expected,reports};
}
function companionFixture(){
  const expected=expectedFixture(),windows=lifeReport(expected,'win32'),linux=lifeReport(expected);
  for(const report of [windows,linux]){report.qualification.functional='pass';report.checks.push(...[...WAVE_ENTRY_CHECKS,...WAVE_RECOVERY_CHECKS].map(name=>({name,pass:true})));}
  windows.checks.push({name:'all five procedural cues admitted',pass:true,detail:['cannon','impact','destruction','defeat','purchase']});
  windows.lifecycle.push(intervalFixture('blur'));windows.audio=[{},{},{}];windows.motion={};windows.playable_capture={};windows.active_play_review={};
  windows.frame_timing={capture_active:Object.fromEntries(['first-foe-before-impact','first-hit-through-pause','resumed-before-focus-loss','resumed-after-focus-loss']
    .map(name=>[name,{p95_ms:10,p99_ms:20,max_ms:30}])),no_capture_active:{p95_ms:10}};
  const entry=windows.lifecycle.find(r=>r.kind==='wave-terminal'&&r.mode==='foreground'),e=entry.evidence;
  const p=lastStandViewportPartition(undefined,{host:'linux',profile:'linux-functional'}).phaseViewports;
  const paused={...e.staged,action:'session',paused:true,t:205},resumed={...paused,paused:false,t:220};
  entry.interaction={paused,resumed,viewports:p.map(v=>v.name)};
  windows.screenshots=p.map((v,i)=>{const layout={...e.layouts[0],t:206+i,width:v.width,height:v.height};e.layouts.push(layout);
    return {file:`settling-${v.name}.png`,viewport:{width:v.width,height:v.height},sha256:hash,state:{...paused,t:206+i},layout};});
  return {...expected,windows,linux};
}

test('current aggregate retains ten real wave lifecycles, entry, recovery and explicitly pending endurance',()=>{
  const {reports,expected}=matrixFixture(),result=assertLastStandWaveMatrix(reports,expected);
  assert.equal(result.status,'pass');assert.equal(result.natural_terminal,'pass');assert.equal(result.full_acceptance,'pending');assert.equal(result.merge_ready,false);
  const mutations=[r=>r.pop(),r=>r[1]=clone(r[0]),r=>delete r[0].contract,r=>r[0].contract='old-manual-claim',
    r=>r[0].contract='last-stand-waves/v1',r=>r[0].lifecycle[0].saved.version=4,
    r=>delete r[0].wave_model.source_lf_sha256['LastStandEconomyCatalog.cs'],
    r=>r[0].binding.current_head='c'.repeat(40),r=>r[0].binding.served_after={},r=>r[0].wave_model.source_lf_sha256={},
    r=>r[0].wave_model.export_binding=null,r=>r[0].wave_model.commands[1].exit=1,r=>r[0].wave_model.profiles.pop(),
    r=>r[0].qualification.merge_ready=true,r=>r[0].qualification.natural_terminal='pending',r=>r[0].error='failure',
    r=>r[0].lifecycle[0].stable.tick++,r=>r[0].lifecycle[0].stable.t=100,r=>r[0].lifecycle[0].stored.credits++,
    r=>r[0].lifecycle[1].after.credits++,r=>r[0].lifecycle[2].saved.checkpoint.runId=1,
    r=>r[0].lifecycle=r[0].lifecycle.filter(v=>v.kind!=='wave-terminal'),r=>r[0].keyboard_actions.pop(),
    r=>r[0].screenshots.pop(),r=>r[0].screenshots[0].viewport.width++,r=>r[0].screenshots[0].layout.load++,
    r=>r[10].screenshots.pop(),r=>r[10].checks.pop(),r=>r[11].actions.reverse(),r=>r[11].input_trace.observed_edges--,
    r=>r[11].input_trace.outer_keyboard_edges=0,r=>r[11].routes.pop(),r=>r[11].campaign_entry[0].bounds.width=43];
  for(const mutate of mutations){const copy=clone(reports);mutate(copy);assert.throws(()=>assertLastStandWaveMatrix(copy,expected));}
});

test('current entry producer includes a verified pause and current aggregate rejects action drift',async()=>{
  const begin=source.indexOf("    if(section.entry){\n    await gameClick('Deploy','deploy');"),end=source.indexOf('    if(section.lifecycle){',begin);
  assert.ok(begin>0&&end>begin);
  const block=source.slice(begin,end).replace(/    if\(player\)\{[^\n]+\}\n/g,'');
  const actions=[];
  for(const match of block.matchAll(/await (gameClick\('([^']+)','([^']+)'|resumeReturnedJourney\()/g)){
    if(match[2])actions.push([match[2],match[3]]);
    else {const value=deploymentFixture();await journey.resumeReturnedJourney({resize:async()=>{},captureViewport:{width:1280,height:720},
      states:[value.state],layouts:[value.layout],report:{},
      gameClick:async(...action)=>actions.push(action)});
    }
  }
  assert.match(block,/resumeReturnedJourney\(\{resize,captureViewport,gameClick,states,layouts,report\}\)/);
  assert.deepEqual(actions,WAVE_ENTRY_ACTIONS.map((row,index)=>index===2?['Redeploy','resume']:row));
  for(const mutate of [r=>r.actions.splice(1,1),r=>r.actions.push(clone(r.actions[0])),r=>r.actions[1].action='deploy',r=>r.lifecycle[0].layout.selection='ConfirmProceed']){
    const {reports,expected}=matrixFixture();mutate(reports[11]);assert.throws(()=>assertLastStandWaveMatrix(reports,expected));
  }
});

test('actual maintained wave purchase feeds current aggregate and rejects wallet, level and damage twins',async()=>{
  const run=(gameKey,check,savedWave)=>journey.purchaseJourneyCannon({gameKey,check,savedWave});
  for(const fault of [null,{wallet:1},{level:0},{cannonDamage:20}]){
    const {reports,expected}=matrixFixture(),observations=[];
    await run(async()=>({wallet:0,level:1,cannonDamage:30,...fault}),(pass,name,detail)=>observations.push({pass,name,detail}),{credits:2});
    reports[0].checks=reports[0].checks.filter(c=>c.name!=='two salvage commits Cannon Attack level1').concat(observations);
    if(fault)assert.throws(()=>assertLastStandWaveMatrix(reports,expected));else assert.doesNotThrow(()=>assertLastStandWaveMatrix(reports,expected));
  }
});

test('wave companions require Windows media, genuine terminal interaction and cannot promote short runs to full acceptance',()=>{
  const fixture=companionFixture(),result=assertCombinedWaveQualification(fixture);
  assert.equal(result.status,'pass');assert.equal(result.natural_terminal,'pass');assert.equal(result.full_acceptance,'pending');
  assert.throws(()=>assertCombinedWaveQualification({...fixture,requireFull:true}),/endurance/);
  for(const mutate of [v=>v.windows.qualification.procedural_cues='short-run-pass',v=>v.windows.checks.at(-1).detail.splice(3,1),
    v=>v.windows.screenshots.pop(),v=>v.windows.screenshots[0].state.paused=false,v=>v.windows.screenshots[0].layout.load++,
    v=>v.windows.frame_timing.capture_active['first-foe-before-impact'].p95_ms=51,
    v=>v.windows.frame_timing.no_capture_active.p95_ms=0,v=>v.windows.audio.pop(),
    v=>v.linux.qualification.rendered_audio='pass',v=>v.linux.binding.current_head='d'.repeat(40),
    v=>v.linux.lifecycle.find(r=>r.kind==='wave-terminal'&&r.mode==='hidden').interval.recovered=220]){
    const copy=clone(fixture);mutate(copy);assert.throws(()=>assertCombinedWaveQualification(copy));
  }
});

test('current CLIs dispatch only the wave contract while historical exports stay available for archived evidence tests',()=>{
  for(const [name,call]of [['lastStandQualification.mjs','assertCombinedWaveQualification'],['lastStandMatrixResult.mjs','assertLastStandWaveMatrix']]){
    const file=readFileSync(new URL(name,import.meta.url),'utf8'),cli=file.slice(file.indexOf('if(process.argv[1]'));
    assert.ok(cli.includes(call+'('));assert.ok(cli.includes('verifyFiles('));assert.ok(cli.includes('currentWaveExpected('));
  }
});

test('raw wave verifier binds compiler streams, every native edge, oracle membership and actual screenshot pixels',async t=>{
  const root=mkdtempSync(join(tmpdir(),'st-inert-wave-reader-'));t.after(()=>rmSync(root,{recursive:true}));mkdirSync(join(root,'wave-model-oracle'));
  const expected=expectedFixture(),report=baseReport(expected),sha=b=>createHash('sha256').update(b).digest('hex');
  const raw=Buffer.from(profiles.flatMap(key=>(['1:repair:30','1:mortar:30'].includes(key)?[0,1,2,3,4]:[0,1,2]).map(tick=>{
    const checkpoint=['1:repair:30','1:mortar:30'].includes(key),cleared=checkpoint&&tick>=2,terminal=tick===(checkpoint?4:2),mortar=key==='1:mortar:30';
    return key.replaceAll(':',',')+`,${tick},${terminal?0:120},${cleared?1:0},${cleared?1:0},${cleared?1:0},0,0,0,${terminal?1:0},0,0,${cleared?2:1},${cleared?1:0},${mortar&&tick>=2?tick-1:0},0,18,40,${mortar&&tick===2?60:tick===0||checkpoint&&tick===2?1:0},${tick===0||checkpoint&&tick===2?1:0},0,16,0,0,0,0,${tick===0||checkpoint&&tick===2?1:0},${tick===0||checkpoint&&tick===2?20:0},0,${terminal?'Defeated':'Running'}\r\n`;
  })).join(''));
  const empty=Buffer.alloc(0),driver=Buffer.from('inert fixture, never executed'),exe=Buffer.from('not an executable');
  const model=report.wave_model;model.rows=profiles.length*3+4;model.inputs={'/inert/Program.cs':sha(driver)};model.executable_sha256=sha(exe);model.output_sha256=sha(raw);
  model.commands[0].stdoutSha256=sha(empty);model.commands[0].stderrSha256=sha(empty);model.commands[1].stdoutSha256=sha(raw);model.commands[1].stderrSha256=sha(empty);
  const put=(name,value)=>writeFileSync(join(root,name),typeof value==='object'&&!Buffer.isBuffer(value)?JSON.stringify(value):value);
  put('wave-model-oracle/binding.json',model);put('wave-model-oracle/commands.json',{inputs:model.inputs,commands:model.commands});
  put('wave-model-oracle/Program.cs',driver);put('wave-model-oracle/WaveOracle.exe',exe);
  put('wave-model-oracle/compile.stdout',empty);put('wave-model-oracle/compile.stderr',empty);put('wave-model-oracle/run.stdout',raw);put('wave-model-oracle/run.stderr',empty);
  put('runtime-telemetry.json',{states:[],encounters:[],layouts:[]});put('input-trace.json',[]);report.input_trace.outer_keyboard_edges=0;
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
  const returned=deploymentFixture();
  Object.assign(returned.state,{action:'research',t:180});returned.layout.t=181;
  const returnedRaw={states:[returned.state],encounters:[],layouts:[returned.layout]};
  report.actions=[{name:'Deploy',action:'deploy'},{name:'SpeedRate',action:'session'},{name:'Redeploy',action:'resume'}]
    .map(action=>({...action,x:10,y:20}));
  const returnEdges=report.actions.flatMap((action,i)=>['pointerdown','pointerup'].map((kind,n)=>({kind,area:'gameplay',
    load:returned.state.load,timeOrigin:returned.state.timeOrigin,scope:'healthy',t:184+i*2+n,
    target:'unity-canvas',button:0,x:10,y:20,focused:true,hidden:false})));
  report.input_trace={matched:true,actions:3,observed_edges:6,outer_keyboard_edges:0};put('input-trace.json',returnEdges);
  report.return_resume=clone(returned);put('runtime-telemetry.json',returnedRaw);
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
  for(const mutate of [r=>r.state.wallet++,r=>r.state.load++,r=>r.layout.controls[1].interactable=false,r=>r.layout.t++]){
    report.return_resume=clone(returned);mutate(report.return_resume);
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),/differs from actual runtime telemetry/);
  }
  for(const mutate of [r=>{r.state.load++;r.layout.load++;},r=>{r.state.timeOrigin++;r.layout.timeOrigin++;},
    r=>r.state.t=190,r=>r.layout.t=190]){
    const foreign=clone(returned);mutate(foreign);report.return_resume=foreign;
    put('runtime-telemetry.json',{states:[foreign.state],encounters:[],layouts:[foreign.layout]});
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),/Return resume pointer/);
  }
  delete report.return_resume;report.actions=[];
  report.input_trace={matched:true,actions:0,observed_edges:0,outer_keyboard_edges:0};put('input-trace.json',[]);
  put('runtime-telemetry.json',{states:[],encounters:[],layouts:[]});
  for(const name of ['Program.cs','WaveOracle.exe','compile.stdout','compile.stderr','run.stdout','run.stderr']){
    const path='wave-model-oracle/'+name,original=readFileSync(join(root,path));put(path,Buffer.from('changed'));
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));put(path,original);
  }
  put('input-trace.json',[{area:'gameplay',kind:'pointerdown'}]);assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));put('input-trace.json',[]);
  const background=backgroundFixture(),{loop:running,hull:unusedHull,...runningModel}=background.after;
  const committed={...background.checkpointState,t:210,action:'wave-committed',paused:false,speed:1,tick:2};
  const backgroundRaw={states:[running,committed,background.checkpointState],encounters:[runningModel],layouts:[]};
  report.lifecycle=[background];put('runtime-telemetry.json',backgroundRaw);
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
  for(const field of ['arcShots','arcDamage','nextArcTick','shield','shieldCapacity','shieldRestored',
    'shieldAbsorbed','nextShieldRechargeTick','lastShieldHitTick']){
    await t.test('current checkpoint binds buildcraft oracle field '+field,()=>{
      const forged=clone(background);forged.saved.checkpoint.buildcraft[field]++;
      if(field==='shield')forged.saved.checkpoint.buildcraft.shieldCapacity++;
      report.lifecycle=[forged];put('runtime-telemetry.json',backgroundRaw);
      assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),/Saved buildcraft differs/);
    });
  }
  for(const field of ['arcShots','arcDamage','shield','shieldCapacity'])for(const target of ['after','paused','committed']){
    await t.test('current '+target+' observation binds buildcraft oracle field '+field,()=>{
      const forged=clone(background),actual=clone(backgroundRaw);
      if(target==='after'){forged.after.loop[field]++;actual.states[0][field]++;}
      else if(target==='paused'){forged.checkpointState[field]++;actual.states[2][field]++;}
      else actual.states[1][field]++;
      report.lifecycle=[forged];put('runtime-telemetry.json',actual);
      assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),/Observed buildcraft differs/);
    });
  }
  report.lifecycle=[background];put('runtime-telemetry.json',backgroundRaw);
  for(const field of ['mortarShots','railgunShots','mortarDamage','railgunDamage','nextMortarTick','nextRailgunTick']){
    const forged=clone(background),rawForged=clone(backgroundRaw);
    const value=++forged.saved.checkpoint.encounter[field];
    // Even mutually consistent forged save/loop observations must disagree
    // with the independently compiled actual boundary, not qualify together.
    for(const state of [forged.after.loop,forged.checkpointState,...rawForged.states])if(Object.hasOwn(state,field))state[field]=value;
    report.lifecycle=[forged];put('runtime-telemetry.json',rawForged);
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),/Saved armament differs/,field);
  }
  report.lifecycle=[background];put('runtime-telemetry.json',backgroundRaw);
  for(const [name,mutate] of [
    ['saved wave999 cannot override the unchanged actual cleared boundary',r=>r.saved.checkpoint.encounter.wave=999],
    ['saved tick1 cannot claim wave1 cleared before its source oracle',r=>r.saved.checkpoint.encounter.tick=1]]){
    await t.test(name,()=>{
      const broken=clone(background);mutate(broken);report.lifecycle=[broken];
      assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
    });
  }
  // A valid boundary may precede the running pair; the pause is later than
  // both. Do not force saved tick to equal the later paused combat tick.
  const olderBoundary=clone(background),olderRaw=clone(backgroundRaw);
  Object.assign(olderBoundary.after,{t:215,tick:3,kills:1,spawned:1,cannon:1,wave:2,completedWave:1});
  Object.assign(olderBoundary.after.loop,{t:216,tick:3,kills:1,wave:2,completedWave:1,wallet:2});
  const {loop:olderLoop,hull:olderHull,...olderModel}=olderBoundary.after;
  olderRaw.states[0]=olderLoop;olderRaw.encounters=[olderModel];report.lifecycle=[olderBoundary];put('runtime-telemetry.json',olderRaw);
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
  // A cleared Mortar boundary has one shot, while both later witnesses have
  // two. Each observation must bind its own oracle tick, not stale save counts.
  const mortarBoundary=clone(olderBoundary),mortarRaw=clone(olderRaw);mortarBoundary.saved.checkpoint.loadout.primary='mortar';mortarBoundary.saved.checkpoint.shop.fitting=3;
  Object.assign(mortarBoundary.saved.checkpoint.encounter,{fitting:3,mortarShots:1,nextMortarTick:60});
  Object.assign(mortarBoundary.after,{fitting:'mortar',mortar:2});
  Object.assign(mortarBoundary.after.loop,{fittingId:'mortar',mortarShots:2});
  Object.assign(mortarBoundary.checkpointState,{fittingId:'mortar',mortarShots:2});
  mortarRaw.states=[mortarBoundary.after.loop,{...mortarRaw.states[1],fittingId:'mortar',mortarShots:1},mortarBoundary.checkpointState];
  const {loop:mortarLoop,hull:mortarHull,...mortarModel}=mortarBoundary.after;mortarRaw.encounters=[mortarModel];
  report.lifecycle=[mortarBoundary];put('runtime-telemetry.json',mortarRaw);
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
  for(const field of ['mortarShots','railgunShots','mortarDamage','railgunDamage'])for(const target of ['after','paused','committed']){
    const broken=clone(mortarBoundary),actual=clone(mortarRaw);
    if(target==='after'){broken.after.loop[field]++;actual.states[0][field]++;}
    else if(target==='paused'){broken.checkpointState[field]++;actual.states[2][field]++;}
    else actual.states[1][field]++;
    report.lifecycle=[broken];put('runtime-telemetry.json',actual);
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),/Observed armament differs/,target+':'+field);
  }
  report.lifecycle=[background];put('runtime-telemetry.json',backgroundRaw);
  for(const mutate of [r=>delete r.checkpointState,r=>r.checkpointState.wallet++,r=>r.checkpointState.t++,
    r=>r.checkpointState.load++,r=>r.checkpointState.timeOrigin++,r=>r.checkpointState.scope='other',
    r=>r.checkpointState.sessionRun++,r=>r.checkpointState.runId++,r=>r.checkpointState.paused=false,
    r=>r.checkpointState.t=r.after.loop.t-.1,r=>r.saved.credits++]){
    const broken=clone(background);mutate(broken);report.lifecycle=[broken];
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),undefined,String(mutate));
  }
  report.lifecycle=[background];
  for(const mutate of [r=>r.states.pop(),r=>r.states.push(clone(r.states.at(-1))),r=>r.states.at(-1).wallet++,
    r=>r.states.at(-1).t++,r=>r.states.at(-1).runId++,r=>r.states.splice(1,1),r=>r.states.push(clone(r.states[1])),
    r=>r.states[1].wallet++,r=>r.states[1].tick++,r=>r.states[1].completedWave++,r=>r.states[1].checkpointWave++,
    r=>r.states[1].wave++,r=>r.states[1].load++,r=>r.states[1].timeOrigin++,r=>r.states[1].scope='other',
    r=>r.states[1].sessionRun++,r=>r.states[1].runId++,r=>r.states[1].profileVersion='other',
    r=>r.states[1].fittingId='launcher',r=>r.states[1].t=background.checkpointState.t+1,
    r=>r.states.push({...r.states[1],t:215,tick:3})]){
    const broken=clone(backgroundRaw);mutate(broken);put('runtime-telemetry.json',broken);
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),undefined,String(mutate));
  }
  const nonBoundary=clone(background),nonBoundaryRaw=clone(backgroundRaw);
  nonBoundary.saved.checkpoint.encounter.tick=3;nonBoundaryRaw.states[1].tick=3;
  report.lifecycle=[nonBoundary];put('runtime-telemetry.json',nonBoundaryRaw);
  assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),'A forged later commit cannot make an interior oracle tick a new cleared boundary');
  // A raw row's existence alone cannot turn a foreign or earlier state into
  // this run's paused checkpoint witness, even with the same wallet.
  for(const mutate of [r=>r.load++,r=>r.timeOrigin++,r=>r.scope='other',r=>r.sessionRun++,r=>r.runId++,
    r=>r.t=background.after.loop.t-.1,r=>r.paused=false]){
    const broken=clone(background),actual=clone(backgroundRaw);mutate(broken.checkpointState);
    actual.states.push(broken.checkpointState);report.lifecycle=[broken];put('runtime-telemetry.json',actual);
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),undefined,String(mutate));
  }
  report.lifecycle=[];
  for(const kind of ['explicit-pause','hidden']){
    const record=intervalFixture(kind),e=record.evidence;
    const endpoints=kind==='explicit-pause'?['before','paused','returned','resumed','after']:['before','after'];
    const telemetry={states:endpoints.map(key=>e[key].loop),encounters:endpoints.map(key=>{
      const {loop,hull,...row}=e[key];return row;
    }),layouts:[]};
    report.lifecycle=[record];put('runtime-telemetry.json',telemetry);put('input-trace.json',e.events);
    assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
    for(const mutate of [v=>v.clock.elapsed_ms++,v=>v.after.clockTimestamp+=.05,v=>v.after.clockPending=.04,
      v=>v.after.loop.load++,v=>v.events.pop(),v=>v.events[0].globalTarget=false]){
      const broken=clone(record);mutate(broken.evidence);report.lifecycle=[broken];
      assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
    }
    // Both rows really exist in this inert raw capture. Authenticating each row
    // separately must not admit a report that pairs unrelated observations.
    for(const mutate of [v=>v.load++,v=>v.timeOrigin++,v=>v.scope='other',v=>v.sessionRun++,v=>v.runId++,
      v=>v.tick++,v=>v.kills++,v=>v.paused=true,v=>v.t=e.after.t-.1]){
      const broken=clone(record),alternate=broken.evidence.after.loop;alternate.t+=.25;mutate(alternate);
      const withAlternate=clone(telemetry);withAlternate.states.push(alternate);
      report.lifecycle=[broken];put('runtime-telemetry.json',withAlternate);
      assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),undefined,String(mutate));
    }
    put('runtime-telemetry.json',telemetry);
    report.lifecycle=[record];const changed=clone(telemetry);changed.encounters.at(-1).clockTimestamp+=.05;
    put('runtime-telemetry.json',changed);assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
    put('runtime-telemetry.json',telemetry);put('input-trace.json',e.events.slice(0,1));
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
  }
  const before=intervalFixture().evidence.before;Object.assign(before.loop,{wallet:4,completedWave:0,saveState:'ready'});
  const {loop,hull,...initial}=before,terminal={...initial,t:200,tick:2,action:'terminal',status:'Defeated',hp:0,closeHits:1};
  const staged={...loop,t:201,action:'defeat-staged',phase:'settling',runId:0,pendingRunId:0,hasCheckpoint:false,tick:2,hull:0};
  const result={...staged,t:230,action:'result',phase:'result',tick:0},layout={...staged,t:202,controls:[]};
  const terminalRaw={states:[loop,staged,result],encounters:[initial,terminal],layouts:[layout]};
  const saved={...idleWaveFields({runId:19,finalized:true}),checkpoint:null,pendingDefeat:null,lastFinalizedRunId:19,credits:4};
  const proof=journey.validateWaveTerminal({before,result,saved,...terminalRaw,oracle:{0:initial,2:terminal}});
  const interval={before,begin:110,recovered:240,events:terminalFixture('hidden').interval.events.map(e=>({...e,load:before.load,timeOrigin:before.timeOrigin}))};
  report.lifecycle=[{kind:'wave-terminal',mode:'hidden',evidence:proof,interval,continuation:{completion:'hidden'}}];put('runtime-telemetry.json',terminalRaw);put('input-trace.json',interval.events);
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
  for(const changed of [interval.events.slice(0,1),interval.events.map(e=>({...e,load:e.load+1})),
    interval.events.map(e=>e.hidden?e:{...e,t:220})]){
    put('input-trace.json',changed);assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
  }
  // Exercise the same raw oracle reader for deferred completion. These are
  // inert observations, never a browser qualification or a save injection.
  const deferredRaw=clone(terminalRaw),[deferredBefore,deferredTerminal]=deferredRaw.encounters;
  deferredTerminal.t=2010;deferredRaw.states[1].t=2011;deferredRaw.states[2].t=2030;deferredRaw.layouts[0].t=2012;
  const callback={load:before.load,timeOrigin:before.timeOrigin,scope:before.scope,run:before.run,id:1,t:2000,
    action:'begin',fromTick:0,tick:0,steps:0,previousTimestamp:1,timestamp:2.9,elapsed:1.9,priorPending:0,
    pending:1.9,speed:1,paused:false,failed:false};
  deferredRaw.callbackRecords=[callback,{...callback,t:2020,action:'end',tick:2,steps:2,pending:1.8}];deferredRaw.cues=[];
  const deferredProof=journey.validateWaveTerminal({before,result:deferredRaw.states[2],saved,...deferredRaw,oracle:{0:deferredBefore,2:deferredTerminal}});
  const deferredInterval={...interval,recovered:1910,ms:1600,events:interval.events.map(e=>e.hidden?e:{...e,t:1900})};
  const deferred={kind:'wave-terminal',mode:'hidden',evidence:deferredProof,interval:deferredInterval};
  deferred.continuation=journey.validateBackgroundWaveTerminal({...deferred,...deferredRaw});
  report.lifecycle=[deferred];put('runtime-telemetry.json',deferredRaw);put('input-trace.json',deferredInterval.events);
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));
  for(const fault of [r=>r.callbackRecords.pop(),r=>r.callbackRecords[1].pending-=.01,
    r=>r.callbackRecords[1].steps=129,r=>r.callbackRecords[0].run++,r=>r.callbackRecords[0].t=2011,
    r=>r.states.push({...loop,t:1800,paused:true}),r=>r.states.push({...loop,t:1800,checkpointBlocked:true}),
    r=>r.states.push({...loop,t:2015,phase:'settling',paused:true}),
    r=>r.states.push({...loop,t:1800,saveState:'failed'}),r=>r.cues.push({...callback,t:2005})]){
    const changed=clone(deferredRaw);fault(changed);put('runtime-telemetry.json',changed);
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),undefined,String(fault));
  }
  put('runtime-telemetry.json',deferredRaw);
  for(const fault of [r=>r.interval.ms--,r=>r.continuation.completion='hidden',r=>r.continuation.callbacks.pop(),
    r=>r.continuation.callbacks[0].priorPending+=.01]){
    const changed=clone(deferred);fault(changed);report.lifecycle=[changed];
    assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),undefined,String(fault));
  }
  report.lifecycle=[deferred];put('input-trace.json',deferredInterval.events.map(e=>e.hidden?e:{...e,t:1709}));
  assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
  const stalled=clone(deferred),stalledRaw=clone(deferredRaw);
  stalled.evidence.result.t=stalled.interval.events[1].t+60001;stalled.interval.recovered=stalled.evidence.result.t;
  stalledRaw.states[2].t=stalled.evidence.result.t;
  report.lifecycle=[stalled];put('runtime-telemetry.json',stalledRaw);put('input-trace.json',deferredInterval.events);
  assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report),/bounded foreground catch-up/);
  const masked=clone(deferred);masked.interval.before={...masked.interval.before,t:107};masked.interval.events[0].t=108;
  const interrupted=[deferredInterval.events[0],{...deferredInterval.events[1],t:106},
    {...deferredInterval.events[0],t:108},deferredInterval.events[1]];
  report.lifecycle=[masked];put('runtime-telemetry.json',deferredRaw);put('input-trace.json',interrupted);
  assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
  report.lifecycle=[];put('runtime-telemetry.json',{states:[],encounters:[],layouts:[]});put('input-trace.json',[]);
  const png=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.write('IHDR',12);png.writeUInt32BE(44,16);png.writeUInt32BE(44,20);
  put('shot.png',png);report.screenshots=[{file:'shot.png',sha256:sha(png),viewport:{width:44,height:44}}];
  assert.doesNotThrow(()=>verifyWaveFiles(join(root,'result.json'),report));report.screenshots[0].viewport.width=45;
  assert.throws(()=>verifyWaveFiles(join(root,'result.json'),report));
});
