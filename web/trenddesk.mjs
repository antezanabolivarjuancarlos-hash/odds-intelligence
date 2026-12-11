import {file} from './advance.mjs';
import {feedName,matchRow} from './pricefiles.mjs';
import {board} from './booklines.mjs';
import {vipEvidence,vipHistory} from './vipcheck.mjs';
import {strongLines} from './strong.mjs';
import {liveLines} from './live.mjs';
import {houseBoard,currentOffers} from './house.mjs';
import {snapshot,paceRead,paceArgument} from './pace.mjs';
import {readSignal} from './gameprob.mjs';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=s=>s.trim()?Number(s.trim().replace(',','.')):NaN;
const totalLabel=e=>e.sport==='soccer'?'Goles':'Puntos totales';
export function rankLines(e,groups,markets,offers,stamp,now=Date.now(),vip=false){
 const live=e.state==='in',picks=[];
 if(live?(now-stamp>90000||!Number.isFinite(stamp)):e.state!=='pre'||Date.parse(e.date)<=now)return [];
 for(const o of offers){
  const m=markets[o.market];if(!m||!o.book||!(o.price>1&&Number.isFinite(o.price))||!(o.line>=0&&o.line%1===.5))continue;
  let conservative,why;
  if(live){
   const side=m.side;
   const target=side==null?e:{...e,teams:e.teams.map((t,i)=>({...t,score:i===side?t.score:0})),offers:[]};
   const history=side==null?groups:groups.map((g,i)=>g.map(x=>({...x,a:i===side?x.a:x.b,b:0})));
   const p=liveLines(target,history,o.line).find(x=>x.idx===Number(!o.over));if(!p)continue;
   conservative=p.p-.05;
   why='Con '+p.total+' '+p.unit+(side==null?' en el marcador':' de '+m.subject)+' y con el reloj actual, el modelo proyecta '+p.center.toFixed(1)+' al final del tiempo reglamentario. Probabilidad estimada '+(100*p.p).toFixed(1)+' %.';
  }else{
   const peers=vip?vipHistory(e,groups,markets,m):m.category==='Partido'?markets.filter(x=>x.category===m.category&&x.label===m.label):[m];
   if(!peers.length||m.category==='Partido'&&peers.length!==2)continue;
   const evidence=peers.map(v=>({subject:v.subject,h:v.logs.filter(g=>o.over?g.value>o.line:g.value<o.line).length}));
   const h=Math.min(...evidence.map(x=>x.h));if(vip?h<8:h<6)continue;
   const p=h/10,z=1.645;conservative=(p+z*z/20-z*Math.sqrt(p*(1-p)/10+z*z/400))/(1+z*z/10);
   if(vip){
    const check=vipEvidence(peers.map(v=>v.logs.map(g=>o.over?g.value>o.line:g.value<o.line)));
    if(m.label==='Victoria'&&e.sport==='football')continue;
    if(!check||o.price<1.45||o.price>2.4)continue;
    conservative=check.bound;
    why=check.counts.map((x,i)=>peers[i].subject+' cumplió '+x.hits+'/10 y '+x.last+'/5 recientes').join(' · ')+'. El margen usa el límite inferior de Wilson al 95 % para la muestra menos favorable.';
   }else why=evidence.map(x=>x.subject+' cumplió '+x.h+'/10').join(' · ')+'. Se usa el límite inferior de Wilson de la muestra menos favorable.';
  }
  const edge=conservative*o.price-1;if(vip&&edge<.08)continue;
  const subject=m.category==='Partido'?'Partido':m.subject;
  const title=subject+' · '+m.label+' · '+(m.binary?(o.over?'sí':'no'):(o.over?'más de ':'menos de ')+o.line);
  picks.push({...o,title,marketKey:subject+'|'+m.label,edge,why,min:(vip?1.08:1)/conservative});
 }
 picks.sort((a,b)=>b.edge-a.edge);
 return picks.filter((x,i)=>picks.findIndex(y=>y.marketKey===x.marketKey)===i).slice(0,3);
}
function notes(e){
 const b=e.analysisBrief||e.vipBrief;
 if(!b)return '';
 return [b.injuries?.slice(0,2).map(i=>i.name+' ('+i.team+', '+i.status+')').join(', '),b.sky&&'Viento '+b.sky.wind+' km/h · lluvia '+b.sky.rain+' %'].filter(Boolean).join(' · ');
}
export function liveChoices(e,g,s,signal,now=Date.now()){
 const rows=[],offers=currentOffers(e,[],now),at=s?.now||now;
 if(e.state!=='in'||now-at>=90000)return [];
 function add(title,key,why,prob,offer,price,expires){
  if(!Number.isFinite(prob)||prob<0||prob>1)return;
  const value=Number.isFinite(prob)&&Number.isFinite(price)&&price>1&&price*prob>=1.05;
  rows.push({title,marketKey:key,why,prob,value,edge:value?price*prob-1:0,book:offer?.book,price,min:prob>0?1.05/prob:null,expires});
 }
 if(signal?.side>=0&&now-signal.at<90000){
  const i=signal.side===1&&e.sport==='soccer'?2:signal.side;
  const best=offers.filter(o=>o.prices?.[i]>1&&Date.parse(o.quoteTime)>=signal.at&&!signal.refs?.includes(o.book.toLowerCase())).sort((a,b)=>b.prices[i]-a.prices[i])[0];
  add(e.teams[signal.side].name+' gana','winner',signal.scores.join('–')+' · '+signal.clock+'. Última jugada: '+signal.play+'. Estimación '+(signal.p*100).toFixed(1)+' %.',signal.p,best,best?.prices[i],Math.min(signal.at+90000,best?Date.parse(best.quoteTime)+90000:Infinity));
 }
 if(s)for(const r of s.rows){
  const totals=r.key==='score'?offers.filter(o=>o.totalMarket):[];
  const lines=totals.length?totals.map(o=>({line:o.totalMarket.line,o})):[{line:r.total+Math.max(.5,Math.floor(.65*r.total/s.elapsed*(s.length-s.elapsed))-.5)}];
  for(const {line,o} of lines)for(const under of o?[false,true]:[false]){
   const read=paceRead(s,r,line,under);if(!read||!o&&(r.total<2||read.expected<read.need))continue;
   const price=o?.totalMarket.prices[+under];
   const why=paceArgument(e,s,r,read,under,price).join(' ');
   add(r.label+' · '+(under?'menos':'más')+' de '+line,r.key,why,read.p??read.scenario,o,price,Math.min(at+90000,o?Date.parse(o.quoteTime)+90000:Infinity));
  }
 }
 if(!rows.some(r=>r.marketKey==='score'&&r.value)&&offers.length&&Number.isFinite(e.liveStamp)&&now-e.liveStamp<90000){
  for(const v of liveLines({...e,offers},g).filter(x=>x.price))add((v.idx?'Menos':'Más')+' de '+v.line+' '+v.unit,'score','Marcador total '+v.total+' · Proyección reglamentaria '+v.center.toFixed(1)+' según tiempo restante e historial.',v.stress??v.p-.05,{book:v.book},v.price,Math.min(e.liveStamp,Date.parse(v.quoteTime))+90000);
 }
 rows.sort((a,b)=>Number(b.value)-Number(a.value)||b.edge-a.edge||Number(!!b.price)-Number(!!a.price));
 return rows.filter((x,i)=>rows.findIndex(y=>y.marketKey===x.marketKey)===i).slice(0,3);
}
async function refreshLive(e,groups,api){
 const [priced,d]=await Promise.all([houseBoard(e),api&&!e.external?api('sports/'+e.sport+'/'+e.slug+'/summary?event='+encodeURIComponent(e.event)).catch(()=>null):null]);
 const c=d?.header?.competitions?.find(x=>String(x.id)===String(e.id));
 if(c&&c.status?.type?.state!=='in')return [];
 const event={...priced,liveStamp:c?Date.now():Date.parse(e.captureTime),displayClock:c?.status?.displayClock??e.displayClock,period:c?.status?.period??e.period,teams:e.teams.map(t=>{const score=c?.competitors?.find(x=>String(x.id??x.team?.id)===String(t.id))?.score;return {...t,score:score?.displayValue??score??t.score}}),offers:currentOffers(priced,[...(d?.pickcenter||[]),...(c?.odds||[])])};
 return liveChoices(event,groups,d?snapshot(event,d):null,d?readSignal(event,d):null);
}
export function renderChoices(node,rows,e,empty){
 node.replaceChildren();
 if(!rows.length){node.textContent=empty;return}
 for(const r of rows){
  const card=document.createElement('article');card.className='offercard';
  card.innerHTML='<small>'+ (r.archive?'Referencia publicada · reconfirmar':r.value?'Valor estimado':r.price?'Cuota publicada · en observación':'En seguimiento · línea orientativa')+'</small><h4>'+esc(r.title)+'</h4>'+(r.price?'<b>'+esc(r.book)+' · '+r.price.toFixed(2)+'</b>':'')+'<p>'+esc(r.why)+'</p>'+(Number.isFinite(r.prob)?'<p>Probabilidad estimada '+(100*r.prob).toFixed(1)+' %.'+(r.price?' El equilibrio a esta cuota exige '+(100/r.price).toFixed(1)+' %.':'')+'</p>':'')+(r.min?'<p>Cuota mínima estimada '+(Math.ceil(r.min*100)/100).toFixed(2)+'.</p>':'')+(notes(e)?'<p>'+esc(notes(e))+'</p>':'');
  node.append(card);
  if(Number.isFinite(r.expires))setTimeout(()=>{card.textContent='Lectura vencida · '+r.title+'. Actualiza el análisis.'},Math.max(0,r.expires-Date.now()));
 }
}
export async function matchLive(node,e,g,api){
 node.textContent='Consultando el marcador y las líneas en vivo…';
 try{renderChoices(node,await refreshLive(e,g,api),e,'Aún faltan datos en vivo suficientes para recomendar una línea de este partido.')}catch{node.textContent='La fuente en vivo no respondió. Vuelve a actualizar el partido.'}
}
export function trendDesk(node,e,g,stamp,players=[],api){
 if(!['pre','in'].includes(e.state))return;
 node.innerHTML='<section class="reading auto-trends"><button type="button">Analizar tendencia</button><div data-result aria-live="polite"></div></section>';
 const button=node.querySelector('button'),result=node.querySelector('[data-result]');
 button.onclick=async()=>{
  button.disabled=true;result.textContent='Comparando estadísticas y cuotas publicadas…';
  try{
   if(e.state==='in'){const rows=await refreshLive(e,g,api);renderChoices(result,rows.slice(0,3),e,'Sin líneas en vivo vigentes que superen el margen de valor.');return}
   const markets=strongLines(e,g,players,true),quotes=[];
   function read(offers,source,expires){for(const o of offers){
    if(o.inPlay||!o.book||e.selectedBook&&o.book!==e.selectedBook)continue;
    const push=(market,line,over,price)=>{if(market>=0&&price>1)quotes.push({market,line,over,price,book:o.book,source,expires})};
    const total=markets.findIndex(m=>m.category==='Partido'&&m.label===totalLabel(e));
    if(o.totalMarket)o.totalMarket.prices.forEach((p,i)=>push(total,o.totalMarket.line,i===0,p));
    e.teams.forEach((t,i)=>push(markets.findIndex(m=>m.label==='Victoria'&&m.subject===t.name),.5,true,o.prices?.[i&&e.sport==='soccer'?2:i]));
   }}
   if(Date.now()-stamp<120000)read(e.offers,'Ficha del partido',stamp+120000);

   else {const fresh=await houseBoard({...e,offers:[]});read(fresh.offers,'Consulta automática',Date.now()+120000)}
   for(const q of e.specials||[]){
    if(e.selectedBook&&q.book!==e.selectedBook)continue;
    const labels=q.side<0?{corners:'Córners',points:'Puntos totales',goals:'Goles'}:{corners:'Córners del equipo',points:'Puntos del equipo',goals:'Goles del equipo'};
    const market=markets.findIndex(m=>m.label===labels[q.key]&&(q.side<0?m.category==='Partido':m.subject===e.teams[q.side].name));
    if(market>=0)q.prices.forEach((price,i)=>quotes.push({market,line:q.line,over:i===0,price,book:q.book,expires:Date.parse(q.quoteTime)+3600000,source:'Mercado publicado'}));
   }
   for(const prop of e.props||[]){
    const market=markets.findIndex(m=>m.category==='Jugador'&&m.subject.split(' · ')[0].toLowerCase()===prop.player.toLowerCase()&&m.label===({pts:'Puntos',reb:'Rebotes',ast:'Asistencias',three:'Triples',pra:'Puntos + rebotes + asistencias'}[prop.stat]));
    if(market>=0)prop.prices.forEach((price,i)=>quotes.push({market,line:prop.line,over:i===0,price,book:prop.book,expires:Date.parse(prop.quoteTime)+3600000,source:'Mercado de jugador'}));
   }
   const f=e.sport==='soccer'&&feedName(e);
   if(f){try{const d=await file(f),match=matchRow(d.rows,e);if(match&&Date.parse(d.modified)<=Date.now()&&Date.now()-Date.parse(d.modified)<7*86400000)read(board(match),'Archivo Football-Data · '+d.modified,Date.parse(d.modified)+7*86400000)}catch{}}
   const now=Date.now(),usable=quotes.filter(q=>q.expires>now&&!quotes.some(x=>x.source==='Ficha del partido'&&x.expires>now&&q.source!==x.source&&x.market===q.market&&x.line===q.line&&x.over===q.over&&x.book===q.book));
   const rows=rankLines(e,g,markets,usable.filter(q=>q.price>=1.4),Date.now()).slice(0,3).map(r=>({...r,value:r.edge>0,archive:r.source.startsWith('Archivo'),why:r.why+' '+r.source+'. Margen estimado '+(r.edge*100).toFixed(1)+' %.',expires:Math.min(Date.parse(e.date),r.expires)}));
   renderChoices(result,rows,e,'Ninguna tendencia tiene una línea comparable de casa con cuota desde 1,40 y muestra suficiente. Puedes revisar los mercados analizados del encuentro.');
  }catch{result.textContent='No se pudo completar la consulta. Pulsa Analizar tendencia para reintentar.'}finally{button.disabled=false}
 };
}
