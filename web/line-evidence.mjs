import {evaluateTrend,sample} from './trend-data.mjs';
const sufficient=g=>g.n>=5;
const adjusted=g=>(g.hits+1)/(g.n+2);
const avg=a=>a.reduce((s,n)=>s+n,0)/a.length;
export function evidence(e,row,q){
 const stats=evaluateTrend(e,row,q);
 const {own,rival}=stats;
 const last=sample(row.logs,{...q,size:5});
 const sides=[own,...(row.compare.length||['Partido','Equipo'].includes(row.category)?[rival]:[])];
 const recents=[last,...(sides.length===2?[sample(row.compare,{...q,size:5,venue:({home:'away',away:'home',all:'all'})[q.venue]})]:[])];
 const samples=[...sides,...recents];
 const ready=sides.every(sufficient)&&recents.every(s=>s.n>=3);
 return {stats,last,sides,recents,ready,good:sides.every(s=>s.n>=8)&&recents.every(s=>s.n>=4),
  p:ready?avg(sides.map(adjusted)):null,stress:ready?Math.max(.01,Math.min(...samples.map(adjusted))-.05):null};
}

export function valuation(e,row,q,ev=evidence(e,row,q)){
 const quote=ev.stats.quote;
 const pre=e.state==='pre'&&!e.timePending&&Date.parse(e.date)>Date.now();
 const price=pre?q.price||(!quote?.archive?quote?.price:null):null;
 const comparable=pre&&ev.ready&&!row.player?.flag&&!Number.isInteger(q.line)&&Number.isInteger(q.line*2)&&!(e.sport==='football'&&row.key==='win');
 const p=comparable?ev.p:null,stress=comparable?ev.stress:null;
 const expected=p&&price?p*price-1:null;
 const gap=p&&price&&Math.abs(p-1/price)>=.25;
 const eligible=!!(expected>0&&!gap&&ev.good&&price>=1.4&&price<=3&&stress*price>=1.03&&(!row.player||row.player.vipAvailable===true));
 return {quote,pre,price,p,stress,expected,gap,eligible};
}
