import {decimal} from './model.mjs';
const fresh=(stamp,now)=>Number.isFinite(stamp)&&stamp<=now&&now-stamp<90000;
export function currentOffers(e,records,now=Date.now()){
 const result=(e.offers||[]).filter(o=>o.inPlay&&fresh(Date.parse(o.quoteTime),now));
 for(const o of records||[]){
  const book=o.provider?.name;
  if(!book||o.suspended||o.isSuspended||!(o.isLive===true||o.inPlay===true||o.type?.name==='live'))continue;
  const quoteTime=o.lastUpdated||o.lastModified||o.updateTimeStamp;
  if(!fresh(Date.parse(quoteTime),now))continue;
  const money=k=>decimal(o.moneyline?.[k]?.current?.odds??o[k+'TeamOdds']?.current?.moneyLine?.american??o[k+'TeamOdds']?.moneyLine);
  const prices=[money('home'),...(e.sport==='soccer'?[money('draw')]:[]),money('away')];
  const hi=o.total?.over?.current,lo=o.total?.under?.current;
  const number=x=>typeof x==='number'?x:typeof x==='string'&&/^[ou]?\d+(\.\d+)?$/i.test(x)?Number(x.replace(/^[ou]/i,'')):NaN;
  const line=number(hi?.line??o.overUnder),underLine=number(lo?.line??o.overUnder);
  const pair=[decimal(hi?.odds??o.overOdds),decimal(lo?.odds??o.underOdds)];
  const totalMarket=line===underLine&&line>=0&&line%1===.5&&pair.every(v=>v>1)?{line,prices:pair}:null;
  if(totalMarket||prices.every(v=>v>1))result.push({book,quoteTime,prices,totalMarket,inPlay:true});
 }
 return result;
}
const cache=new Map();
export async function houseBoard(e,extra=[]){
 const regional=e.state==='pre'&&e.teams?.length===2?fetch('/api/regional-lines?'+new URLSearchParams({home:e.teams[0].name,away:e.teams[1].name,sport:e.sport,date:e.date}),{signal:AbortSignal.timeout(8500)}).then(r=>r.ok?r.json():{}).catch(()=>({})):Promise.resolve({});

 const key=[e.sport,e.slug,e.event,e.id].join('/');
 let items=[];
 if(!e.external&&/^\d+$/.test(e.event)&&/^\d+$/.test(e.id)){
  const prev=cache.get(key);
  if(!prev||Date.now()-prev.at>15000){
   async function read(url){try{const r=await fetch(url,{signal:AbortSignal.timeout(5200)});return r.ok?await r.json():{}}catch{return {}}}
   const data=Promise.all([
    read('/api/house/'+key),
    e.state==='pre'?read('/api/sports/'+e.sport+'/'+e.slug+'/summary?event='+e.event):{}
   ]).then(([core,summary])=>{
    const competition=summary.header?.competitions?.find(c=>String(c.id)===String(e.id));
    const picks=competition&&String(e.event)===String(e.id)?summary.pickcenter||[]:[];
    return [...picks,...(competition?.odds||[]),...(core.items||[])];
   });
   if(cache.size>350)cache.delete(cache.keys().next().value);
   cache.set(key,{at:Date.now(),data});
  }
  items=await cache.get(key).data;
 }
 const local=await regional;
 return {...e,regionalStatus:local.status||'unavailable',specials:local.specials||[],props:local.props||[],offers:e.state==='pre'?pregameOffers({...e,offers:[...(e.offers||[]),...(local.offers||[])]},[...extra,...items]):currentOffers(e,[...extra,...items])};
}

export function pregameOffers(event,records,now=Date.now()){
 if(event.state!=='pre'||Date.parse(event.date)<=now)return [];
 const usable=o=>o.book?.trim()&&!o.inPlay&&!o.archive&&!o.suspended&&(!o.quoteTime||(Date.parse(o.quoteTime)<=now&&now-Date.parse(o.quoteTime)<86400000));
 const offers=(event.offers||[]).filter(usable);
 for(const raw of records){
  if(raw.suspended||raw.isSuspended||raw.isLive||raw.inPlay||raw.type?.name==='live')continue;
  const book=raw.provider?.name,quoteTime=raw.lastUpdated||raw.lastModified||raw.updateTimeStamp;
  if(!usable({book,quoteTime}))continue;
  const money=side=>decimal(raw.moneyline?.[side]?.current?.odds??raw.moneyline?.[side]?.close?.odds??raw[side+'TeamOdds']?.current?.moneyLine?.american??raw[side+'TeamOdds']?.moneyLine);
  const prices=[money('home'),...(event.sport==='soccer'?[money('draw')]:[]),money('away')];
  const total=dir=>raw.total?.[dir]?.current||raw.total?.[dir]?.close||{};
  const line=dir=>{const v=total(dir).line??raw.overUnder;return /^[ou]?\d+(\.\d+)?$/i.test(String(v))?Number(String(v).replace(/^[ou]/i,'')):NaN};
  const pair=['over','under'].map(dir=>decimal(total(dir).odds??raw[dir+'Odds']));
  const totalMarket=line('over')===line('under')&&pair.every(x=>x>1)?{line:line('over'),prices:pair}:null;
  const spread=side=>raw.pointSpread?.[side]?.current||raw.pointSpread?.[side]?.close||{};
  const sides=['home','away'].map(side=>spread(side));
  const handicap=sides.every(x=>x.line!=null&&String(x.line).trim()!==''&&Number.isFinite(Number(x.line))&&decimal(x.odds)>1)&&Number(sides[0].line)===-Number(sides[1].line)?{line:Number(sides[0].line),prices:sides.map(x=>decimal(x.odds))}:null;
  if(prices.some(x=>x>1)||totalMarket||handicap)offers.push({book,prices,totalMarket,handicap,quoteTime});
 }
 const books=new Map();
 for(const o of offers){
  const k=o.book.toLowerCase();
  if(!books.has(k))books.set(k,{winner:null,totals:new Map(),handicaps:new Map()});
  const b=books.get(k);
  if(o.prices?.some(p=>p>1))b.winner=o;
  if(o.handicap)b.handicaps.set(o.handicap.line,o);
  if(o.totalMarket)b.totals.set(o.totalMarket.line,o);
 }
 const merged=[];
 for(const {winner,totals,handicaps} of books.values()){
  if(winner)merged.push({...winner,totalMarket:null,handicap:null});
  for(const o of handicaps.values())merged.push({...o,totalMarket:null,prices:[]});
  for(const o of totals.values())merged.push({...o,handicap:null,prices:event.sport==='soccer'?[null,null,null]:[null,null]});
 }
 return merged;
}
export function publishedRows(e){
 const rows=new Map(),labels=[e.teams[0].name,...(e.sport==='soccer'?['Empate']:[]),e.teams[1].name];
 function add(o,label,price){
  if(!o.book||!Number.isFinite(price)||price<=1)return;
  const key=o.book.toLowerCase()+'|'+label,previous=rows.get(key);
  if(previous&&!previous.archive&&o.archive)return;
  rows.set(key,{label,book:o.book,price,quoteTime:o.quoteTime,archive:!!o.archive});
 }
 for(const o of [...(e.references||[]),...(e.offers||[])]){
  if(!o.book||o.inPlay)continue;
  o.prices?.forEach((p,i)=>add(o,'Resultado · '+labels[i],p));
  const m=o.totalMarket;if(e.sport!=='tennis'&&m&&Number.isFinite(m.line))m.prices.forEach((p,i)=>add(o,(i?'Menos':'Más')+' de '+m.line+(e.sport==='soccer'?' goles':' puntos'),p));
  const h=o.handicap;if(h&&Number.isFinite(h.line))h.prices.forEach((p,i)=>{const line=i?-h.line:h.line;add(o,'Hándicap · '+e.teams[i].name+' '+(line>0?'+':'')+line,p)});
 }
 for(const q of e.specials||[]){
  if(Date.now()-Date.parse(q.quoteTime)>=3600000)continue;
  q.prices.forEach((p,i)=>add(q,(q.side<0?'Partido':e.teams[q.side].name)+' · '+(i?'menos':'más')+' de '+q.line+' '+({points:'puntos',goals:'goles',corners:'córners',games:'juegos',sets:'sets'}[q.key]),p));
 }
 const stats={pts:'puntos',reb:'rebotes',ast:'asistencias',three:'triples',pra:'puntos + rebotes + asistencias'};
 for(const q of e.props||[]){
  const age=Date.now()-Date.parse(q.quoteTime);
  if(!(age>=0&&age<3600000)||!stats[q.stat]||!q.player||!Number.isFinite(q.line))continue;
  q.prices?.forEach((p,i)=>add(q,q.player+' · '+(i?'menos':'más')+' de '+q.line+' '+stats[q.stat],p));
 }
 return [...rows.values()];
}
