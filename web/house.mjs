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
   const data=fetch('/api/house/'+key,{signal:AbortSignal.timeout(4500)}).then(async r=>r.ok?(await r.json()).items||[]:[]).catch(()=>[]);
   if(cache.size>350)cache.delete(cache.keys().next().value);
   cache.set(key,{at:Date.now(),data});
  }
  items=await cache.get(key).data;
 }
 const local=await regional;
 return {...e,props:local.props||[],offers:e.state==='pre'?pregameOffers({...e,offers:[...(e.offers||[]),...(local.offers||[])]},[...extra,...items]):currentOffers(e,[...extra,...items])};
}

export function pregameOffers(event,records,now=Date.now()){
 if(event.state!=='pre'||Date.parse(event.date)<=now)return [];
 const usable=o=>o.book?.trim()&&!o.inPlay&&!o.archive&&!o.suspended&&(!o.quoteTime||(Date.parse(o.quoteTime)<=now&&now-Date.parse(o.quoteTime)<86400000));
 const offers=(event.offers||[]).filter(usable);
 for(const raw of records){
  if(raw.suspended||raw.isSuspended||raw.isLive||raw.inPlay||raw.type?.name==='live')continue;
  const book=raw.provider?.name,quoteTime=raw.lastUpdated||raw.lastModified||raw.updateTimeStamp;
  if(!usable({book,quoteTime}))continue;
  const money=side=>decimal(raw.moneyline?.[side]?.close?.odds??raw[side+'TeamOdds']?.current?.moneyLine?.american??raw[side+'TeamOdds']?.moneyLine);
  const prices=[money('home'),...(event.sport==='soccer'?[money('draw')]:[]),money('away')];
  const total=dir=>raw.total?.[dir]?.close||{};
  const line=dir=>{const v=total(dir).line??raw.overUnder;return /^[ou]?\d+(\.\d+)?$/i.test(String(v))?Number(String(v).replace(/^[ou]/i,'')):NaN};
  const pair=['over','under'].map(dir=>decimal(total(dir).odds??raw[dir+'Odds']));
  const totalMarket=line('over')===line('under')&&pair.every(x=>x>1)?{line:line('over'),prices:pair}:null;
  if(prices.some(x=>x>1)||totalMarket)offers.push({book,prices,totalMarket,quoteTime});
 }
 const books=new Map();
 for(const o of offers){
  const k=o.book.toLowerCase();
  if(!books.has(k))books.set(k,{winner:null,totals:new Map()});
  const b=books.get(k);
  if(o.prices?.some(p=>p>1))b.winner=o;
  if(o.totalMarket)b.totals.set(o.totalMarket.line,o);
 }
 const merged=[];
 for(const {winner,totals} of books.values()){
  if(winner)merged.push({...winner,totalMarket:null});
  for(const o of totals.values())merged.push({...o,prices:event.sport==='soccer'?[null,null,null]:[null,null]});
 }
 return merged;
}
export function publishedRows(e){
 const rows=new Map(),labels=[e.teams[0].name,...(e.sport==='soccer'?['Empate']:[]),e.teams[1].name];
 for(const o of e.offers||[]){
  if(!o.book||o.archive||o.inPlay)continue;
  function add(label,price){if(Number.isFinite(price)&&price>1)rows.set(o.book+'|'+label,{label,book:o.book,price})}
  o.prices?.forEach((p,i)=>add('Resultado · '+labels[i],p));
  const m=o.totalMarket;if(m&&Number.isFinite(m.line))m.prices.forEach((p,i)=>add((i?'Menos':'Más')+' de '+m.line+(e.sport==='soccer'?' goles':' puntos'),p));
 }
 return [...rows.values()];
}
