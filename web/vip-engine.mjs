import {cleanName,historyMarkets,selectionText,decimal} from './trend-data.mjs';
import {priceGroups,rowForTarget} from './odds-desk.mjs';
import {evidence,valuation} from './line-evidence.mjs';
import {name as club} from './pricefiles.mjs';

export const sports={soccer:'Fútbol',basketball:'NBA',tennis:'Tenis',football:'NFL'};
export const leagues={soccer:'all',basketball:'nba',tennis:'all',football:'nfl'};
export const groups={result:'Resultado',total:'Totales',team:'Por equipo',player:'Jugadores',set:'Juegos y sets'};
export const labels={value:'Valor VIP',watch:'Sin cuota',review:'Fuera de VIP'};
export const formatPrice=p=>decimal(p.toFixed(2));
export const percent=p=>decimal((p*100).toFixed(1))+' %';
export const signed=p=>(p>0?'+':'')+percent(p);
export const kickoff=e=>Date.parse(e.date);
export const playable=(e,now=Date.now())=>e?.state==='pre'&&!e.timePending&&!e.cached&&kickoff(e)>now&&e.teams?.length===2&&e.teams.every(t=>t?.name&&!/^(tbd|por definir)$/i.test(t.name));
export const fixtureKey=e=>JSON.stringify([e.sport,...e.teams.map(t=>e.sport==='soccer'?club(t.name)||cleanName(t.name):cleanName(t.name)),kickoff(e)]);
export const family=r=>r.player?'player':['win','draw','unbeaten','margin'].includes(r.key)?'result':
 ['sets','setsWon','setsLost','games','gamesWon','gamesLost','tieBreak','firstSet','aces','breaks','doubleFaults'].includes(r.key)?'set':
 r.category==='Partido'?'total':'team';
const describe=(r,q)=>{
 const prefix=r.category==='Partido'?'':(r.player?.name||r.subject)+' · ';
 if(r.binary)return prefix+(r.key==='win'?'Gana':r.label)+(q.over?'':' · No');
 if(r.key==='margin')return prefix+selectionText(r,q);
 return prefix+(q.over?'Más':'Menos')+' de '+decimal(q.line)+' '+r.label.replace(/ del equipo$/,'').toLowerCase();
};
const level={value:3,watch:2,review:1};
export const order=(x,y)=>level[y.tier]-level[x.tier]||y.rank-x.rank||kickoff(x.e)-kickoff(y.e);
const defaultLines={
 soccer:{goals:2.5,corners:9.5,shots:23.5,target:8.5,yellow:4.5,fouls:23.5,offsides:3.5,half:.5,second:1.5},
 basketball:{points:219.5,reb:85.5,ast:49.5,three:24.5},
 football:{points:43.5,totalYards:649.5,netPassingYards:419.5,rushingYards:219.5},
 tennis:{games:22.5,sets:2.5,aces:4.5,breaks:2.5,doubleFaults:2.5}
};
const playerLines={pts:14.5,reb:4.5,ast:3.5,three:1.5,pra:24.5,shots:1.5,target:.5,passYds:224.5,rushYds:49.5,recYds:39.5,rec:3.5,passTD:1.5};
function reference(e,r){
 if(r.binary)return .5;
 if(r.player)return playerLines[r.key];
 if(r.category==='Partido'||e.sport==='tennis')return defaultLines[e.sport]?.[r.key];
 const own={goals:1.5,corners:4.5,shots:11.5,target:3.5,yellow:1.5,fouls:11.5,offsides:1.5,half:.5};
 if(e.sport==='soccer')return own[r.key];
 if(e.sport==='basketball')return {points:109.5,reb:42.5,ast:24.5,three:11.5,half:54.5}[r.key];
 return {points:21.5,totalYards:324.5,netPassingYards:209.5,rushingYards:109.5,half:10.5}[r.key];
}
// Only markets that the existing ledger can settle from the final score.
export function ledgerIndex(r,q,sport){
 if(sport==='tennis'||r.player||!q.over&&r.binary)return null;
 if(r.key==='win'&&q.over)return r.side===1&&sport==='soccer'?2:r.side;
 if(r.key==='draw'&&sport==='soccer'&&q.over)return 1;
 if(r.category==='Partido'&&r.key===(sport==='soccer'?'goals':'points')&&q.line%1===.5)return 1000+Math.round(q.line*2)*2+Number(!q.over);
 return null;
}
// A listing can be supplied by several feeds. A game occupies a single slot.
// Unknown dates stay in source order, e.g. a tennis series grouped by week.
export function recentHistory(games,now=Date.now(),player=false){
 const ids=new Set(),events=new Set();
 const ordered=games.filter(g=>g&&(!g.date||Number.isFinite(Date.parse(g.date))&&Date.parse(g.date)<now));
 if(ordered.every(g=>g.date))ordered.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
 return ordered.filter(g=>{
  const id=g.gameId??g.eventId??g.sofaId??(player?null:g.id);
  const key=g.date&&g.rival?String(g.date).slice(0,10)+'/'+cleanName(g.rival):null;
  if(id!=null&&ids.has(String(id))||key&&events.has(key))return false;
  if(id!=null)ids.add(String(id));
  if(key)events.add(key);
  return true;
 });
}

export function qualified(x,now=Date.now()){
 if(!x.book||x.book.archive||!x.v.eligible||x.tier!=='value'||x.until<=now||!playable(x.e,now))return false;
 const t=x.book.target;
 return x.book.price===x.v.price&&x.v.quote?.book===x.book.book&&x.v.quote?.expiry>now&&
  t?.line===x.q.line&&t.over===x.q.over&&x.q.id===x.row.id&&
  rowForTarget(x.e.trendRows,t)?.id===x.row.id;
}

export function screen(event,series=[[],[]],players=[]){
 const now=Date.now();
 const empty={candidates:[],markets:0,quoted:0,priced:0,deadlines:[]};
 if(!playable(event,now))return empty;
 // Preserve gaps in the last-ten window and ignore records that haven't happened.
 series=[0,1].map(i=>recentHistory(series[i]||[],now));
 players=players.filter(p=>Array.isArray(p.logs)).map(p=>({...p,logs:recentHistory(p.logs,now,true)}));
 const e={...event,selectedBook:'',analysisSeries:series,analysisPlayers:players};
 if(e.sport==='tennis')e.tennisHistory=series;
 const rows=e.trendRows=historyMarkets(e,series,players);
 const books=priceGroups(e,now),seen=new Set(),pool=[];
 let markets=0,quoted=0;
 function score(row,line,over,book){
  if(!row||row.player?.flag||!Number.isFinite(line)||!Number.isInteger(line*2)||Number.isInteger(line))return;
  const q={id:row.id,line,over,size:10,venue:'all'};
  const key=[row.id,line,over].join('|');
  if(seen.has(key))return;
  seen.add(key);markets++;
  const ev=evidence(e,row,q),v=valuation(e,row,q,ev);
  const {own,rival,quote}=ev.stats;
  const published=!!book&&!book.archive;
  if(published&&(!v.price||!quote||quote.archive||quote.book!==book.book||v.price!==book.price))return;
  if(!published&&v.price)return;
  if(published)quoted++;
  if(published&&v.price<1.40)return;
  const tier=!published?'watch':v.eligible?'value':'review';
  if(tier==='watch'&&(!v.p||v.p<.52||ev.sides.some(s=>s.hits/s.n<.4))){
   const early=!v.p&&ev.sides.every(s=>s.n>=3&&s.hits/s.n>=.6)&&!row.player&&!(row.key==='win'&&e.sport==='football');
   if(!early)return;
  }
  if(!own.n)return;
  const archive=quote?.archive?quote:null;
  const minimum=v.minimum;
  const support=ev.sides.every(s=>s.n>=8)&&ev.recents.every(s=>s.n>=4);
  const spread=rival.n?Math.abs(own.hits/own.n-rival.hits/rival.n):0;
  const strength=(v.stress||0)*.45+(v.p||0)*.18+(support ? .12 : 0)-spread*.25;
  const rank=v.eligible
   ? .50*v.stress+.25*v.p+.25*Math.min(.25,v.downside)-spread*.15
   : strength+(v.expected!=null&&!v.gap?Math.max(-.10,Math.min(.10,v.expected))*.45:0)
      +(archive ? .03 : 0)-(row.player&&!row.player.vipAvailable ? .07 : 0)-(v.gap ? .20 : 0);
  pool.push({e,row,q,ev,v,rank,tier,minimum,book:published?book:null,archive,
   choice:describe(row,q),category:family(row),key:fixtureKey(e),
   until:published?quote.expiry:kickoff(e),index:ledgerIndex(row,q,e.sport)});
 }
 const covered=new Set();
 for(const g of books){
  const row=rowForTarget(rows,g.target);
  if(!row)continue;
  if(!g.archive)covered.add(row.id);
  score(row,g.target.line,g.target.over,g);
 }
 for(const r of rows){
  if(covered.has(r.id)||r.category==='Partido'&&r.side!==0||r.player&&r.logs.length<5)continue;
  const line=reference(e,r);
  if(!Number.isFinite(line))continue;
  score(r,line,true);
  if(!r.binary||r.key==='both')score(r,line,false);
 }
 pool.sort(order);
 // Retain the strongest option per event, market family and state for filtering.
 const kept=new Set();
 const chosenCategories=new Set(pool.filter(x=>x.tier==='value').map(x=>x.category));
 const candidates=pool.filter(x=>{
  if(x.tier!=='value'&&chosenCategories.has(x.category))return false;
  const key=x.tier+'|'+x.category;
  if(kept.has(key))return false;
  kept.add(key);return true;
 });
 const deadlines=books.filter(g=>!g.archive).map(g=>Math.min(kickoff(e),g.validUntil,Date.parse(e.captureTime)+120000,Date.parse(g.seenAt||e.captureTime)+120000));
 return {candidates,markets,quoted,priced:deadlines.length,deadlines};
}

export function selectPicks(rows,{sport='',category='',league='',tier='value',limit=6,now=Date.now()}={}){
 const available=rows.filter(x=>x.until>now&&playable(x.e,now)&&(x.tier!=='value'||qualified(x,now))&&(!sport||sport===x.e.sport)&&(!category||x.category===category)&&(!league||x.e.league===league)&&(!tier||tier===x.tier));
 const chosen=[],used=new Set(),counts=new Map(),kinds=new Map();
 while(chosen.length<limit){
  let best,high=-Infinity;
  for(const x of available){
   if(used.has(x.key))continue;
   const value=level[x.tier]*10+x.rank-.005*(counts.get(x.e.sport)||0)-.004*(kinds.get(x.row.key)||0);
   if(value>high){best=x;high=value}
  }
  if(!best)break;
  used.add(best.key);chosen.push(best);
  counts.set(best.e.sport,(counts.get(best.e.sport)||0)+1);
  kinds.set(best.row.key,(kinds.get(best.row.key)||0)+1);
 }
 return chosen;
}
