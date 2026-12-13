import {evidence,valuation} from './line-evidence.mjs';
import {rowForTarget,priceGroups,discrepancy,priceTime} from './odds-desk.mjs';
import {selectionText,initialSelection,decimal,escapeText as esc} from './trend-data.mjs';

const pc=n=>decimal((100*n).toFixed(1))+' %';
const signed=n=>(n>0?'+':'')+pc(n);
const quote=n=>decimal(n.toFixed(2));
const ceil=n=>quote(Math.ceil(n*100)/100);
const kicker=(title,value)=>'<div><small>'+esc(title)+'</small><b>'+esc(value)+'</b></div>';
const paragraph=t=>'<p>'+esc(t)+'</p>';
const published=(e,row,q)=>priceGroups(e).find(g=>!g.archive&&q.over===g.target.over&&q.line===g.target.line&&(row.category==='Partido'&&g.target.side===-1&&row.key===g.target.key||rowForTarget([row],g.target)));
export function numbers(e,row,q,ev){
 const {pre,p,price,stress,quote:source,expected,eligible,gap}=valuation(e,row,q,ev);
 if(!pre)return paragraph('Este partido ya comenzó o falta confirmar su hora. La muestra histórica no estima la probabilidad en vivo.');
 const g=published(e,row,q);
 const show=q.price?'Escenario con tu cuota · '+quote(q.price)+(g?'. Puedo contrastarla con '+g.book+' · '+g.price.toFixed(2)+'.':''):
  g?g.book+' · '+g.price.toFixed(2)+' · '+priceTime(g):source?.archive?'Archivo · '+source.book+' · '+source.price.toFixed(2):'';
 const heading=show?paragraph(show):'';
 if(row.player?.flag)return heading+paragraph('Disponibilidad en duda · '+row.player.flag+'. Comprueba si jugará antes de valorar este mercado.');
 if(!p)return heading+paragraph(Number.isInteger(q.line)||row.key==='win'&&e.sport==='football'?'Hace falta confirmar la liquidación en caso de empate o devolución. Solo presento el histórico.':'Muestra insuficiente para estimar el valor. Necesito cinco registros por serie, con al menos tres entre los últimos cinco.');
 const panel='<div class="jc-estimates">'+kicker('Estimación',pc(p))+kicker('Cuota justa',quote(1/p))+kicker('Valor esperado',price?signed(expected):'Pendiente')+'</div>';
 const soft='Ajusté el historial añadiendo un acierto y un fallo a cada serie'+(ev.sides.length===2?' y dando el mismo peso a ambas':'')+'.';
 const low=' Al tomar la serie más débil entre la muestra y los últimos cinco y restar cinco puntos, la estimación baja a '+pc(stress)+'.';
 let verdict='';
 if(!price){
  const near=ev.stats.offers.filter(o=>!o.archive&&o.over===q.over).sort((a,b)=>Math.abs(a.line-q.line)-Math.abs(b.line-q.line))[0];
  verdict='Valor pendiente. Falta una cuota reciente para la selección exacta.'+(near?' La más cercana es '+selectionText(row,near)+' en '+near.book+' a '+quote(near.price)+'. La línea cambia.':'');
 }else{
  verdict=(gap?'La diferencia con la cuota supera o alcanza 25 puntos. Verifica el mercado y la alineación.':
   !ev.good?'La estimación depende de una muestra corta. Mantendría la línea en observación.':
   expected<=0?'El precio no cubre el riesgo estimado.':eligible?'Valor estimado positivo incluso en el escenario prudente.':
   row.player&&row.player.vipAvailable!==true?'Falta confirmar la disponibilidad y los minutos del jugador.':
   price<1.4?'La cuota queda por debajo de 1,40.':price>3?'El precio alto exige revisar los supuestos.':'El margen desaparece o queda por debajo de 3 % en el escenario prudente.')+
   ' El precio exige '+pc(1/price)+'. La diferencia es de '+decimal(((p-1/price)*100).toFixed(1))+' puntos porcentuales.';
 }
 const sources=[...new Set(ev.sides.flatMap(x=>x.known.map(g=>g.statsSource||g.source||e.source||'ESPN')))];
 return panel+heading+paragraph(verdict)+(g?.alert?paragraph(discrepancy(g)):'')+
  '<details><summary>Riesgo y cálculo del valor</summary>'+paragraph(soft+low+' En ese escenario, un margen del 3 % requeriría cuota '+ceil(1.03/stress)+'.')+
  paragraph('El valor esperado por unidad es la estimación por la cuota menos uno. No es la probabilidad de ganar. Fuentes del historial · '+sources.join(' · ')+'.')+'</details>';
}
export function opportunities(e,rows,t,side,answer,onlyPlayers=false){
 const max=Number(t.match(/\b([123])\s*(?:picks?|recomendaciones|opciones|pronosticos)/)?.[1]||3);
 if(e.state!=='pre'||!(Date.parse(e.date)>Date.now())||e.timePending)return {html:paragraph('La comparación de valor requiere precios previos al inicio. Puedes preguntarme por el historial o consultar el apartado En vivo.')};
 const candidates=[],ids=new Set();
 const add=(row,q,g)=>{
  if(!row||row.player?.flag||side>=0&&row.category!=='Partido'&&row.side!==side)return;
  const family=row.player?'p:'+row.player.name:['win','draw','margin'].includes(row.key)?'resultado':row.key;
  const ev=evidence(e,row,q),v=valuation(e,row,q,ev);
  if(!v.p)return;
  const score=(v.eligible?10:0)+(v.price?4:0)+(ev.good?1:0)+(v.price&&!v.gap&&v.price>=1.4&&v.price<=3?1:0)+v.stress*(v.price&&!v.gap&&v.price<=3?v.price:1);
  if(!g&&(!ev.good||v.p<.55||v.stress<.35))return;
  candidates.push({row,q,ev,v,g,score,family});
 };
 for(const g of priceGroups(e)){
  if(g.archive)continue;
  const r=rowForTarget(rows,g.target);
  if(r)add(r,{id:r.id,line:g.target.line,over:g.target.over,size:10,venue:'all'},g);
 }
 // No book for this fixture. Offer testable hypotheses separately from priced picks.
 if(!candidates.length){
  for(const r of rows){
   if(onlyPlayers?(!r.player||r.key==='min'):r.player||r.category==='Partido'&&r.side!==0||!['win','both','goals','points','corners','shots','games','sets','totalYards','reb','target'].includes(r.key))continue;
   const q=initialSelection(e,r);
   add(r,{...q,over:true},null);
  }
 }
 const ranked=candidates.sort((a,b)=>b.score-a.score).filter(x=>{
  if(ids.has(x.family))return false;
  ids.add(x.family);return true;
 }).slice(0,max);
 if(!ranked.length)return {html:paragraph('Sin muestras suficientes para proponer una línea de este partido. Consulta las cuotas y las bajas o espera a que termine la carga de datos.')};
 const main=ranked[0],{row,q}=main;
 let html=paragraph(!main.g?'Solo referencias estadísticas. Falta un precio comparable para recomendar una selección.':main.v.eligible?'Esta es la selección con mejor respaldo entre las líneas revisadas.':'Ninguna opción supera todos los filtros. Esta es la primera que revisaría.');
 const primary=answer(e,row,q);
 html+=primary.html;
 if(ranked.length>1)html+='<h4>Otras líneas para comparar</h4>'+ranked.slice(1).map(({row,q,g,v,ev})=>paragraph(
  (g?g.label+' · '+g.book+' '+quote(g.price):row.subject+' · '+selectionText(row,q))+' · '+ev.stats.own.hits+'/'+ev.stats.own.n+' aciertos. Estimación '+pc(v.p)+', cuota justa '+quote(1/v.p)+(g?', valor esperado '+signed(v.expected)+'. '+(v.eligible?'Valor estimado.':'En observación.'):' sin precio confirmado.'))).join('');
 return {html,q,source:primary.source,alternatives:ranked.slice(1).map(x=>x.q)};
}
