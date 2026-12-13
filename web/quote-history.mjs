import {bookKey} from './house.mjs';
import {escapeText as esc,decimal} from './trend-data.mjs';
// Keep two snapshots per game in memory. A line change is not a change in price.
const history=new Map();
const matchKey=e=>JSON.stringify([e.sport,e.slug,e.id,e.date,...e.teams.map(t=>t.id||t.name)]);
const id=p=>JSON.stringify([bookKey(p.book),p.source,p.target.key,p.target.side,p.target.player,p.target.over,p.target.line]);
const time=t=>new Date(t).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const price=p=>decimal(p.toFixed(2));
const label=d=>d.book+' · '+d.label;
export function recordPrices(e,groups,now=Date.now()){
 const key=matchKey(e),capture=Date.parse(e.captureTime);
 if(e.state!=='pre'||!(Date.parse(e.date)>now)||!(capture<=now&&now-capture<120000))return;
 const quotes=new Map();
 for(const g of groups)for(const p of [g,...(g.other||[])]){
  if(p.archive||p.suspended||!p.target||!Number.isFinite(p.price)||p.price<=1)continue;
  const seen=Date.parse(p.seenAt||e.captureTime);
  if(!(seen<=now&&now-seen<120000))continue;
  quotes.set(id(p),{book:p.book,label:p.label,price:p.price,time:p.time||seen,seen,until:p.validUntil});
 }
 if(!quotes.size)return;
 const old=history.get(key);
 if(old?.current.capture>=capture)return;
 history.delete(key);
 history.set(key,{current:{quotes,capture},previous:old?.current});
 if(history.size>24)history.delete(history.keys().next().value);
}
export function changes(e,now=Date.now()){
 const data=history.get(matchKey(e));
 const current=data?.current,previous=data?.previous,items=[];
 let comparable=0;
 if(e.state!=='pre'||!(Date.parse(e.date)>now))return {items,info:'El seguimiento previo se cierra al comenzar el partido.'};
 if(!current||current.capture!==Date.parse(e.captureTime)||now-current.capture>=120000)return {items,info:'Actualiza las cuotas para obtener una lectura reciente.'};
 if(!previous)return {items,info:'Primera lectura guardada en esta pestaña. Pulsa «Actualizar cuotas» más tarde para comparar.'};
 for(const [key,p] of current.quotes){
  const old=previous.quotes.get(key);
  if(!old||e.selectedBook&&bookKey(e.selectedBook)!==bookKey(p.book)||now>=p.until||p.time<old.time||p.seen<=old.seen||now-p.seen>=120000)continue;
  comparable++;
  if(p.price.toFixed(2)===old.price.toFixed(2))continue;
  items.push({...p,before:old.price,delta:(1/p.price-1/old.price)*100});
 }
 items.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
 const interval=time(previous.capture)+' a '+time(current.capture)+' · Bolivia';
 const info=comparable?interval+' · '+items.length+(items.length===1?' cambio en ':' cambios en ')+comparable+(comparable===1?' precio comparable.':' precios comparables.'):'Todavía no hay dos lecturas distintas de la misma casa, selección y línea.';
 return {items,info};
}
export function priceHistory(e,now=Date.now()){
 const {items,info}=changes(e,now);
 return '<p>'+esc(info)+'</p>'+items.slice(0,8).map(d=>'<div class="jc-move"><b>'+esc(label(d))+'</b><span>'+price(d.before)+' → '+price(d.price)+'</span><small>La probabilidad exigida '+(d.delta>0?'subió':'bajó')+' '+decimal(Math.abs(d.delta).toFixed(1))+' puntos porcentuales.</small></div>').join('')+
  (items.length?'<p>Se muestran hasta ocho movimientos. Un cambio de cuota puede deberse a nueva información o a un ajuste del mercado.</p>':'');
}
