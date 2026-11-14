import {readFile, readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import './assets.mjs';
for (const folder of ['public','api','lib']) {
  for (const name of await readdir(folder)) if (/\.(mjs|js)$/.test(name)) execFileSync(process.execPath,['--check',`${folder}/${name}`]);
}
for (const file of ['public/index.html','public/privacy.html','public/terms.html','public/favicon.svg','prompts/master.txt']) {
  if (!(await readFile(file,'utf8')).trim()) throw new Error(`Empty file: ${file}`);
}
console.log('Build verified: static app, API functions, legal pages, favicon, and master prompt.');
