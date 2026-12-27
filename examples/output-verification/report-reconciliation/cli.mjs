import {readFileSync,statSync} from 'node:fs';
import {reconcile,toCsv} from './reconcile.mjs';
const args=process.argv.slice(2);
const usage='Usage: node cli.mjs DRAFT.csv SOURCE.csv [--format json|csv]';
if(args[0]==='--help'&&args.length===1) {
  console.log(usage);
} else {
  try {
    if(args.length!==2 && (args.length!==4||args[2]!=='--format'||!['json','csv'].includes(args[3]))) throw Error(usage);
    const read=path=>{
      const info=statSync(path);
      if(!info.isFile()||info.size>2000000)throw Error('Each CSV input must be a regular file no larger than 2 MB');
      return readFileSync(path,'utf8');
    };
    const result=reconcile(read(args[0]),read(args[1]));
    process.stdout.write(args[3]==='csv'?toCsv(result):JSON.stringify(result,null,2)+'\n');
  } catch(error) {
    console.error('Report reconciliation failed:',error.message);
    process.exitCode=2;
  }
}
