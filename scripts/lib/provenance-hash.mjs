// Development build/source checksums only: never credentials or gameplay authority.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const sha256 = () => createHash('sha256');
export const hash=bytes=>sha256().update(bytes).digest('hex');
export const fileHash=path=>hash(readFileSync(path));

export function hashFiles(request){
  if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).join(',')!=='paths'||
    !Array.isArray(request.paths)||request.paths.length<1||request.paths.length>256||
    request.paths.some(path=>typeof path!=='string'||!path.length||path.length>4096||path.includes('\0'))||
    new Set(request.paths).size!==request.paths.length)throw new Error('Invalid checksum request');
  return {files:request.paths.map(path=>({path,sha256:fileHash(path)}))};
}

async function runChecksum(mode) {
  if (mode === '--hash-stdin') {
    const digest = sha256();
    for await (const chunk of process.stdin) digest.update(chunk);
    return digest.digest('hex');
  }
  if (mode === '--hash-files') {
    const chunks=[];let size=0;
    for await(const chunk of process.stdin){size+=chunk.length;if(size>128*1024)throw new Error('Checksum request exceeds bound');chunks.push(chunk);}
    const request=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    return JSON.stringify(hashFiles(request));
  }
  throw new Error('Unsupported checksum operation');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if (process.argv.length !== 3) throw new Error('Expected one checksum operation');
    process.stdout.write(await runChecksum(process.argv[2]));
  }catch{
    // No partial hashes, source contents or caller-supplied input on failure.
    process.stderr.write('Provenance checksum request failed.\n');process.exitCode=1;
  }
}
