import {codes,day,name} from './pricefiles.mjs';
import {file} from './advance.mjs';
const country={eng:'en',esp:'es',ger:'de',ita:'it',fra:'fr'};
const requests=new Map();
function openFile(path){
 const prev=requests.get(path);if(prev&&Date.now()-prev.at<300000)return prev.data;
 const data=fetch('/api/source/openfootball/'+path,{signal:AbortSignal.timeout(9000)}).then(async r=>{if(!r.ok)throw Error();return (await r.json()).matches});
 requests.set(path,{at:Date.now(),data});return data;
}
const fields={goals:'FT',half:'HT',corners:'C',yellow:'Y',red:'R',shots:'S',target:'ST',fouls:'F',offsides:'O'};
export function csvGames(rows,e,side){
 const team=name(e.teams[side].name),cutoff=e.date.slice(0,10);
 return rows.flatMap(r=>{
  const home=name(r.HomeTeam)===team,date=day(r);
  if(r.Div!==codes[e.slug]||(!home&&name(r.AwayTeam)!==team)||date>=cutoff)return [];
  const pair=k=>['H','A'].map(h=>{const col=k==='FT'||k==='HT'?k+h+'G':h+k;return /^\d+$/.test(r[col])?Number(r[col]):null});
  const totals={},forTeam={};let score=pair('FT');if(!score.every(Number.isFinite))return [];
  for(const [key,col] of Object.entries(fields)){const p=pair(col);if(p.every(Number.isFinite))totals[key]=p[0]+p[1];if(Number.isFinite(p[home?0:1]))forTeam[key]=p[home?0:1]}
  return [{date:date+'T12:00:00Z',home,rival:home?r.AwayTeam:r.HomeTeam,a:score[home?0:1],b:score[home?1:0],totals,forTeam,source:'Football-Data'}];
 });
}
export function mergeGames(main,extra){
 const rows=main.map(g=>({...g,source:g.source||'ESPN'}));
 for(const g of extra){
  const old=rows.find(x=>(x.id&&g.id?String(x.id)===String(g.id):x.date.slice(0,10)===g.date.slice(0,10)&&x.home===g.home&&name(x.rival)===name(g.rival)));
  if(!old){rows.push(g);continue}
  if(old.a===g.a&&old.b===g.b&&g.totals){old.totals={...g.totals,...old.totals};old.forTeam={...g.forTeam,...old.forTeam};old.statsSource='Football-Data'}
 }
 return rows.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30);
}
export async function leagueHistory(e,onSample){
 if(!codes[e.slug])return [[],[]];
 const d=new Date(e.date),year=d.getUTCFullYear()-(d.getUTCMonth()<6?1:0);
 const [base,division]=e.slug.split('.');
 async function season(y){
  const short=String(y+1).slice(-2),prefix=String(y).slice(-2);
  let csv=[],open=[];
  try{csv=(await file('season/'+prefix+short+'/'+codes[e.slug])).rows}catch{}
  const groups=e.teams.map((_,i)=>csvGames(csv,e,i));
  if(y===year&&groups.some(g=>g.length))onSample?.(groups);
  if(groups.some(g=>g.length<15)&&country[base]&&Number(division)<=2){
   try{open=await openFile(y+'-'+short+'/'+country[base]+'.'+division)}catch{}
   for(const [i,t] of e.teams.entries()){
    const games=open.flatMap(m=>{const h=name(m.team1)===name(t.name),s=m.score?.ft;
     if(m.date>=e.date.slice(0,10)||(!h&&name(m.team2)!==name(t.name))||!s?.every(Number.isInteger))return [];
     return [{date:m.date+'T12:00:00Z',home:h,rival:h?m.team2:m.team1,a:s[h?0:1],b:s[h?1:0],source:'OpenFootball'}]});
    groups[i]=mergeGames(groups[i],games);
   }
  }return groups;
 }
 const now=await season(year);
 if(now.every(g=>g.length>=15))return now;
 if(now.some(g=>g.length))onSample?.(now);
 const prev=await season(year-1);return now.map((g,i)=>mergeGames(g,prev[i]));
}
