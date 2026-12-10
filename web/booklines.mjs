import {quotes,consensus} from './pricefiles.mjs';
import {compareMarkets} from './markets.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function board(row){
 const entries=new Map(quotes(row).map(x=>[x.book,x]));
 for(const [key,book] of [['B365','bet365'],['P','Pinnacle'],['BW','bwin'],['1XB','1xBet'],['BFD','Betfred'],['BV','BetVictor'],['WH','William Hill']]){
  const ah=String(row.AHh??'').trim(),h=Number(ah),pair=['AHH','AHA'].map(s=>Number(row[key+s]));
  if(ah&&Number.isFinite(h)&&pair.every(p=>p>1&&Number.isFinite(p))){const record=entries.get(book)||{book,prices:[]};record.handicap={line:h,prices:pair};entries.set(book,record)}
  const prices=['>','<'].map(s=>Number(row[key+s+'2.5']));
  if(prices.every(p=>p>1&&Number.isFinite(p))){const record=entries.get(book)||{book,prices:[]};record.totalMarket={line:2.5,prices};entries.set(book,record)}
 }
 return [...entries.values()];
}
export function lineAlerts(offers){
 const markets=new Map();
 function add(k,book,price){if(!(price>1&&Number.isFinite(price)))return;if(!markets.has(k))markets.set(k,new Map());markets.get(k).set(book,price)}
 for(const o of offers){o.prices.forEach((p,i)=>add('r'+i,o.book,p));o.totalMarket?.prices.forEach((p,i)=>add('t'+o.totalMarket.line+'/'+i,o.book,p))}
 const rows=[];
 for(const [key,books] of markets){
  const values=Array.from(books,([book,price])=>({book,prices:[price]})).sort((a,b)=>b.prices[0]-a.prices[0]);
  const high=values[0],median=consensus(values,0,high.book);
  rows.push({key,book:high.book,price:high.prices[0],median,count:books.size,alert:median!=null&&high.prices[0]/median>=1.05});
 }
 return rows;
}
export function priceReport(e,series,n,offers,time){
 const all=compareMarkets({...e,offers},series,n);
 const supported=all.filter(p=>p.backed&&Math.abs(p.p-p.market)<.15).sort((a,b)=>b.ev-a.ev);
 const picks=supported.filter((p,i)=>supported.findIndex(x=>x.i===p.i)===i).slice(0,4);
 const labels=e.sport==='soccer'?[e.teams[0].name,'Empate',e.teams[1].name]:e.teams.map(t=>t.name);
 const unit=e.sport==='soccer'?'goles':'puntos';
 const title=k=>k[0]==='r'?labels[Number(k.slice(1))]:(k.endsWith('/0')?'Más':'Menos')+' de '+k.slice(1,k.indexOf('/'))+' '+unit;
 const rows=lineAlerts(offers);if(!rows.length)return '';
 const alerts=rows.filter(r=>r.alert);
 const counts=pick=>series.map((g,side)=>{const sample=g.slice(0,n);const hits=sample.filter(x=>pick.i>=1000?(pick.i%2?x.a+x.b<pick.e.offers.find(o=>o.book===pick.book).totalMarket.line:x.a+x.b>pick.e.offers.find(o=>o.book===pick.book).totalMarket.line):pick.i===1?x.a===x.b:side===(pick.i===0?0:1)?x.a>x.b:x.a<x.b).length;return esc(e.teams[side].name)+' '+hits+'/'+sample.length}) .join(' · ');
 return '<section class="reading"><h3>Líneas publicadas por las casas</h3><p>Football-Data · Archivo '+esc(time)+'. Reconfirma la cuota antes del inicio.</p>'+
 (picks.length?picks.map(pick=>'<h4>Pick al precio del archivo · '+esc(pick.choice)+'</h4><p><b>'+esc(pick.book)+' '+pick.price.toFixed(2)+'</b> · Modelo '+(100*pick.p).toFixed(1)+' % · EV estimado '+(100*pick.ev).toFixed(1)+' %. Historial para esa selección: '+counts(pick)+'. La ventaja también se mantiene con la probabilidad de contraste de '+(pick.stress*100).toFixed(1)+' %. Cuota mínima de equilibrio en ese escenario '+(1/pick.stress).toFixed(2)+'.</p>').join(''):'<p>Ninguna línea del archivo cumple los filtros de valor y estabilidad con el historial disponible.</p>')+
 (alerts.length?alerts.map(r=>'<p><b>Posible error de cuota · '+esc(title(r.key))+'</b> · '+esc(r.book)+' '+r.price.toFixed(2)+' frente a mediana '+r.median.toFixed(2)+' de las otras '+(r.count-1)+' casas (+'+((r.price/r.median-1)*100).toFixed(1)+' %).</p>').join(''):'<p>'+ (rows.some(r=>r.median!=null)?'Sin desajuste del 5 % en las selecciones con tres o más casas.':'Faltan tres casas distintas para evaluar un posible desajuste.')+'</p>')+
 '<details><summary>Ver mejor precio de cada selección</summary>'+rows.map(r=>'<p>'+esc(title(r.key))+' · '+esc(r.book)+' '+r.price.toFixed(2)+' · '+r.count+' casa(s)</p>').join('')+'</details></section>';
}
