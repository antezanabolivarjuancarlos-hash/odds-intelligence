import {readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const types={html:'text/html;charset=utf-8',css:'text/css',js:'application/javascript',mjs:'application/javascript',json:'application/json',webmanifest:'application/manifest+json',png:'image/png'};
const assets={};
for(const f of readdirSync('web')){const ext=f.split('.').pop(),binary=ext==='png';assets[f]=[types[ext],readFileSync('web/'+f,binary?'base64':'utf8'),binary]}
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+readFileSync('worker.mjs','utf8'));
