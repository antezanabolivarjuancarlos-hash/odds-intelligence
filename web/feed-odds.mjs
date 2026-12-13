// ESPN exposes both nested quote objects and an older American-odds format.
const num=v=>typeof v==='number'?v:typeof v==='string'&&/^[+-]?\d+(?:\.\d+)?$/.test(v.trim())?Number(v):NaN;
const decimal=n=>Number.isFinite(n)&&n>1&&n<10000?n:null;
export function fromFeed(v){
 if(v&&typeof v==='object'){
  if(v.decimal!=null)return decimal(num(v.decimal));
  v=v.american??v.odds;
 }
 if(/^(even|evens|ev)$/i.test(v))return 2;
 const n=num(String(v).replace(/−/g,'-'));
 return n>=100?decimal(1+n/100):n<=-100?decimal(1-100/n):null;
}
const closed=o=>o?.suspended||o?.isSuspended||o?.isAvailable===false||/^(closed|suspended|off)$/i.test(o?.status?.name||o?.status);
const sides=['home','away'];
export function readOffer(o,sport,live=false){
 const book=o?.provider?.name?.trim?.();
 const inPlay=!!(o?.isLive||o?.inPlay||o?.type?.name==='live'||/\blive odds\b|in.play/i.test(book));
 if(!book||closed(o)||live!==inPlay||o.period?.number>0)return null;
 const at=v=>v?.current||(!live&&v?.close)||null;
 function price(v,fallback){
  if(closed(v)||closed(at(v)))return null;
  const primary=at(v);
  return fromFeed(primary?primary.odds??primary: fallback);
 }
 const team=k=>k==='draw'?o.drawOdds:o[k+'TeamOdds'];
 const money=k=>closed(team(k))||closed(o.moneyline)?null:price(o.moneyline?.[k],at(team(k))?.moneyLine??team(k)?.moneyLine??team(k)?.moneyline);
 const prices=[money('home'),...(sport==='soccer'?[money('draw')]:[]),money('away')];
 const dirs=['over','under'];
 const lines=dirs.map((k,i)=>num(String(at(o.total?.[k])?.line??o.overUnder).trim().replace(i?/^u\s*/i:/^o\s*/i,'')));
 const pair=dirs.map(k=>price(o.total?.[k],o[k+'Odds']));
 const totalMarket=!closed(o.total)&&sport!=='tennis'&&lines[0]===lines[1]&&lines[0]>=0&&Number.isInteger(lines[0]*2)&&pair.some(Boolean)?{line:lines[0],prices:pair}:null;
 const spread=sides.map((k,i)=>{
  const market=o.pointSpread?.[k],legacy=team(k);
  const line=num(at(market)?.line??at(legacy)?.pointSpread?.alternateDisplayValue??(num(o.spread)*(i?-1:1)));
  const odds=closed(legacy)?null:price(market,at(legacy)?.spreadOdds??legacy?.spreadOdds);
  return {line,odds};
 });
 const h=spread[0].line;
 const handicap=!closed(o.pointSpread)&&sport!=='tennis'&&h===-spread[1].line&&Number.isInteger(h*2)&&spread.some(x=>x.odds)?{line:h,prices:spread.map(x=>x.odds)}:null;
 const quoteTime=o.lastUpdated||o.lastModified||o.updateTimeStamp||null;
 return prices.some(Boolean)||totalMarket||handicap?{book,prices,totalMarket,handicap,inPlay,quoteTime,source:'ESPN'}:null;
}
