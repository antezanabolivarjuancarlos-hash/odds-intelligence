import {model} from './model.mjs';
import {totalProbability} from './markets.mjs';
import {evaluateTrend,sample} from './trend-data.mjs';
const sufficient=g=>g.n>=5;
const adjusted=g=>(g.hits+1)/(g.n+2);
const avg=a=>a.reduce((s,n)=>s+n,0)/a.length;
export function evidence(e,row,q){
 const stats=evaluateTrend(e,row,q);
 const {own,rival}=stats;
 const last=sample(row.logs,{...q,size:5});
 const sides=[own,...(row.compare.length||['Partido','Equipo'].includes(row.category)||row.category==='Tenista'&&row.key==='win'?[rival]:[])];
 const recents=[last,...(sides.length===2?[sample(row.compare,{...q,size:5,venue:({home:'away',away:'home',all:'all'})[q.venue]})]:[])];
 const samples=[...sides,...recents];
 const ready=sides.every(sufficient)&&recents.every(s=>s.n>=3);
 return {stats,last,sides,recents,ready,good:sides.every(s=>s.n>=8)&&recents.every(s=>s.n>=4),
  p:ready?avg(sides.map(adjusted)):null,stress:ready?Math.max(.01,Math.min(...samples.map(adjusted))-.05):null};
}

// The scoreboard uses a score model for these markets. Check its direction
// without treating a second calculation on the same matches as new evidence.
function scoreCheck(e,row,q){
 if(row.player||q.venue!=='all'||e.sport==='tennis'||e.analysisSeries?.length!==2)return null;
 const total=row.category==='Partido'&&row.key===(e.sport==='soccer'?'goals':'points');
 if(!total&&row.key!=='win'&&row.key!=='draw')return null;
 const series=e.analysisSeries.map(xs=>xs.slice(0,q.size).filter(g=>Number.isFinite(g.a)&&Number.isFinite(g.b)&&g.a>=0&&g.b>=0));
 if(series.some(xs=>xs.length<5))return null;
 const p=total?totalProbability(e.sport,series,q.line)?.[0]:
  model(e.sport,...series)?.[row.key==='draw'?1:row.side===1&&e.sport==='soccer'?2:row.side];
 return Number.isFinite(p)&&p>=0&&p<=1?q.over?p:1-p:null;
}
function checkVenue(e,row,q,sides){
 if(e.neutral||e.sport==='tennis'||row.player||q.venue!=='all')return [];
 return sides.flatMap((s,i)=>{
  const side=i?1-row.side:row.side;
  const matches=s.known.filter(g=>!g.neutral&&g.home===(side===0));
  if(matches.length<4)return [];
  const hits=matches.filter(g=>g.result==='hit').length;
  return [{side,hits,n:matches.length,conflict:hits/matches.length<=1/3}];
 });
}
export const rules={minPrice:1.4,maxPrice:3,minRate:.60,minReturn:.03};
export function valuation(e,row,q,ev=evidence(e,row,q)){
 const quote=ev.stats.quote;
 const pre=e.state==='pre'&&!e.timePending&&!e.cached&&Date.parse(e.date)>Date.now();
 const price=pre?q.price||(!quote?.archive?quote?.price:null):null;
 const comparable=pre&&ev.ready&&!row.player?.flag&&!Number.isInteger(q.line)&&Number.isInteger(q.line*2)&&!(e.sport==='football'&&row.key==='win');
 const p=comparable?ev.p:null;
 const venues=checkVenue(e,row,q,ev.sides);
 const projection=p?scoreCheck(e,row,q):null;
 // Remove one success from whichever series would change the mean most.
 const less=p?p-Math.max(...ev.sides.map(s=>s.hits?1/(s.n+2)/ev.sides.length:0)):null;
 const stress=p?Math.min(ev.stress,less,projection??1):null;
 const expected=p&&price?p*price-1:null;
 const downside=p&&price?stress*price-1:null;
 const gap=!!(p&&price&&Math.abs(p-1/price)>=.25);
 const minimum=stress>0?Math.max(rules.minPrice,Math.ceil((1+rules.minReturn)*100/stress-1e-9)/100):null;
 // Keep the same verdict on the card, in the chart's chat and on price changes.
 const minutes=row.player&&e.sport==='basketball'?ev.stats.own.known.map(g=>g.min).filter(Number.isFinite):[];
 const shortRole=minutes.length>=6&&avg(minutes.slice(0,3))<.8*avg(minutes);
 const reason=!pre?'closed':row.player&&(row.player.flag||row.player.vipAvailable!==true)?'player':
  shortRole?'minutes':!p?ev.ready?'settlement':'sample':!ev.good?'sample':
  ev.sides.some(s=>s.hits*2<=s.n)?'split':ev.recents.some(s=>s.hits*2<=s.n)?'recent':
  p<rules.minRate?'rate':venues.some(v=>v.conflict)?'venue':
  !price?'missing':price<rules.minPrice?'low':price>rules.maxPrice?'high':
  gap?'gap':expected<=0?'negative':projection!=null&&projection*price<=1?'projection':
  downside+1e-10<rules.minReturn?'fragile':null;
 return {quote,pre,price,p,stress,expected,downside,minimum,gap,reason,eligible:!reason,projection,less,venues};
}

export function caution(v){
 return ({
  closed:'El partido ya comenzó o falta verificar la previa.',
  player:'Falta confirmar la disponibilidad o el rol del jugador.',
  minutes:'En sus tres apariciones más recientes jugó menos del 80 % de sus minutos habituales.',
  settlement:'Falta confirmar las reglas de empate o devolución.',
  sample:'Muestra corta. Se necesitan ocho datos por serie y cuatro de los últimos cinco.',
  split:'Al menos una de las series cumple la línea en la mitad de los casos o menos.',
  recent:'En los últimos cinco, al menos una serie dejó de respaldar esta selección.',
  rate:'La estimación queda por debajo del 60 % que exige la selección VIP.',
  venue:'El rendimiento como local o visitante contradice la tendencia general.',
  missing:'Falta un precio reciente para esa línea exacta.',
  low:'La cuota queda por debajo de 1,40.',
  high:'La cuota supera 3,00 y queda fuera del rango VIP.',
  gap:'La estimación y la cuota difieren en 25 puntos o más. Verifica la línea y sus reglas.',
  negative:'El precio no cubre el riesgo estimado.',
  projection:'El modelo de marcadores no encuentra valor a este precio.',
  fragile:'El margen queda por debajo del 3 % en el escenario prudente.'
 })[v.reason]||'';
}
