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
  return [{id:'tennis-db-'+r.idEvent,event:String(r.idEvent),external:true,sport:'tennis',slug:circuit,source:'TheSportsDB',league:r.strLeague||'Tenis',state,detail:r.strStatus||'',date:new Date(t).toISOString(),timePending:!r.strTimestamp&&!r.strTime,teams:names.map((name,i)=>({name,short:name,score:r[i?'intAwayScore':'intHomeScore']??'—'})),offers:[],link:'https://www.thesportsdb.com/event/'+encodeURIComponent(r.idEvent)}];
 });
}
export async function tennisDay(date,slug,api,extra,db,explorer){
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
 const results=await Promise.allSettled(tasks),rows=[];
 if(results.every(x=>x.status==='rejected'))throw Error();
 for(const r of results)if(r.status==='fulfilled')for(const e of r.value){
  if(featured&&(!['atp','wta'].includes(e.slug)||/challenger|ITF|exhibition/i.test(e.league)))continue;
  const names=e.teams.map(t=>canonical(t.name)).sort().join('|');
  const index=rows.findIndex(old=>old.id===e.id||!/(?:^|\|)(?:tbd|definir por)(?:$|\|)/.test(names)&&old.teams.map(t=>canonical(t.name)).sort().join('|')===names&&Math.abs(Date.parse(e.date)-Date.parse(old.date))<6*3600000);
  if(index<0)rows.push(e);else if(e.state==='in'&&rows[index].state==='pre')rows[index]=e;
 }
 return {rows:rows.sort((a,b)=>Number(b.state==='in')-Number(a.state==='in')||a.date.localeCompare(b.date)),missing:[],coverage:'Tenis · '+(results.some(x=>x.status==='rejected')?'Cobertura parcial de las fuentes':'Fuentes consultadas')+' · '+([...new Set(rows.map(e=>e.source||'ESPN'))].join(', ')||'Sin partidos confirmados')+' · Hora de Bolivia'};
}
export async function recentTennis(e,api){
 if(!['atp','wta'].includes(e.slug))return [[],[]];
 const end=day(e.date),start=addDays(end,-42);
 const data=await api('sports/tennis/'+e.slug+'/scoreboard?dates='+start.replaceAll('-','')+'-'+end.replaceAll('-','')+'&limit=1000',300000);
 const past=normalize(data,'tennis',e.slug,[],start,end).filter(x=>x.state==='post'&&Date.parse(x.date)<Date.parse(e.date)&&!/(retir|walkover|aband|default)/i.test(x.detail));
 return e.teams.map(t=>[...new Map(past.map(x=>[x.id,x])).values()].flatMap(g=>{
  const i=g.teams.findIndex(p=>canonical(p.name)===canonical(t.name));if(i<0)return [];
  const [a,b]=[g.teams[i],g.teams[1-i]].map(p=>/^\d+$/.test(String(p.score))?Number(p.score):NaN);
  return Number.isFinite(a+b)&&a!==b?[{date:g.date,won:a>b,sets:a+b}]:[];
 }).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10));
}
