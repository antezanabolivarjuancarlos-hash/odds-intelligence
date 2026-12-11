import {number} from './model.mjs';

export const metrics=[
 ['wonCorners','Córners'],['totalShots','Remates totales'],['shotsOnTarget','Remates a puerta'],
 ['yellowCards','Amarillas'],['redCards','Rojas',.5],['offsides','Fueras de juego'],
 ['foulsCommitted','Faltas cometidas'],['saves','Atajadas'],['possessionPct','Posesión (%)'],
 ['totalPasses','Pases'],['accuratePasses','Pases completados'],['totalCrosses','Centros'],
 ['totalTackles','Entradas'],['interceptions','Intercepciones']
];
const lookup=stats=>Object.fromEntries((stats||[]).map(x=>[x.name,number(x.value??x.displayValue)]));
export function extractGame(raw){
 const match=raw.header?.competitions?.[0];
 if(!match?.status?.type?.completed)return null;
 const teams={};
 for(const t of raw.boxscore?.teams||[]){
  const stats=lookup(t.statistics);
  const period=match.competitors?.find(c=>String(c.id??c.team?.id)===String(t.team.id))?.linescores?.[0];
  const half=number(period?.value??period?.displayValue);
  if(Number.isInteger(half)&&half>=0)stats.firstHalfGoals=half;
  teams[t.team.id]={metrics:stats,players:[]};
 }
 for(const team of raw.rosters||[]){
  const entry=teams[team.team?.id];
  if(!entry)continue;
  for(const p of team.roster||[]){
   const s=lookup(p.stats);
   if(!(s.appearances>0||p.starter||p.subbedIn===true)||s.totalShots==null)continue;
   entry.players.push({id:p.athlete?.id,name:p.athlete?.displayName||p.athlete?.fullName,shots:s.totalShots,target:s.shotsOnTarget,goals:s.totalGoals,assists:s.goalAssists,starter:p.starter===true});
  }
 }
 return teams;
}
export function summarize(games,id){
 const sides=games.filter(Boolean).map(g=>[g[id],Object.entries(g).find(([k])=>k!==id)?.[1]]).filter(([own])=>own);
 const figures=metrics.map(([key,label])=>{
  const take=idx=>sides.map(s=>s[idx]?.metrics[key]).filter(Number.isFinite);
  const own=take(0),allowed=take(1);
  return {key,label,n:own.length,avg:average(own),allowed:average(allowed),allowedN:allowed.length};
 });
 const players=new Map();
 for(const [team] of sides){
  for(const p of team.players){
   if(!p.id||!p.name)continue;
   const list=players.get(p.id)||[];list.push(p);players.set(p.id,list);
  }
 }
 return {figures,players:[...players.values()].map(list=>({name:list[0].name,n:list.length,shots:average(list.map(x=>x.shots)),target:average(list.map(x=>x.target).filter(Number.isFinite)),hits:list.filter(x=>x.shots>=2).length,starts:list.filter(x=>x.starter).length})).sort((a,b)=>Number(b.n>=3)-Number(a.n>=3)||b.shots-a.shots)};
}
function average(values){return values.length?values.reduce((a,b)=>a+b)/values.length:null}
