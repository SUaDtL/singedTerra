import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isAbsolute,join,resolve} from 'node:path';
import {portableEntry} from '../assets/verify-last-stand-source.mjs';

const packagePath='client/public/last-stand/';
const manifestPath=packagePath+'asset-manifest.json';
const indexPath=packagePath+'index.html';
const wrapperSources=['Tools/make_web_entry.py','Tools/web-index-template.html'];
const blobPaths=[manifestPath,indexPath,...wrapperSources.map(path=>'campaign-unity/'+path)];
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

function packageReference(read,originalWrapperSources) {
  const manifestBytes=read(manifestPath);
  const manifest=JSON.parse(manifestBytes.toString('utf8'));
  const wrapperBytes=read(indexPath);
  assert.equal(sha256(wrapperBytes),manifest.wrapperSha256,'Selected Last Stand wrapper bytes differ from its manifest');
  const inputs=manifest.wrapperFiles??originalWrapperSources(manifest);
  assert.deepEqual(Object.keys(inputs).sort(),wrapperSources,'Selected Last Stand wrapper source inventory differs');
  for(const name of wrapperSources)
    assert.deepEqual(portableEntry(read('campaign-unity/'+name)),inputs[name],'Selected Last Stand wrapper source differs: '+name);
  return {manifest,manifestSha256:sha256(manifestBytes),wrapperBytes};
}

// Pages authenticates the source SHA against the retained release before it supplies this bare repository.
// Read only fixed blobs as data. The checked-out compiler, execution controls and opaque Unity export stay authoritative.
export function releasePlayerReference(root=resolve(import.meta.dirname,'../..'),environment=process.env) {
  const read=path=>readFileSync(join(root,path));
  const originalWrapperSources=manifest=>{
    const bytes=read('campaign-unity/docs/last-stand-web/source-lock.json');
    assert.equal(sha256(bytes),manifest.source.sourceLockSha256,'Original Last Stand wrapper source lock differs');
    return JSON.parse(bytes.toString('utf8')).wrapperFiles;
  };
  const current=packageReference(read,originalWrapperSources);
  const directory=environment.LAST_STAND_ROLLBACK_GIT_DIR,source=environment.CANDIDATE_SOURCE_SHA;
  if(!directory&&!source)return current;
  assert.ok(directory&&source,'Supply the rollback Git directory and candidate source SHA together');
  assert.ok(isAbsolute(directory),'Rollback Git directory must be absolute');
  assert.match(source,/^[0-9a-f]{40}$/,'Exact rollback commit SHA required');
  const git=(...args)=>execFileSync('git',['--no-replace-objects','--git-dir='+directory,...args],{
    env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0'},maxBuffer:4*1024*1024});
  assert.equal(git('rev-parse','--is-bare-repository').toString().trim(),'true','Bare rollback Git reference required');
  assert.equal(git('rev-parse','--verify','HEAD^{commit}').toString().trim(),source,'Rollback reference HEAD differs from the selected commit');
  const entries=git('ls-tree','-r','-z','--full-tree',source,'--',...blobPaths).toString().split('\0').filter(Boolean);
  const names=entries.map(entry=>{
    const match=/^100(?:644|755) blob [0-9a-f]{40}\t(.+)$/.exec(entry);
    assert.ok(match,'Regular Git blobs required for historical Last Stand package and sources');
    return match[1];
  });
  assert.deepEqual(names.sort(),[...blobPaths].sort(),'Historical Last Stand package and source blobs missing');
  const historical=packageReference(path=>git('cat-file','blob',source+':'+path),originalWrapperSources);
  const exportPins=manifest=>Object.fromEntries(Object.entries(manifest).filter(([key])=>key!=='wrapperFiles'&&key!=='wrapperSha256'));
  assert.deepEqual(exportPins(historical.manifest),exportPins(current.manifest),
    'Historical Unity export, runtime or source pins differ from qualified current sources');
  return {...historical,sourceSha:source};
}
