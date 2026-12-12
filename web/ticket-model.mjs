import {historyMarkets,evaluateTrend,sample,decimal} from './trend-data.mjs';
import {decodeMarket,eventKey,matchName,priceValue} from './ticket-parse.mjs';
import {matchMarkets} from './desk-analysis.mjs';

export const fmt=(v,d=2)=>Number.isFinite(v)?decimal(v.toFixed(d)):'—';
export const pc=n=>Number.isFinite(n)?(n>0&&n<.0005?'<0,1':fmt(n*100,1))+' %':'—';
export const signed=n=>Number.isFinite(n)?(n>0?'+':'')+pc(n):'—';
const adjusted=g=>(g.hits+1)/(g.n+2);
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const product=a=>a.reduce((x,y)=>x*y,1);
const sufficient=g=>g.n>=5;
function summary(g){return g.hits+' de '+g.n+(g.pushes?' con '+g.pushes+' iguales a la línea':'')}
export function describe(row,q){
 const subject=row.category==='Partido'?'':(row.player?.name||row.subject)+' · ';
 if(row.binary)return subject+row.label+(q.over?'':' · No');
 if(row.key==='margin'&&q.over)return subject+'Hándicap '+(q.line<0?'+':'')+decimal(-q.line);
 return subject+(q.over?'Más':'Menos')+' de '+decimal(q.line)+' '+row.label.replace(/ del equipo$/,'').toLowerCase();
}
function evidence(e,row,q){
 const stats=evaluateTrend(e,row,q);
 const {own,rival}=stats;
 const last=sample(row.logs,{...q,size:5});
 const sides=[own,...(row.compare.length||row.category==='Partido'?[rival]:[])];
 const recents=[last,...(sides.length===2?[sample(row.compare,{...q,size:5})]:[])];
 const samples=[...sides,...recents];
 const ready=sides.every(sufficient)&&recents.every(s=>s.n>=3);
 return {stats,last,sides,recents,ready,good:sides.every(s=>s.n>=8)&&recents.every(s=>s.n>=4),
  p:ready?avg(sides.map(adjusted)):null,stress:ready?Math.max(.01,Math.min(...samples.map(adjusted))-.05):null};
}
function explain(e,row,q,ev){
 const {stats:{own,rival,direct},last}=ev;
 const name=row.player?.name||row.subject;
 const before=row.category==='Partido'?'En partidos de '+name+', el total cumplió en ':name+' cumplió en ';
 const lines=[before+summary(own)+'. En la ventana de cinco más recientes se cumplió en '+summary(last)+'.'+(!row.binary&&own.n?' El promedio fue de '+fmt(own.mean,1)+' frente a la línea de '+decimal(q.line)+'.':'')];
 if(own.missing)lines.push('Falta el dato de '+own.missing+' encuentros en la ventana. Los excluí del cálculo.');
 if(rival.n){
  const who=e.teams[1-row.side].name;
  const msg=row.category==='Partido'?'La misma condición en encuentros de '+who:row.key==='win'?'El resultado que necesitarías del rival, '+who+',':row.key==='margin'?'El margen visto desde el rival, '+who+',':'La estadística equivalente frente a '+who;
  lines.push(msg+' se dio en '+summary(rival)+'. '+(Math.abs(adjusted(own)-adjusted(rival))>.2?'Los dos historiales discrepan en más de 20 puntos. La muestra más débil puede cambiar la conclusión.':'El cálculo da el mismo peso a los dos historiales.'));
 }else if(row.player){
  const minutes=own.known.map(g=>g.min).filter(Number.isFinite);
  lines.push('Solo cuentan apariciones con dato publicado.'+(minutes.length?' Promedió '+fmt(avg(minutes),1)+' minutos en '+minutes.length+' apariciones.':'')+' Confirma que jugará y revisa su rol y los minutos previstos.');
 }else if(ev.sides.length===1)lines.push('Solo hay una serie comparable. Falta el contraste con el rival.');
 if(direct)lines.push('En el cruce reciente contra '+direct.rival+(row.binary?'':', con un registro de '+decimal(direct.value))+', '+(direct.result==='hit'?'sí se cumplió':direct.result==='push'?'el registro igualó la línea':'no se cumplió')+'. Ese cruce ya está incluido en la muestra.');
 return lines;
}
function alternative(e,row,q,ev,groups,players){
 const alt=matchMarkets(e,groups,players).find(a=>a.eligible&&
  !(a.trend.key===row.key&&a.trend.category===row.category&&(row.category==='Partido'||(row.player?a.trend.name===row.player.name:a.trend.side===row.side))));
 if(alt)return 'Como sustitución, revisaría «'+alt.label+'» a '+fmt(alt.price)+' en '+alt.book+'. '+alt.why+' Verifica que la cuota siga disponible.';
 if(row.binary||!ev.ready||!Number.isInteger(q.line*2)||Number.isInteger(q.line))return '';
 const safer={...q,line:q.line+(q.over?-1:1)};
 if(safer.line<0&&row.key!=='margin')return '';
 const next=evidence(e,row,safer);
 if(!next.ready||next.p<=ev.p)return '';
 const quote=next.stats.offers.find(o=>!o.archive&&o.over===safer.over&&o.line===safer.line);
 return 'Cambiaría la comparación a «'+describe(row,safer)+'». Se cumplió en '+summary(next.stats.own)+' y la estimación pasa a '+pc(next.p)+'. Necesitaría una cuota superior a '+fmt(1/next.p)+' para cubrir el punto de equilibrio.'+
  (quote?' '+quote.book+' publicó '+fmt(quote.price)+'.':' Es una simulación. No hay una cuota reciente confirmada para esa línea.');
}
export function assessLeg(leg,e,now=Date.now()){
 const price=priceValue(leg.price),identity={leg,price,event:e?matchName(e):leg.event,key:e?eventKey(e):null};
 const pause=reason=>({...identity,title:leg.market,decision:'Revisar',reason,lines:[],grade:'wait'});
 if(!e)return pause(leg.error||'No se encontró un partido único. Revisa la fecha y escribe los dos rivales tal como aparecen en la cartelera.');
 if(e.state!=='pre'||e.timePending||!(Date.parse(e.date)>now))return pause('El partido ya empezó, finalizó o tiene horario sin confirmar. No calculo valor previo con el marcador en curso.');
 const groups=e.analysisSeries||e.tennisHistory||[[],[]],players=e.analysisPlayers||[];
 const rows=historyMarkets(e,groups,players);
 if(!rows.length)return pause('No hay historial verificable en las fuentes consultadas para este partido.');
 let pick;try{pick=decodeMarket(e,rows,leg.market,leg.link,leg.event)}catch(err){return pause(err.message)}
 const {row,q}=pick;
 const ev=evidence(e,row,q),lines=explain(e,row,q,ev);
 const {stats:{own,offers},p,stress,ready,good}=ev;
 const title=describe(row,q),source=[...new Set(own.known.map(g=>g.statsSource||g.source||e.source||'ESPN'))].join(' · ');
 const base={...identity,title,lines,source,own,grade:'wait',decision:'Revisar',signature:row.id+'|'+q.line+'|'+q.over};
 const blocked=reason=>({...base,reason});
 if(row.category==='Equipo'&&!row.player&&!row.compare.length)return blocked('Solo hay datos de un equipo. Falta una serie comparable del rival para valorar esta línea.');
 if(row.player?.flag)return blocked('Hay una alerta de disponibilidad para el jugador. Confirma su participación antes de valorar la selección.');
 if(!row.binary&&Number.isInteger(q.line))return blocked('La línea es entera. Igualarla puede significar devolución o fallo según el mercado. Confirma las reglas. Si el boleto exige «al menos 8», escribe «8+».');
 if(!ready)return blocked('Historial insuficiente. Se necesitan cinco datos por serie y tres de los últimos cinco para calcular el valor.');
 const live=offers.find(o=>!o.archive&&o.line===q.line&&o.over===q.over);
 if(live)lines.push('Para la misma línea, '+live.book+' publicó '+fmt(live.price)+' a las '+new Date(live.time).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz',hour:'2-digit',minute:'2-digit'})+' en Bolivia.'+(price&&live.price>price?' La cuota de tu boleto paga menos.':'')+' Comprueba las reglas y la disponibilidad.');
 else lines.push('Sin una cuota publicada reciente para contrastar exactamente esta línea. El precio del boleto puede haber cambiado.');
 const result={...base,p,stress,fair:1/p,good};
 if(!price)return {...result,reason:'Falta una cuota decimal válida. Solo habría margen por encima de '+fmt(1/p)+' según esta muestra.'};
 const implied=1/price,evPct=p*price-1,stressEv=stress*price-1;
 const gap=Math.abs(implied-p)>.25;
 const eligible=good&&price>=1.4&&price<=3&&stressEv>=.03&&!gap&&(!row.player||row.player.vipAvailable===true);
 const grade=evPct<=0?'remove':eligible?'keep':'wait';
 const decision=grade==='remove'?'Quitar':eligible?'Mantener en estudio':'Revisar';
 const reason=evPct<=0?'La cuota no compensa la frecuencia estimada. Tendría que superar '+fmt(1/p)+' para cubrir el riesgo según el historial.':
   gap?'La diferencia frente al precio supera 25 puntos. Revisa primero el mercado, el decimal y las posibles bajas.':
   !good?'La muestra es corta o incompleta. El valor positivo depende de pocos partidos.':
   stressEv<.03?'El margen se vuelve frágil al usar el historial más débil. Revisaría la línea antes de incluirla.':
   price<1.4?'La cuota está por debajo de 1,40 y aporta poco al retorno combinado.':
   price>3?'La cuota es alta. Una serie corta puede sobreestimar un resultado poco frecuente.':
   row.player&&!row.player.vipAvailable?'Falta confirmar disponibilidad y minutos del jugador.':'El precio supera el equilibrio incluso al reducir la estimación. Antes de mantenerla, verifica alineaciones y cuota final.';
 lines.push('La cuota exige '+pc(implied)+' para alcanzar el equilibrio. La estimación histórica es '+pc(p)+', una diferencia de '+signed(p-implied).replace(' %',' puntos porcentuales')+'. En el escenario prudente baja a '+pc(stress)+' y el valor esperado pasa a '+signed(stressEv)+'.');
 const change=eligible?'':alternative(e,row,q,ev,groups,players);
 return {...result,grade,decision,reason,implied,ev:evPct,stressEv,change};
}
export function extraComparison(results,selected,now=Date.now()){
 if(!selected?.analysisSeries||results.some(r=>r.grade!=='keep'||r.key===eventKey(selected)))return null;
 const e=selected;
 const base=e.analysisSeries,players=e.analysisPlayers||[];
 const markets=matchMarkets(e,base,players,now);
 const rows=historyMarkets(e,base,players);
 for(const pick of markets){
  if(!pick.eligible)continue;
  const t=pick.trend;
  const row=rows.find(r=>r.category===t.category&&r.key===t.key&&(t.name?r.player?.name===t.name:r.side===t.side));
  if(!row)continue;
  const link={id:row.id,line:t.line,over:t.over};
  const quote=evaluateTrend(e,row,{...link,size:10,venue:'all'}).offers.find(o=>!o.archive&&o.book===pick.book&&o.line===link.line&&o.over===link.over&&o.price===pick.price);
  if(!quote)continue;
  const scored=assessLeg({market:pick.label,link,price:quote.price},e,now);
  if(scored.grade==='keep')return {scored,quote};
 }
 return null;
}
export function ticketTotals(results,rawTotal='',expected=0,omit){
 const n=results.length,allPriced=results.every(r=>r.price>1),manual=priceValue(rawTotal);
 const productPrice=n&&allPriced?product(results.map(r=>r.price)):null;
 const price=manual||productPrice,available=results.filter(r=>Number.isFinite(r.p)).length;
 const stop=msg=>({price:manual,reason:msg,n,available});
 if(expected&&expected!==n)return stop('La captura indica '+expected+' selecciones y hay '+n+' filas. Verifica el boleto completo antes de calcular el total.');
 if(!n||available<n)return stop(n===1?'Faltan datos para estimar esta selección. Revisa el detalle de la fila.':
  'Falta una estimación en '+(n-available)+(n-available===1?' selección.':' selecciones.')+' El resultado de las demás se muestra por separado.');
 if(rawTotal!==''&&!manual)return stop('Corrige la cuota total. Usa un número decimal mayor que 1.');
 if(new Set(results.map(r=>r.key)).size<n)return stop('Hay selecciones repetidas o del mismo partido. Pueden depender entre sí y no se multiplican como independientes.');
 if(manual&&productPrice&&Math.abs(manual-productPrice)>Math.max(.02,productPrice*.015))return stop('La cuota escrita ('+fmt(manual)+') no coincide con el producto ('+fmt(productPrice)+'). Revisa bonos, decimales o selecciones que falten.');
 const p=product(results.map(r=>r.p)),stress=product(results.map(r=>r.stress));
 const ev=price?p*price-1:null;
 const out={price,n,available,p,stress,fair:1/p,implied:price?1/price:null,ev,stressEv:price?stress*price-1:null};
 if(n>1&&allPriced){
  const weak=Number.isInteger(omit)&&results[omit]?{i:omit}:results.map((r,i)=>({r,i})).sort((a,b)=>a.r.ev-b.r.ev)[0];
  const retained=results.filter((r,i)=>i!==weak.i);
  const p2=product(retained.map(r=>r.p)),price2=product(retained.map(r=>r.price));
  out.without={index:weak.i,p:p2,price:price2,ev:price2*p2-1};
 }
 return out;
}
