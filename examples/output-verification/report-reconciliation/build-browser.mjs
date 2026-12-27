import {readFileSync, writeFileSync} from 'node:fs';
const file = name => new URL(name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8');
const engine = read('reconcile.mjs').replace(/^export (const|function) /gm, '$1 ');
const inline = value => JSON.stringify(value).replaceAll('<','\\u003c');
if (/<\/script/i.test(engine)) throw new Error('Evaluator contains an unsafe raw script terminator');
const html = read('browser-template.html').replace('/*__ENGINE__*/', () => engine)
  .replace('/*__DRAFT__*/', () => inline(read('draft.csv')))
  .replace('/*__SOURCES__*/', () => inline(read('sources.csv')));
if (process.argv.includes('--check')) {
  if (read('report-reconciliation.html') !== html) {
    console.error('Regenerate report-reconciliation.html with node build-browser.mjs');
    process.exitCode = 1;
  }
} else {
  writeFileSync(file('report-reconciliation.html'), html);
}
