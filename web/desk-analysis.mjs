import {historyMarkets} from './trend-data.mjs';
import {evidence,valuation,caution} from './line-evidence.mjs';
import {priceGroups,rowForTarget} from './odds-desk.mjs';

const pct=v=>(100*v).toFixed(1).replace('.',',')+' %';
function family(row){
 if(row.player)return 'jugador:'+row.player.name;
 if(row.key==='win'||row.key==='draw')return 'ganador';
 if(row.key==='margin')return 'handicap';
 if(row.category==='Partido'&&['points','goals'].includes(row.key))return 'total';
 return row.key+'|'+(row.category==='Partido'?-1:row.side);
}

// Keep the exact line, side, player and book used by the chart and the VIP screen.
export function matchMarkets(e,groups,players=[],now=Date.now()){
 if(e.state!=='pre'||e.cached||e.timePending||!(Date.parse(e.date)>now))return [];
 const entries=priceGroups(e,now);
 if(!entries.length)return [];
 const rows=[],trends=historyMarkets(e,groups,players);
 const event={...e,analysisSeries:groups,trendRows:trends};
 for(const g of entries){
  const {target:t,book,price,archive,label}=g;
  if(!Number.isInteger(t.line*2)||Number.isInteger(t.line))continue;
  const row=rowForTarget(trends,t);
  if(!row||row.player?.flag)continue;
  const q={id:row.id,line:t.line,over:t.over,size:10,venue:'all'};
  const ev=evidence(event,row,q),v=valuation(event,row,q,ev);
  if(ev.sides.some(s=>s.n<4)||v.quote?.book!==book||v.quote.price!==price||v.quote.archive!==archive)continue;
  const trend={category:row.category,key:row.key,side:row.side,name:row.player?.name,line:q.line,over:q.over};
  const notes=ev.sides.map((s,i)=>{
   const last=ev.recents[i];
   const team=e.teams[i?1-row.side:row.side]?.name;
   const subject=row.category==='Partido'?'Partidos de '+team:row.player?.name||(i?'Antecedentes del rival '+team:team);
   return subject+' · '+s.hits+'/'+s.n+' a favor de esta selección y '+last.hits+'/'+last.n+' en la ventana reciente.';
  });
  const eligible=!archive&&v.eligible&&price===v.price;
  if(archive)notes.push('Es un precio de archivo. Falta una oferta vigente para esta línea.');
  else{
   if(v.p)notes.push('La cuota exige '+pct(1/price)+'. La estimación ajustada es '+pct(v.p)+' y el retorno prudente es '+pct(v.downside)+'.');
   notes.push(eligible?'La línea supera también el filtro prudente.':caution(v));
  }
  rows.push({family:family(row),label,book,price,archive,time:g.quoteTime||g.seenAt||e.captureTime,eligible,
   why:notes.join(' '),edge:v.expected,stress:v.stress??0,trend,
   decision:archive?'Referencia de archivo':price<1.4?'Precio bajo':eligible?'Valor estimado':'En observación'});
 }
 rows.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||Number(a.archive)-Number(b.archive)||Number(b.price>=1.4)-Number(a.price>=1.4)||b.stress*b.price-a.stress*a.price);
 return rows.filter((x,i)=>rows.findIndex(y=>y.family===x.family)===i).slice(0,3);
}
