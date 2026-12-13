import {day,addDays} from './model.mjs';
import {nbaRows,readFeed} from './multisport.mjs';
import {houseBoard} from './house.mjs';
import {file} from './advance.mjs';
import {feedName,matchRow,codes} from './pricefiles.mjs';
import {board} from './booklines.mjs';
import {loadScouting} from './scouting.mjs';
import {showNBA} from './basketball.mjs';
import {loadGameStats,nflPlayers} from './boxes.mjs';
import {moreSoccerStats} from './past-games.mjs';
import {facts} from './briefing.mjs';
import {limitTime} from './vip-scan.mjs';

const nbaCache=new Map();
export function nbaPrevious(e,games){
 const all=nbaRows(games).filter(g=>g.state==='post'&&Date.parse(g.date)<Date.parse(e.date)&&Date.parse(g.date)<Date.now()&&
  g.teams.every(t=>/^\d+$/.test(String(t.score))&&Number(t.score)>0)&&Number(g.teams[0].score)!==Number(g.teams[1].score));
 const completed=[...new Map(all.map(g=>[g.id,g])).values()].sort((a,b)=>b.date.localeCompare(a.date));
 return e.teams.map(t=>completed.flatMap(g=>{
  const i=g.teams.findIndex(v=>v.short===t.short&&!!t.short||v.name===t.name);
  if(i<0)return [];
  return [{date:g.date,source:'NBA.com',a:Number(g.teams[i].score),b:Number(g.teams[1-i].score),rival:g.teams[1-i].name,home:i===0}];
 }).slice(0,15));
}
export async function nbaHistory(e){
 const end=day(Math.min(Date.parse(e.date),Date.now()));
 const when=nbaCache.get(end);
 if(!when||Date.now()-when.time>300000){
  if(nbaCache.size>=5)nbaCache.delete(nbaCache.keys().next().value);
  nbaCache.set(end,{time:Date.now(),data:readFeed('/api/nba-calendar/'+addDays(end,-48)+'/'+end)});
 }
 return nbaPrevious(e,(await nbaCache.get(end).data).games);
}

async function references(e){
 if(e.sport!=='soccer')return [];
 const x=e.historySlug?{...e,slug:e.historySlug}:e;
 const key=feedName(x);
 if(!key)return [];
 const {modified,rows}=await file(key);
 const age=Date.now()-Date.parse(modified);
 if(!(age>=0&&age<604800000))return [];
 const row=matchRow(rows,x);
 return row?board(row).map(o=>({...o,archive:true,quoteTime:modified})):[];
}

async function expand(e,series,api,active){
 if(!active())return;
 const element=document.createElement('div');
 let players=[],groups=series;
 const describe=async()=>{
  if(e.external)return null;
  try{
   const data=await api('sports/'+e.sport+'/'+e.slug+'/summary?event='+encodeURIComponent(e.event),45000);
   return facts(e,data);
  }catch{return null}
 };
 if(e.sport==='basketball'){
  await showNBA(e,series,10,api,active,element,(p,s)=>{players=p;groups=s||series});
 }else if(e.sport==='football'){
  const [data,brief]=await Promise.all([loadGameStats(e,series,api,active,nflPlayers),describe()]);
  groups=data.enriched;
  players=data.players.map(p=>({...p,flag:brief?.injuries?.find(i=>i.name===p.name)?.status||p.flag,
   vipAvailable:!!brief?.teams?.[p.side]?.starters?.includes(p.name)}));
 }else if(e.sport==='soccer'&&!e.external){
  const info=describe();
  await loadScouting(e,series,10,api,active,element,(s,p)=>{players=p;groups=s});
  const brief=await info;
  players=players.map(p=>({...p,flag:brief?.injuries?.find(i=>i.name===p.name)?.status||p.flag,
   vipAvailable:!!brief?.teams?.[p.side]?.starters?.includes(p.name)}));
 }else if(e.sport==='soccer'&&series.some(g=>g.some(x=>x.sofaId)))groups=await moreSoccerStats(series,active);
 return {groups,players};
}

// Give the first useful sample to the reader before optional player lookups finish.
export function analysisForDay(api,histories){
 let deep=0,regional=true;
 const detailed=new Map(),queue=[];
 // Avoid dropping a priced player market when the other sports are still loading.
 function next(){
  while(deep<2&&queue.length){
   const {active,work,resolve}=queue.shift();
   if(!active()){resolve();continue}
   deep++;
   Promise.resolve().then(work).catch(()=>{}).finally(()=>{deep--;resolve();next()});
  }
 }
 function enqueue(work,active,priority){
  return new Promise(resolve=>{
   const task={work,active,priority,resolve};
   queue.push(task);
   queue.sort((a,b)=>b.priority-a.priority);
   next();
  });
 }
 return async(raw,update,active,signal)=>{
  let e={...raw,offers:(raw.offers||[]).map(o=>({...o,seenAt:o.seenAt||raw.captureTime}))};
  const historySlug=e.historySlug||e.leagueRefs?.find(x=>codes[x.slug])?.slug;
  if(historySlug)e.historySlug=historySlug;
  let groups=[[],[]],players=[];
  const publish=()=>{if(active()&&groups.some(s=>s.length))update(e,groups,players)};
  const gotSeries=s=>{
   if(!active()||!s?.some(g=>g.length))return;
   const next=s.map((xs,i)=>xs.length>=groups[i].length?xs:groups[i]);
   if(next.every((g,i)=>g===groups[i]))return;
   groups=next;
   publish();
  };
  const fresh=async()=>{
   if(!regional&&e.external)return;
   const full=await houseBoard(e);
   if(!active())return;
   if(full.regionalStatus==='unconfigured')regional=false;
   e={...full,captureTime:new Date().toISOString(),references:e.references};
   publish();
  };
  const historic=async()=>{
   const refs=await references(e);
   if(active()&&refs.length){e={...e,references:refs};publish()}
  };
  const events=histories(e,gotSeries,active);
  const priced=limitTime(fresh,11300,signal).catch(()=>{});
  const prior=limitTime(historic,11500,signal).catch(()=>{});
  try{gotSeries(await limitTime(()=>events,12800,signal))}catch{}
  if(!active())return;
  const canExtend=e.sport!=='tennis'&&groups.some(s=>s.some(g=>g.sofaId||/^\d+$/.test(g.id)));
  let extra;
  const extend=()=>{
   if(!active()||!canExtend||extra)return;
   const count=detailed.get(e.sport)||0;
   if(!e.props?.length&&!e.specials?.length&&count>=2)return;
   detailed.set(e.sport,count+1);
   extra=enqueue(async()=>{
    const result=await limitTime(()=>expand(e,groups,api,active),10500,signal);
    if(result&&active()){groups=result.groups;players=result.players;publish()}
   },active,e.props?.length?2:e.specials?.length?1:0);
  };
  extend();
  await priced;
  extend();
  await Promise.all([prior,extra]);
  if(active()&&!groups.some(s=>s.length))update(e,groups,players);
 };
}
