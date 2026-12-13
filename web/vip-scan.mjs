import {day} from './model.mjs';
import {leagues,fixtureKey,playable,screen} from './vip-engine.mjs';
import {codes} from './pricefiles.mjs';

export function limitTime(work,ms,signal){
 return new Promise((resolve,reject)=>{
  let timer,settled=false;
  function finish(callback,result){
   if(settled)return;
   settled=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);
   callback(result);
  }
  const stop=()=>finish(reject,Error('Cancelado'));
  if(signal?.aborted)return stop();
  signal?.addEventListener('abort',stop,{once:true});
  timer=setTimeout(()=>finish(reject,Error('Tiempo agotado')),ms);
  Promise.resolve().then(()=>work()).then(x=>finish(resolve,x),err=>finish(reject,err));
 });
}
const priority=e=>Number(!!e.offers?.length)*20+Number(!e.external)*5+
 Number(!!(codes[e.historySlug||e.slug]||e.sofaIds||e.source==='NBA.com'))*5+
 Number(e.slug==='atp'||e.slug==='wta')*6;
const version=e=>JSON.stringify([e.id,e.slug,e.source,e.sofaIds,e.historySlug,e.offers]);
const sports=Object.keys(leagues);

// Independent calendars can report partial results. A new date invalidates all tasks
// and late callbacks, including requests still settling in the browser's HTTP cache.
export function createScan(date,{fixtures,analyse,notify,batch=24,parallel=4,boardMs=24000,matchMs=17000}){
 const controller=new AbortController(),{signal}=controller;
 const boards=new Map(),jobs=new Map();
 let budget=batch,started=0,active=0,preferred='',cursor=0,draining=false;
 function state(){
  const pending=sports.filter(s=>!boards.get(s)?.done);
  const all=[...jobs.values()].filter(j=>playable(j.event));
  const waiting=all.filter(j=>j.state==='waiting');
  return {date,pending,boards,jobs:all,active,waiting:waiting.length,
   busy:!!(pending.length||active||waiting.length&&started<budget),
   finished:all.filter(j=>j.state==='done').length,
   failed:all.filter(j=>j.error).length,limit:budget,
   results:all.flatMap(j=>j.result?.candidates||[]),
   lines:all.reduce((s,j)=>s+(j.result?.quoted||0),0),
   markets:all.reduce((s,j)=>s+(j.result?.markets||0),0)};
 }
 function emit(){if(!signal.aborted)notify(state())}
 function accept(s,d,done,error=false){
  if(signal.aborted||boards.get(s)?.done)return;
  const previous=boards.get(s);
  const rows=(d?.rows||[]).filter(e=>e.sport===s&&Number.isFinite(Date.parse(e.date))&&day(e.date)===date);
  const next=new Map();
  if(error&&previous)for(const [k,e] of previous.entries)next.set(k,e);
  for(const raw of rows){
   if(!playable(raw))continue;
   const k=fixtureKey(raw);
   const prior=next.get(k);
   if(prior&&priority(prior)>=priority(raw))continue;
   next.set(k,raw);
  }
  const stamp=new Date().toISOString();
  for(const [id,job] of jobs)if(job.event.sport===s&&!next.has(id)){
   if(job.state!=='waiting')budget++;
   jobs.delete(id);
  }
  for(const [id,raw] of next){
   const old=jobs.get(id);
   if(old&&old.version===version(raw))continue;
   const event={...raw,captureTime:raw.captureTime||stamp};
   if(old&&old.state!=='waiting')budget++;
   jobs.set(id,{id,event,version:version(raw),state:'waiting',result:null});
  }
  boards.set(s,{done,error,entries:next,coverage:d?.coverage||previous?.coverage||'',total:error?previous?.total||0:rows.length});
  pump();emit();
 }
 function choose(){
  const options=[...jobs.values()].filter(j=>j.state==='waiting'&&playable(j.event));
  if(!options.length)return;
  const start=cursor;
  const order=preferred?[preferred,...sports.filter(s=>s!==preferred)]:sports.map((_,i)=>sports[(start+i)%sports.length]);
  for(const s of order){
   const best=options.filter(j=>j.event.sport===s).sort((a,b)=>priority(b.event)-priority(a.event)||Date.parse(a.event.date)-Date.parse(b.event.date))[0];
   if(!best)continue;
   // Leave space for sports with slower calendars, especially on large football days.
   if(sports.some(k=>!boards.get(k)?.done&&!boards.get(k)?.entries.size)&&s!==preferred&&
      [...jobs.values()].filter(j=>j.state!=='waiting'&&j.event.sport===s).length>=Math.max(2,Math.floor(batch/4)))continue;
   cursor=(sports.indexOf(s)+1)%sports.length;
   return best;
  }
 }
 function pump(){
  if(draining||signal.aborted)return;
  draining=true;
  while(active<parallel&&started<budget){
   const job=choose();if(!job)break;
   job.state='running';active++;started++;
   const alive=()=>!signal.aborted&&jobs.get(job.id)===job&&job.state==='running'&&playable(job.event);
   const update=(event,history,players)=>{
    if(!alive())return;
    const result=screen(event,history,players);
    job.result=result;job.eventData=event;emit();
   };
   limitTime(()=>analyse(job.event,update,alive,signal),matchMs,signal)
    .catch(()=>{if(alive())job.error=true})
    .finally(()=>{job.state='done';active--;if(signal.aborted)return;pump();emit()});
  }
  draining=false;
 }
 function start(){
  for(const s of sports){
   limitTime(()=>fixtures(s,leagues[s],date,date,d=>accept(s,d,false)),boardMs,signal)
    .then(d=>accept(s,d,true),()=>accept(s,null,true,true));
  }
  emit();
 }
 return {start,state,close:()=>controller.abort(),
  prefer(s){preferred=s;pump();emit()},
  more(){if(signal.aborted)return;budget+=batch;pump();emit()}};
}
