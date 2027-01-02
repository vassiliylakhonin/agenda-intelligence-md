import { openSync, closeSync, readSync } from 'node:fs';
import { reviewTypedClaimJson, reviewTypedClaims } from './review.mjs';
import { packet, gttaPacket, vizier4devPacket } from './fixture.mjs';
const args=process.argv.slice(2);
let result;
try {
  if(args.length!==1) throw Error();
  if(args[0]==='--example') result=reviewTypedClaims(packet);
  else if(args[0]==='--example-gtta') result=reviewTypedClaims(gttaPacket);
  else if(args[0]==='--example-vizier4dev') result=reviewTypedClaims(vizier4devPacket);
  else {
    const fd=args[0]==='-'?0:openSync(args[0],'r');
    try {
      const buffer=Buffer.alloc(500001);
      let offset=0;
      while(offset<buffer.length){
        const n=readSync(fd,buffer,offset,buffer.length-offset,null);
        if(n===0) break;
        offset+=n;
      }
      if(offset>500000) throw Error();
      result=reviewTypedClaimJson(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,offset)));
    } finally {if(fd!==0) closeSync(fd);}
  }
} catch { result=reviewTypedClaimJson(''); }
console.log(JSON.stringify(result,null,2));
process.exitCode=result.status==='matched_declarations'?3:2;
