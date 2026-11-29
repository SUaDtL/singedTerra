import assert from 'node:assert/strict';
import {lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Prefer the Ubuntu archive and retain Azure as the hosted runner's second
// choice. APT verifies the same Ubuntu signatures and package hashes on both.
export function preferUbuntuArchive(source) {
  assert.ok(typeof source==='string' && Buffer.byteLength(source)<=4096,'Unexpected Ubuntu mirror list size');
  const normalized=source.replace(/^([ \t]*)https?:\/\/azure\.archive\.ubuntu\.com\/ubuntu(\/?)(?=[ \t\r\n]|$)/gm,
    '$1https://archive.ubuntu.com/ubuntu$2');
  assert.match(normalized,/^[ \t]*https:\/\/archive\.ubuntu\.com\/ubuntu\/?(?=[ \t\r\n]|$)/m,
    'Runner mirror list has no supported Ubuntu archive');

  // A stock image may have only archive (2) and security (3) until cloud-init.
  // Azure images, including previously normalized ones, also have archive (1).
  const hasArchivePrimary=/^[ \t]*https:\/\/archive\.ubuntu\.com\/ubuntu\/?[ \t]+priority:1[ \t]*\r?$/m.test(normalized);
  const entries=normalized.split(/\r?\n/).map(line=>line.trim()).filter(line=>line && !line.startsWith('#'));
  const stockImage=entries.length===2 && entries.some(line=>/^https:\/\/security\.ubuntu\.com\/ubuntu\/?[ \t]+priority:3$/.test(line));
  if(!hasArchivePrimary && !stockImage)return normalized;
  const result=normalized.replace(/^([ \t]*)https:\/\/archive\.ubuntu\.com(\/ubuntu\/?[ \t]+priority:2[ \t]*)(?=\r?$)/m,
    (slot,indent,tail)=>{
      const fallback=`${indent}https://azure.archive.ubuntu.com${tail}`;
      if(hasArchivePrimary)return fallback;
      const newline=normalized.includes('\r\n')?'\r\n':'\n';
      return slot.replace('priority:2','priority:1')+newline+fallback;
    });
  assert.ok(Buffer.byteLength(result)<=4096,'Unexpected prepared Ubuntu mirror list size');
  return result;
}

export function prepareUbuntuMirror(path) {
  const stat=lstatSync(path);
  assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.size<=4096,'Expected a regular bounded Ubuntu mirror list');
  const original=readFileSync(path,'utf8'),prepared=preferUbuntuArchive(original);
  if(prepared!==original)writeFileSync(path,prepared,'utf8');
  return prepared!==original;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  assert.equal(process.platform,'linux','Ubuntu mirror preparation requires the Linux CI runner');
  prepareUbuntuMirror('/etc/apt/apt-mirrors.txt');
  console.log('Ubuntu archive mirror prepared over HTTPS; APT signature verification unchanged.');
}
