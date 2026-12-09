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
 return {...e,offers:currentOffers(e,[...extra,...items])};
}
