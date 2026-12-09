import {metrics} from './football.mjs';

// Use completed matches before kickoff; retain date, rival and venue for audit.
export function historyRows(records,teamId,cutoff){
 const seen=new Set(),rows=[];
 for(const {game,data} of [...records].sort((a,b)=>b.game.date.localeCompare(a.game.date))){
  if(!game.id||seen.has(game.id)||!(Date.parse(game.date)<Date.parse(cutoff))||!data?.[teamId])continue;
  const other=Object.entries(data).find(([id])=>id!==String(teamId));
  if(!other)continue;
  seen.add(game.id);rows.push({...game,own:data[teamId].metrics,allowed:other[1].metrics,data});
 }
 return rows;
}
function weightedQuantile(rows,venue){
 const items=rows.map((r,i)=>({v:r.value,w:(.93**i)*(venue!=null&&r.home===venue?1.5:1)})).sort((a,b)=>a.v-b.v);
 const target=.35*items.reduce((s,x)=>s+x.w,0);let sum=0;
 for(const x of items){sum+=x.w;if(sum>=target)return x.v}
}
function evidence(rows,field,key){return rows.filter(g=>Number.isFinite(g[field][key])).map(g=>({...g,value:g[field][key]}))}
function lower(h,n){const z=1.645,p=h/n;return (p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/(1+z*z/n)}
export function matchupTrends(histories,neutral=false){
 const all=[];
 for(const [side,history] of histories.entries()){
  for(const [key,label] of metrics.filter(([k])=>['totalShots','shotsOnTarget','wonCorners','offsides','yellowCards','foulsCommitted','saves'].includes(k))){
   const own=evidence(history,'own',key),opp=evidence(histories[1-side],'allowed',key);
   if(Math.min(own.length,opp.length)<5)continue;
   // Reserve the two most recent observations on each side before choosing the line.
   const a=weightedQuantile(own.slice(2),neutral?null:side===0),b=weightedQuantile(opp.slice(2),neutral?null:side===1);
   const line=Math.round((a+b)/2)-.5;
   if(line<.5)continue;
   const hits=v=>v.filter(g=>g.value>line).length;
   const h=hits(own),r=hits(opp);
   if(h/own.length<.6||r/opp.length<.6||!hits(own.slice(0,2))||!hits(opp.slice(0,2)))continue;
   const bound=Math.min(lower(h,own.length),lower(r,opp.length));
   all.push({side,key,label,line,own,opp,h,r,bound,floor:Math.ceil(100/bound)/100});
  }
 }
 return all.sort((a,b)=>b.bound-a.bound||b.own.length-a.own.length);
}
