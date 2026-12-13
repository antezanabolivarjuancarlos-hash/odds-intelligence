import {addDays,day,normalize} from './model.mjs';

function tour(label){
 const text=label.toLowerCase();
 if(/challenger|itf|utr|exhibition/.test(text))return 'otros';
 if(/wta/.test(text))return 'wta';
 if(/atp/.test(text))return 'atp';
 return 'otros';
}
export function extraTennis(payload,date,slug){
 const rows=[];
 for(const x of payload.events||[]){
  const dateTime=Number(x.startTimestamp)*1000;
  if(!dateTime||!Number.isFinite(dateTime)||day(dateTime)!==date||!x.homeTeam?.name||!x.awayTeam?.name)continue;
  const label=[x.tournament?.category?.name,x.tournament?.name].filter(Boolean).join(' · '),circuit=tour(label);
  if(slug!=='all'&&slug!==circuit)continue;
  const state={inprogress:'in',notstarted:'pre',finished:'post'}[x.status?.type];
  if(!state)continue;
  const teams=['home','away'].map(side=>{const t=x[side+'Team'],score=x[side+'Score']||{};return {id:String(t.id),name:t.name,short:t.shortName||t.name,score:score.current??'—',sets:Object.keys(score).filter(k=>/^period\d+$/.test(k)).sort().map(k=>score[k])}});
  rows.push({id:'tennis-sf-'+x.id,event:String(x.id),date:new Date(dateTime).toISOString(),sport:'tennis',slug:circuit,league:label,source:'Sofascore',external:true,teams,offers:[],state,detail:x.status.description||'',venue:''});
 }
 return rows;
}
const canonical=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').trim().split(/\s+/).sort().join(' ');
export function dbTennis(payload,date,slug){
 if(!Object.hasOwn(payload,'events'))throw Error();
 return (payload.events||[]).flatMap(r=>{
  const circuit=tour([r.strLeague,r.strGroup,r.strEventAlternate].filter(Boolean).join(' '));
  if(slug!=='all'&&slug!==circuit)return [];
  const names=[r.strHomeTeam,r.strAwayTeam].every(Boolean)?[r.strHomeTeam,r.strAwayTeam]:String(r.strEvent||'').split(/\s+(?:vs?\.?|versus)\s+/i);
  if(!r.idEvent||names.length!==2||names.some(n=>!n.trim()))return [];
  const stamp=r.strTimestamp||(r.dateEvent+'T'+(r.strTime||'12:00:00'));
  const t=Date.parse(stamp+(/(?:Z|[+-]\d\d:\d\d)$/i.test(stamp)?'':'Z'));
  if(!Number.isFinite(t)||day(t)!==date)return [];
  const state=/^(FT|finished|match finished)$/i.test(r.strStatus)?'post':/^(in play|live)$/i.test(r.strStatus)?'in':t>Date.now()?'pre':'unknown';
  return [{id:'tennis-db-'+r.idEvent,event:String(r.idEvent),external:true,sport:'tennis',slug:circuit,source:'TheSportsDB',league:r.strLeague||'Tenis',state,detail:r.strStatus||'',date:new Date(t).toISOString(),timePending:!r.strTimestamp&&!r.strTime,teams:names.map((name,i)=>({name,short:name,sets:r[i?'awaySets':'homeSets']||[],score:r[i?'intAwayScore':'intHomeScore']??'—'})),offers:[],link:'https://www.thesportsdb.com/event/'+encodeURIComponent(r.idEvent)}];
 });
}
export async function tennisDay(date,slug,api,extra,db,explorer,finished,progress){
 const featured=slug==='featured'; if(featured)slug='all';
 const circuits=slug==='all'?['atp','wta']:slug==='otros'?[]:[slug];
 const dates=[date,addDays(date,1)];
 const tasks=circuits.flatMap(c=>dates.map(async d=>{
  const data=await api('sports/tennis/'+c+'/scoreboard?dates='+d.replaceAll('-','')+'&limit=1000');
  if(!Array.isArray(data.events))throw Error();
  return normalize(data,'tennis',c,[],date);
 }));
 tasks.push(...dates.map(async d=>extraTennis(await extra(d),date,slug)));
 if(db)tasks.push(...dates.map(async d=>dbTennis(await db(d),date,slug)));
 if(explorer)tasks.push(...dates.map(async d=>{
  const data=await explorer(d);
  return dbTennis(data,date,slug).map(e=>({...e,id:'te-'+e.event,source:'TennisExplorer',link:data.url,detail:e.state==='unknown'?'Marcador pendiente':''}));
 }));
 if(finished)tasks.push(...dates.map(async d=>{
  const data=await finished(d);
  return dbTennis(data,date,slug).map(e=>({...e,id:'te-'+e.event,source:'TennisExplorer',link:data.url}));
 }));
 const rows=[];
 function merge(events){for(const e of events){
  if(featured&&(!['atp','wta'].includes(e.slug)||/challenger|ITF|exhibition/i.test(e.league)))continue;
  const names=e.teams.map(t=>canonical(t.name)).sort().join('|');
  const index=rows.findIndex(old=>old.id===e.id||!/(?:^|\|)(?:tbd|definir por)(?:$|\|)/.test(names)&&old.teams.map(t=>canonical(t.name)).sort().join('|')===names&&Math.abs(Date.parse(e.date)-Date.parse(old.date))<6*3600000);
  if(index<0)rows.push(e);
  else{
   const old=rows[index];
   const best=(e.state==='post'&&old.state!=='post')||(e.state==='in'&&old.state==='pre')?e:old;
   const source=[old,e].find(m=>m.sofaIds||m.source==='Sofascore');
   if(source){
    const ids=best.teams.map(t=>{
     const i=source.teams.findIndex(v=>canonical(t.name)===canonical(v.name));
     return source.sofaIds?.[i]||source.teams[i]?.id;
    });
    if(ids.every(Boolean))best.sofaIds=ids;
   }
   rows[index]=best;
  }
 }
 }
 const results=await Promise.allSettled(tasks.map(async task=>{
  const batch=await task;merge(batch);if(batch.length&&rows.length&&progress)progress({rows:[...rows],coverage:'Tenis · Consultando el resto de las fuentes…',missing:[]});
 }));
 if(results.every(x=>x.status==='rejected'))throw Error();
 return {rows:rows.sort((a,b)=>Number(b.state==='in')-Number(a.state==='in')||a.date.localeCompare(b.date)),missing:[],coverage:'Tenis · '+(results.some(x=>x.status==='rejected')?'Cobertura parcial de las fuentes':'Fuentes consultadas')+' · '+([...new Set(rows.map(e=>e.source||'ESPN'))].join(', ')||'Sin partidos confirmados')+' · Hora de Bolivia'};
}
// Only derive game counts when the source contains a complete set-by-set score.
export function setStats(pairs,won,lost){
 const stats={setsWon:won,setsLost:lost};
 if(pairs.length!==won+lost||!pairs.length||pairs.some(pair=>pair.length!==2||!pair.every(v=>Number.isInteger(v)&&v>=0&&v<=7)||pair[0]===pair[1]))return stats;
 if(pairs.filter(([a,b])=>a>b).length!==won)return stats;
 const sum=side=>pairs.reduce((total,pair)=>total+pair[side],0);
 const gamesWon=sum(0),gamesLost=sum(1);
 return {...stats,gamesWon,gamesLost,games:gamesWon+gamesLost,firstSet:Number(pairs[0][0]>pairs[0][1]),
  tieBreak:Number(pairs.some(([a,b])=>a+b===13))};
}
function seasonStats(row,first){
 const count=index=>/^\d+$/.test(String(row[index]))?Number(row[index]):undefined;
 const faced=count(first?12:10),saved=count(first?13:11);
 const breaks=Number.isFinite(saved)&&faced>=saved?faced-saved:undefined;
 return {aces:count(first?6:7),doubleFaults:count(first?8:9),breaks};
}
async function espnRecent(e,api){
 if(!['atp','wta'].includes(e.slug))return [[],[]];
 const end=day(e.date),start=addDays(end,-42);
 const data=await api('sports/tennis/'+e.slug+'/scoreboard?dates='+start.replaceAll('-','')+'-'+end.replaceAll('-','')+'&limit=1000',300000);
 const past=normalize(data,'tennis',e.slug,[],start,end).filter(x=>x.state==='post'&&Date.parse(x.date)<Date.parse(e.date)&&!/(retir|walkover|aband|default)/i.test(x.detail));
 return e.teams.map(t=>[...new Map(past.map(x=>[x.id,x])).values()].flatMap(g=>{
  const i=g.teams.findIndex(p=>canonical(p.name)===canonical(t.name));if(i<0)return [];
  const [a,b]=[g.teams[i],g.teams[1-i]].map(p=>/^\d+$/.test(String(p.score))?Number(p.score):NaN);
  const pairs=(g.teams[i].sets||[]).map((v,k)=>[v,g.teams[1-i].sets?.[k]].map(x=>/^\d+$/.test(String(x))?Number(x):NaN));
  return Number.isFinite(a+b)&&a!==b?[{...setStats(pairs,a,b),date:g.date,won:a>b,sets:a+b,score:a+'–'+b,rival:g.teams[1-i].name,source:'ESPN'}]:[];
 }).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10));
}

const resultCache=new Map();
export function tennisResults(date){
 const old=resultCache.get(date);if(old&&Date.now()-old.time<300000)return old.value;
 const value=fetch('/api/tennis-explorer/'+date+'?results=1',{signal:AbortSignal.timeout(11500)}).then(async r=>{if(!r.ok)throw Error();return r.json()}).catch(err=>{resultCache.delete(date);throw err});
 if(resultCache.size>=70)resultCache.delete(resultCache.keys().next().value);
 resultCache.set(date,{value,time:Date.now()});return value;
}
const seasons=new Map();
async function seasonData(year,tour){
 const key=year+'/'+tour;const prev=seasons.get(key);if(prev&&Date.now()-prev.time<3600000)return prev.value;
 const value=fetch('/api/tennis-season/'+key,{signal:AbortSignal.timeout(10000)}).then(async r=>{if(!r.ok)throw Error();return (await r.json()).matches}).catch(err=>{seasons.delete(key);throw err});
 seasons.set(key,{value,time:Date.now()});return value;
}
export function seasonHistory(e,rows){
 const names=new Set(rows.flatMap(r=>[r[1],r[2]]));
 const simple=s=>canonical(s.replace(/\s*\(\d+\)$/,''));
 const lookup=t=>{
  const exact=[...names].filter(n=>simple(n)===simple(t));if(exact.length===1)return exact[0];
  const candidates=[...names].filter(n=>{const [first,...last]=n.split(' ');return last.length&&simple(last.join(' ')+' '+first[0])===simple(t)});
  return candidates.length===1?candidates[0]:null;
 };
 const cutoff=addDays(day(e.date),-14).replaceAll('-','');
 const unique=[...new Map(rows.map(r=>[r.slice(0,6).join('|'),r])).values()];
 return e.teams.map(t=>{
  const name=lookup(t.name);if(!name)return [];
  return unique.filter(r=>r[0]<cutoff&&(r[1]===name||r[2]===name)).sort((a,b)=>b[0].localeCompare(a[0])||Number(b[5])-Number(a[5])).slice(0,10).flatMap(r=>{
   const sets=r[3].match(/\d+-\d+(?:\(\d+\))?/g)||[];if(sets.length<2)return [];
   const week=r[0].replace(/(\d{4})(\d{2})(\d{2})/,'$1-$2-$3');
   const first=r[1]===name;
   const pairs=sets.map(v=>v.split('(')[0].split('-').map(Number)).map(pair=>first?pair:pair.reverse());
   const won=pairs.filter(([a,b])=>a>b).length;
   if(pairs.some(([a,b])=>a===b)||(won>pairs.length/2)!==first)return [];
   return [{...setStats(pairs,won,pairs.length-won),...seasonStats(r,first),date:week+'T12:00:00Z',week,won:first,sets:sets.length,score:r[3]+' (ganador primero)',rival:r[1]===name?r[2]:r[1],source:'TennisMyLife · '+r[4]}];
  });
 });
}
export async function recentTennis(e,api,results=tennisResults,season=seasonData,onSample){
 const date=day(e.date);
 const requests=Array.from({length:7},(_,i)=>results(addDays(date,-i-1)));
 const tours=e.slug==='wta'?['wta']:e.slug==='atp'?['atp','challenger']:/challenger/i.test(e.league)?['challenger','wta']:['atp','wta','challenger'];
 const year=Number(date.slice(0,4)),years=Number(date.slice(5,7))<=3?[year,year-1]:[year];
 const early=groups=>{if(groups.some(g=>g.length))onSample?.(groups);return groups};
 const tourData=Promise.allSettled(years.flatMap(y=>tours.map(t=>season(y,t)))).then(old=>early(seasonHistory(e,old.flatMap(x=>x.status==='fulfilled'?x.value:[]))));
 const [base,days,history]=await Promise.all([espnRecent(e,api).catch(()=>[[],[]]).then(early),Promise.allSettled(requests),tourData]);
 const key=s=>canonical(String(s).replace(/\s*\(\d+\)\s*$/,''));
 const records=days.flatMap(x=>x.status==='fulfilled'?x.value.events||[]:[]);
 return base.map((group,i)=>{
  const person=e.teams[i].name;
  const exact=key(person);
  // Only match a full name to an abbreviated one when that abbreviation is unambiguous in the returned results.
  const parts=person.replace(/\s*\(\d+\)$/,'').trim().split(/\s+/);
  const short=parts.length>1&&!person.includes('/')&&parts[0].length>2?key(parts.slice(1).join(' ')+' '+parts[0][0]):exact;
  const same=n=>key(n)===exact||(key(n)===short&&e.source!=='TennisExplorer'&&short!==exact&&String(n).includes('.'));
  const candidates=records.flatMap(r=>{
   const names=[r.strHomeTeam,r.strAwayTeam],side=names.findIndex(same),scores=[r.intHomeScore,r.intAwayScore];
   if(side<0||names.every(same)||!scores.every(v=>/^[0-3]$/.test(String(v)))||scores[0]===scores[1]||Date.parse(r.strTimestamp)>=Date.parse(e.date))return [];
   const a=Number(scores[side]),b=Number(scores[1-side]);
   if(a===b||Math.max(a,b)<2||!Number.isFinite(Date.parse(r.strTimestamp)))return [];
   return [{...setStats([],a,b),date:r.strTimestamp,won:a>b,sets:a+b,score:a+'–'+b,rival:names[1-side],source:'TennisExplorer'}];
  });
  const newest=[...group,...candidates];const oldest=newest.reduce((min,v)=>v.date<min?v.date:min,'9999');
  const prior=history[i].filter(v=>addDays(v.week,14)<oldest.slice(0,10));
  const seen=new Set();return [...group,...prior,...candidates.filter(v=>!group.some(g=>day(g.date)===day(v.date)))].sort((a,b)=>b.date.localeCompare(a.date)).filter(v=>{const k=day(v.date)+'|'+key(v.rival);if(seen.has(k))return false;seen.add(k);return true}).slice(0,10);
 });
}
