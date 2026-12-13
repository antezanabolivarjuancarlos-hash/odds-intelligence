import {fotmobDay,openMatches} from './calendars.mjs';
import {day,addDays,normalize} from './model.mjs';
import {name} from './pricefiles.mjs';
const leagueIds={'4328':'eng.1','4329':'eng.2','4331':'ger.1','4332':'ita.1','4334':'fra.1','4335':'esp.1','4358':'nor.1'};
export const boardRange=date=>[addDays(date,-1),addDays(date,1)].map(d=>d.replaceAll('-','')).join('-');
const localHour=new Intl.DateTimeFormat('en-GB',{timeZone:'America/La_Paz',hour:'2-digit',hourCycle:'h23'});
export function timeBand(date){
 const h=Number(localHour.format(new Date(date)));
 return Math.floor(h/6);
}
export function extraFootball(rows,date){
 return rows.flatMap(x=>{
  const t=x.startTimestamp*1000,state={notstarted:'pre',inprogress:'in',finished:'post'}[x.status];
  if(!x.id||!x.tournament?.id||!state||!Number.isFinite(t)||(x.startTimeTBD?new Date(t).toISOString().slice(0,10):day(t))!==date||x.teams?.length!==2||!x.teams.every(v=>v?.name))return [];
  return [{id:'sf-'+x.id,event:String(x.id),sport:'soccer',external:true,source:'Sofascore',slug:'sf.'+x.tournament.id,league:[x.tournament.country,x.tournament.name].filter(Boolean).join(' · '),date:new Date(t).toISOString(),timePending:!!x.startTimeTBD,state:x.startTimeTBD?'unknown':state,detail:x.startTimeTBD?'Hora por confirmar':x.detail||'',teams:x.teams.map((v,i)=>({id:String(v.id),name:v.name,short:v.name,score:x.scores?.[i]??'—'})),offers:[]}];
 });
}
export function sportsEvents(items,date){
 return items.flatMap(r=>{
  const timePending=!r.strTimestamp&&!r.strTime;
  const stamp=r.strTimestamp||(r.dateEvent?r.dateEvent+'T'+(r.strTime||'12:00:00'):null);
  if(!r.idEvent||!r.strHomeTeam||!r.strAwayTeam||!stamp)return [];
  const t=Date.parse(stamp+(/(?:Z|[+-]\d\d:\d\d)$/.test(stamp)?'':'Z'));
  if(!Number.isFinite(t)||day(t)!==date)return [];
  const st=String(r.strStatus||'').toUpperCase(),state=/^(1H|2H|ET|LIVE|IN PLAY|HT)$/.test(st)?'in':/^(FT|AET|PEN|MATCH FINISHED)$/.test(st)?'post':/^(NS|NOT STARTED|SCHEDULED)$/.test(st)?'pre':'unknown';
  
  const teams=['Home','Away'].map(k=>({name:r['str'+k+'Team'],short:r['str'+k+'Team'],id:r['id'+k+'Team'],score:r['int'+k+'Score']??'—',logo:r['str'+k+'TeamBadge']||''}));
  return [{id:'db-'+r.idEvent,event:r.idEvent,external:true,sport:'soccer',source:'TheSportsDB',slug:leagueIds[r.idLeague]||'sportsdb.'+r.idLeague,league:r.strLeague||'Competición por confirmar',teams,state:timePending?'unknown':state,date:new Date(t).toISOString(),timePending,detail:st==='HT'?'Halftime':st||'Estado pendiente',displayClock:/^\d{1,3}'?$/.test(r.strProgress||'')?r.strProgress:'',venue:r.strVenue||'',offers:[],link:'https://www.thesportsdb.com/event/'+encodeURIComponent(r.idEvent)}];
 });
}
export function unionRows(main,extra){
 const ids=new Map();for(const e of main){const old=ids.get(e.id);if(!old||old.slug==='all'||e.offers.length>old.offers.length)ids.set(e.id,e)}
 const all=[...ids.values()].map(e=>({...e,leagueRefs:[...(e.leagueRefs||[])]})),pairs=new Map();
 const pair=e=>e.teams.map(t=>name(t.name)||t.name.trim().toLowerCase()).join('|');
 function index(e){const key=pair(e);if(!pairs.has(key))pairs.set(key,[]);pairs.get(key).push(e);ids.set(e.id,e)}
 all.forEach(index);
 for(const e of extra){
  const same=ids.get(e.id)||(pairs.get(pair(e))||[]).find(t=>!t.timePending&&!e.timePending&&Math.abs(Date.parse(t.date)-Date.parse(e.date))<=600000);
  if(same){if(same.slug!==e.slug&&!same.leagueRefs.some(r=>r.slug===e.slug))same.leagueRefs.push({slug:e.slug,name:e.league});
   if(e.source==='Sofascore'&&e.sport==='soccer'){same.sofaEvent=e.event;same.sofaIds=e.teams.map(t=>t.id)}
   if(e.source==='FotMob')same.fotmobEvent=e.event;
   continue;
  }
  const entry={...e,leagueRefs:[...(e.leagueRefs||[])]};all.push(entry);index(entry);
 }
 return all.sort((a,b)=>a.date.localeCompare(b.date)||a.league.localeCompare(b.league));
}
const pending=new Map(),lastComplete=new Map();
export function worldwide(date,catalog,api,progress){
 const current=pending.get(date);
 if(current&&(current.busy||Date.now()-current.at<30000)){if(progress&&current.busy){current.listeners.add(progress);if(current.latest)progress(current.latest)}return current.promise}
 const listeners=new Set(progress?[progress]:[]),main=[],extra=[],failed=[];let good=0,checked=0,source='consultando',extraSource='consultando',fotmob='consultando',openliga='consultando',any=false;
 const rescue=new Set(['esp.1','eng.1','ger.1','ita.1','fra.1','uefa.champions','bol.1']);
 const unique=[...new Set(catalog.map(c=>c.slug))],chunks=Math.ceil(unique.length/10);
 function snapshot(){
  const rows=unionRows(main,extra),old=lastComplete.get(date);
  if(old&&Date.now()-old.at<900000){
   const absent=e=>e.source==='FotMob'?fotmob==='sin respuesta'||fotmob==='consultando':e.source==='Sofascore'?extraSource!=='consultada':e.source==='OpenLigaDB'?openliga==='sin respuesta'||openliga==='consultando'||openliga.includes('parcial'):e.external?source!=='consultada':failed.includes(e.slug)||checked<chunks;
   const carry=old.rows.filter(e=>(!e.cachedAt||Date.now()-e.cachedAt<900000)&&absent(e)&&!rows.some(x=>x.id===e.id)).map(e=>({...e,state:'unknown',detail:'Pendiente de actualizar',offers:[],cached:true,cachedAt:e.cachedAt||old.at}));
   rows.splice(0,rows.length,...unionRows(rows,carry));
  }
  return {rows,missing:[],coverage:rows.length+' encuentros · '+good+'/'+unique.length+' competiciones ESPN respondieron · TheSportsDB '+source+' · Sofascore '+extraSource+' · FotMob '+fotmob+' · OpenLigaDB '+openliga+(failed.length?' · '+failed.length+' ligas sin respuesta':''),failed:[...failed]};
 }
 function notify(){const d=snapshot();const state=pending.get(date);if(state?.listeners===listeners)state.latest=d;for(const cb of listeners)cb(d)}
 async function read(path){const r=await fetch(path,{signal:AbortSignal.timeout(17000)});if(!r.ok)throw Error();return r.json()}
 async function batch(i){const slugs=unique.slice(i*10,i*10+10);
  try{const a=await read('/api/league-scan/'+date+'/'+i);
   for(const x of a.groups){if(x.error){failed.push(x.slug);continue}good++;any=true;main.push(...normalize(x,'soccer',x.slug,catalog,date))}
   }catch{failed.push(...slugs)}checked++;if(checked%2===0||checked===chunks)notify();
  // The individual endpoint also has a browser fallback when the grouped request fails.
  for(const slug of slugs.filter(slug=>rescue.has(slug)&&failed.includes(slug))){
   const task=api('sports/soccer/'+slug+'/scoreboard?dates='+boardRange(date)+'&limit=1000',45000).then(d=>{
    if(!Array.isArray(d?.events))return;
    main.push(...normalize(d,'soccer',slug,catalog,date));
    const idx=failed.indexOf(slug);if(idx>=0)failed.splice(idx,1);
    good++;any=true;notify();
   }).catch(()=>{});
   recoveries.push(task);
  }
 }
 let next=0;const recoveries=[];
 const promise=Promise.all([
  api('sports/soccer/all/scoreboard?dates='+boardRange(date)+'&limit=1000').then(d=>{if(Array.isArray(d.events)){any=true;main.push(...normalize(d,'soccer','all',catalog,date));notify()}}).catch(()=>{}),
  Promise.allSettled([date,addDays(date,1)].map(async d=>sportsEvents((await read('/api/world-events/'+d)).events,date))).then(results=>{const ok=results.filter(x=>x.status==='fulfilled');source=ok.length===2?'consultada':ok.length?'parcial':'sin respuesta';for(const x of ok){any=true;extra.push(...x.value)}notify()}),
  Promise.allSettled([date,addDays(date,1)].map(async d=>extraFootball((await read('/api/soccer-day/'+d)).events,date))).then(results=>{const ok=results.filter(x=>x.status==='fulfilled');extraSource=ok.length===2?'consultada':ok.length?'parcial':'sin respuesta';for(const x of ok){any=true;extra.push(...x.value)}notify()}),
  read('/api/fotmob-day/'+date).then(d=>{const rows=fotmobDay(d.leagues,date);extra.push(...rows);any=true;fotmob=rows.length+' partidos'}).catch(()=>{fotmob='sin respuesta'}).finally(notify),
  read('/api/openliga-round').then(d=>{const rows=openMatches(d.events,date);extra.push(...rows);any=true;openliga=rows.length+' partidos'+(d.partial?' (parcial)':'')}).catch(()=>{openliga='sin respuesta'}).finally(notify),
  api('sports/soccer/all/scoreboard?dates='+date.replaceAll('-','')+'&limit=1000').then(d=>{if(Array.isArray(d.events)){main.push(...normalize(d,'soccer','all',catalog,date));any=true;notify()}}).catch(()=>{}),
  ...Array.from({length:4},async()=>{while(next<chunks)await batch(next++)})
 ]).then(()=>Promise.allSettled(recoveries)).then(()=>{if(!any)throw Error('Sin fuentes');const result=snapshot();lastComplete.set(date,{at:Date.now(),rows:result.rows});if(lastComplete.size>6)lastComplete.delete(lastComplete.keys().next().value);return result}).finally(()=>{listeners.clear();const hit=pending.get(date);if(hit?.promise===promise){hit.busy=false;hit.at=Date.now()}});
 pending.set(date,{at:Date.now(),promise,listeners,busy:true});if(pending.size>6)pending.delete(pending.keys().next().value);return promise;
}
