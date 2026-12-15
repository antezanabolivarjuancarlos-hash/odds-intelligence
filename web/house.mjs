import {readOffer} from './feed-odds.mjs';
const fresh=(stamp,now)=>Number.isFinite(stamp)&&stamp<=now&&now-stamp<90000;
export function currentOffers(e,records,now=Date.now()){
 const result=(e.offers||[]).filter(o=>o.inPlay&&fresh(Date.parse(o.quoteTime),now));
 for(const raw of records||[]){
  const o=readOffer(raw,e.sport,true);
  if(!o||!fresh(Date.parse(o.quoteTime),now))continue;
  if(o.totalMarket?.line%1!==.5||!o.totalMarket?.prices.every(x=>x>1))o.totalMarket=null;
  if(o.totalMarket||o.prices.every(v=>v>1))result.push(o);
 }
 return result;
}
const cache=new Map();
const list=x=>Array.isArray(x)?x:[];
async function read(url,timeout=4200){
 try{
  const r=await fetch(url,{signal:AbortSignal.timeout(timeout),cache:'no-store',credentials:url.startsWith('/')?'same-origin':'omit',referrerPolicy:'no-referrer'});
  return r.ok?await r.json():null;
 }catch{return null}
}
// Fixed ESPN hosts and numeric event IDs only. Never send slip text or images.
async function feeds(e,key){
 const root='https://site.api.espn.com/apis/site/v2/sports/'+e.sport+'/'+e.slug;
 const core='https://sports.core.api.espn.com/v2/sports/'+e.sport+'/leagues/'+e.slug+'/events/'+e.event+'/competitions/'+e.id+'/odds';
 const summary='/summary?event='+e.event;
 const browser=typeof window!=='undefined';
 const pre=e.state==='pre';
 const getCore=async()=>{
  const result=await read('/api/house/'+key);
  if(list(result?.items).length||!browser)return list(result?.items);
  const resp=await read(core+'?limit=30',3400);
  return (await Promise.all(list(resp?.items).slice(0,8).map(x=>{
   if(x?.provider)return x;
   const id=String(x?.$ref||'').match(/\/odds\/(\d+)(?:\?|$)/)?.[1];
   return id?read(core+'/'+id,2200):null;
  }))).filter(x=>x?.provider);
 };
 const getSummary=async()=>{
  if(!pre)return [];
  const info=await read('/api/sports/'+e.sport+'/'+e.slug+summary) || (browser&&await read(root+summary,3500));
  const c=list(info?.header?.competitions).find(c=>String(c.id)===String(e.id));
  if(!c||c.status?.type?.state&&c.status.type.state!=='pre')return [];
  return [...(String(e.event)===String(e.id)?list(info.pickcenter):[]),...list(c.odds)];
 };
 const getBoard=async()=>{
  if(!pre||!browser||!Number.isFinite(Date.parse(e.date)))return [];
  const date=new Date(e.date).toISOString().slice(0,10).replaceAll('-','');
  const response=await read(root+'/scoreboard?dates='+date+'&limit=1000');
  const game=list(response?.events).find(x=>String(x.id)===String(e.event));
  const c=list(game?.competitions).find(x=>String(x.id)===String(e.id));
  return c&&c.status?.type?.state==='pre'?list(c.odds):[];
 };
 const feeds=await Promise.allSettled([getBoard(),getSummary(),getCore()]);
 return feeds.flatMap(x=>x.status==='fulfilled'?x.value:[]).filter(Boolean);
}
export async function houseBoard(e,extra=[],force=false){
 const regional=e.state==='pre'&&e.teams?.length===2?fetch('/api/regional-lines?'+new URLSearchParams({home:e.teams[0].name,away:e.teams[1].name,sport:e.sport,date:e.date}),{signal:AbortSignal.timeout(8500)}).then(r=>r.ok?r.json():{}).catch(()=>({})):Promise.resolve({});

 const key=[e.sport,e.slug,e.event,e.id].join('/');
 let items=[];
 if(!e.external&&/^(?:soccer|basketball|football)\/[a-z0-9._-]{1,60}\/\d{1,12}\/\d{1,12}$/.test(key)){
  const k=e.state+'/'+key;
  if(force||!cache.has(k)||Date.now()-cache.get(k).at>15000){
   if(cache.size>350)cache.delete(cache.keys().next().value);
   cache.set(k,{at:Date.now(),data:feeds(e,key)});
  }
  items=await cache.get(k).data;
 }
 const local=await regional;
 return {...e,regionalStatus:local.status||'unavailable',specials:local.specials||[],props:local.props||[],offers:e.state==='pre'?pregameOffers({...e,offers:[...(e.offers||[]),...(local.offers||[])]},[...extra,...items]):currentOffers(e,[...extra,...items])};
}

export const bookKey=s=>s.toLowerCase().replace(/\.com\b/g,'').replace(/[^a-z0-9]/g,'');
const newer=(o,prev)=>!prev||!prev.quoteTime||!!o.quoteTime&&Date.parse(o.quoteTime)>=Date.parse(prev.quoteTime);
export function pregameOffers(event,records,now=Date.now()){
 if(event.state!=='pre'||Date.parse(event.date)<=now)return [];
 const usable=o=>o?.book?.trim?.()&&!o.inPlay&&!o.archive&&!o.suspended&&!o.isSuspended&&(!o.seenAt||Date.parse(o.seenAt)<=now&&now-Date.parse(o.seenAt)<120000)&&(!o.quoteTime||(Date.parse(o.quoteTime)<=now&&now-Date.parse(o.quoteTime)<86400000));
 const offers=(event.offers||[]).filter(usable);
 for(const raw of records){
  const offer=readOffer(raw,event.sport);
  if(offer&&usable(offer))offers.push(offer);
 }
 const books=new Map();
 for(const o of offers){
  const k=bookKey(o.book);
  if(!books.has(k))books.set(k,{winner:null,totals:new Map(),handicaps:new Map()});
  const b=books.get(k);
  if(o.prices?.some(p=>p>1)&&newer(o,b.winner))b.winner=o;
  if(o.handicap&&newer(o,b.handicaps.get(o.handicap.line)))b.handicaps.set(o.handicap.line,o);
  if(o.totalMarket&&newer(o,b.totals.get(o.totalMarket.line)))b.totals.set(o.totalMarket.line,o);
 }
 const merged=[];
 for(const {winner,totals,handicaps} of books.values()){
  if(winner)merged.push({...winner,totalMarket:null,handicap:null});
  for(const o of handicaps.values())merged.push({...o,totalMarket:null,prices:[]});
  for(const o of totals.values())merged.push({...o,handicap:null,prices:event.sport==='soccer'?[null,null,null]:[null,null]});
 }
 return merged;
}
export function publishedRows(e,now=Date.now()){
 const rows=new Map(),labels=[e.teams[0].name,...(e.sport==='soccer'?['Empate']:[]),e.teams[1].name];
 function add(o,label,price,target,limit=3600000){
  if(!o.book||o.inPlay||o.suspended||o.isSuspended||!Number.isFinite(price)||price<=1)return;
  const time=Date.parse(o.quoteTime||e.captureTime);
  if(o.quoteTime&&!(time<=now&&now-time<(o.archive?604800000:limit)))return;
  const key=bookKey(o.book)+'|'+JSON.stringify(target),previous=rows.get(key);
  if(previous&&(!previous.archive&&o.archive||previous.archive===!!o.archive&&!newer(o,previous)))return;
  // Normalize only the complete set of prices supplied together by this book.
  const pair=target.key==='margin'?o.handicap?.prices:o.totalMarket&&['goals','points'].includes(target.key)?o.totalMarket.prices:o.prices;
  const complete=Array.isArray(pair)&&pair.length>=2&&pair.every(x=>Number.isFinite(x)&&x>1);
  const fairShare=complete?(1/price)/pair.reduce((sum,x)=>sum+1/x,0):null;
  rows.set(key,{label,fairShare,validUntil:time+(o.archive?604800000:limit),book:o.book,price,seenAt:o.seenAt,quoteTime:o.quoteTime,archive:!!o.archive,target,source:o.archive?'Football-Data':o.source||'Odds-API.io'});
 }
 for(const o of [...(e.references||[]),...(e.offers||[])]){
  if(!o.book||o.inPlay)continue;
  if(Array.isArray(o.prices)&&o.prices.length===labels.length)o.prices.forEach((p,i)=>{
   const draw=e.sport==='soccer'&&i===1;
   add(o,'Resultado · '+labels[i],p,{key:draw?'draw':'win',side:draw?-1:i?1:0,line:.5,over:true});
  });
  const m=o.totalMarket;
  if(e.sport!=='tennis'&&m&&Array.isArray(m.prices)&&m.prices.length===2&&Number.isFinite(m.line)&&m.line>=0)m.prices.forEach((p,i)=>add(o,(i?'Menos':'Más')+' de '+m.line+(e.sport==='soccer'?' goles':' puntos'),p,{key:e.sport==='soccer'?'goals':'points',side:-1,line:m.line,over:!i}));
  const h=o.handicap;
  if(h&&Array.isArray(h.prices)&&h.prices.length===2&&Number.isFinite(h.line))h.prices.forEach((p,i)=>{
   const line=i?-h.line:h.line;
   add(o,'Hándicap · '+e.teams[i].name+' '+(line>0?'+':'')+line,p,{key:'margin',side:i,line:-line,over:true});
  });
 }
 const titles={points:'puntos',goals:'goles',corners:'córners',games:'juegos',sets:'sets',shots:'remates',target:'remates a puerta',yellow:'amarillas',fouls:'faltas',offsides:'fueras de juego'};
 for(const q of e.specials||[]){
  if(!q.quoteTime||!Array.isArray(q.prices)||q.prices.length!==2||q.line<0||!titles[q.key]||![-1,0,1].includes(q.side)||!Number.isFinite(q.line))continue;
  q.prices?.forEach((p,i)=>add(q,(q.side<0?'Partido':e.teams[q.side].name)+' · '+(i?'menos':'más')+' de '+q.line+' '+titles[q.key],p,{key:q.key,side:q.side,line:q.line,over:!i},3600000));
 }
 const stats={pts:'puntos',reb:'rebotes',ast:'asistencias',three:'triples',pra:'puntos + rebotes + asistencias',shots:'remates',target:'remates a puerta',passYds:'yardas de pase',rushYds:'yardas de carrera',recYds:'yardas de recepción'};
 for(const q of e.props||[]){
  if(!q.quoteTime||!Array.isArray(q.prices)||q.prices.length!==2||q.line<0||!stats[q.stat]||!q.player||!Number.isFinite(q.line))continue;
  q.prices?.forEach((p,i)=>add(q,q.player+' · '+(i?'menos':'más')+' de '+q.line+' '+stats[q.stat],p,{key:q.stat,player:q.player,line:q.line,over:!i},3600000));
 }
 return [...rows.values()];
}
