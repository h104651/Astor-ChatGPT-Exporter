// Offline CLI; verifies actual file bytes plus the embedded payload/body hashes.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {verifyHandoff} from '../extension/handoff.js';
const path=process.argv[2];
if(!path){console.error('Usage: node scripts/verify-handoff.mjs <handoff.json> [expected-file-sha256]');process.exitCode=2;}
else {
  try{
    const bytes=await readFile(path);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    const bundle=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const valid=await verifyHandoff(bundle);
    const expected=process.argv[3];
    const fileMatches=expected===undefined?null:/^[a-f0-9]{64}$/i.test(expected)&&expected.toLowerCase()===sha256;
    console.log(JSON.stringify({file_bytes:bytes.length,file_sha256:sha256,expected_file_hash_matches:fileMatches,embedded_integrity:valid,message_count:valid?bundle.manifest.message_count:null,ui_parity:'not_verified_by_hash'},null,2));
    if(!valid||fileMatches===false)process.exitCode=1;
  }catch{console.error('Verification failed: unreadable or invalid file. No content printed.');process.exitCode=1;}
}
