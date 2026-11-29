import assert from 'node:assert/strict';
import {lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Keep the runner's preferred mirror and retain an independent HTTPS fallback.
// APT verifies the same Ubuntu signatures and package hashes on each mirror.
export function preferUbuntuArchive(source) {
  assert.ok(typeof source==='string' && Buffer.byteLength(source)<=4096,'Unexpected Ubuntu mirror list size');
  const normalized=source.replace(/^([ \t]*)https?:\/\/azure\.archive\.ubuntu\.com\/ubuntu(\/?)(?=[ \t\r\n]|$)/gm,
    '$1https://archive.ubuntu.com/ubuntu$2');
  assert.match(normalized,/^[ \t]*https:\/\/archive\.ubuntu\.com\/ubuntu\/?(?=[ \t\r\n]|$)/m,
    'Runner mirror list has no supported Ubuntu archive');

  // A stock image may have only archive (2) and security (3) until cloud-init.
  // Azure images, including previously normalized ones, also have archive (1).
  const hasArchivePrimary=/^[ \t]*https:\/\/archive\.ubuntu\.com\/ubuntu\/?[ \t]+priority:1[ \t]*\r?$/m.test(normalized);
  const archiveSlot=/^([ \t]*)https:\/\/archive\.ubuntu\.com(\/ubuntu\/?[ \t]+priority:)2([ \t]*)(?=\r?$)/m;
  const securitySlot=/^[ \t]*https:\/\/security\.ubuntu\.com\/ubuntu\/?[ \t]+priority:3[ \t]*\r?$/m;
  const hasRegionalPrimary=/^[ \t]*https?:\/\/(?:[a-z0-9]+-)+[0-9]+\.ec2\.archive\.ubuntu\.com\/ubuntu\/?[ \t]+priority:1[ \t]*\r?$/m.test(source);
  const entries=normalized.split(/\r?\n/).map(line=>line.trim()).filter(line=>line && !line.startsWith('#'));
  const stockImage=entries.length===2 && securitySlot.test(normalized);
  const newline=source.includes('\r\n')?'\r\n':'\n';
  let result=normalized;
  if(hasRegionalPrimary && archiveSlot.test(source) && securitySlot.test(source)) {
    // Keep all EC2 priorities. A regional mirror can serve the index while
    // failing to serve an individual architecture-specific package.
    const hasFallback=/^[ \t]*https:\/\/azure\.archive\.ubuntu\.com\/ubuntu\/?[ \t]+priority:4[ \t]*\r?$/m.test(source);
    result=hasFallback?source:source.replace(archiveSlot,(slot,indent,path,trailing)=>
      `${slot}${newline}${indent}https://azure.archive.ubuntu.com${path}4${trailing}`);
  } else if(hasArchivePrimary || stockImage) {
    result=normalized.replace(archiveSlot,(slot,indent,path,trailing)=>{
      const fallback=`${indent}https://azure.archive.ubuntu.com${path}2${trailing}`;
      return hasArchivePrimary?fallback:slot.replace('priority:2','priority:1')+newline+fallback;
    });
  }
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
