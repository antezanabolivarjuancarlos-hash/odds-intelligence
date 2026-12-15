import {evidence,valuation,caution} from './line-evidence.mjs';
import {sample,selectionText,decimal,escapeText as esc,dateOf} from './trend-data.mjs';
const pretty=n=>decimal(n.toFixed(1)),pct=n=>pretty(100*n)+' %';
const price=n=>decimal(n.toFixed(2)),signed=n=>(n>0?'+':'')+pct(n);
const paragraph=s=>'<p>'+esc(s)+'</p>';
const title=(row,q)=>(row.category==='Partido'?'Partido':row.player?.name||row.subject)+' · '+selectionText(row,q);
const filterText=q=>({home:'local',away:'visitante',all:'todas las sedes'})[q.venue];
const format=x=>x.hits+'/'+x.n;
const measured=x=>x.n?format(x)+' ('+pct(x.hits/x.n)+')':'sin registros';
const countLabel=(x,row)=>measured(x)+(x.n&&!row.binary?', media de '+pretty(x.mean):'');
const statusLabels={hit:'Cumplió',miss:'Falló',push:'En la línea',missing:'Sin dato'};

export function logDetails(row,q,open=false,missesOnly=false){
 const data=sample(row.logs,q);
 const status=missesOnly==='hits'?'hit':missesOnly?'miss':null;
 const games=data.rows.filter(g=>!status||g.result===status);
 if(!games.length)return status==='hit'?paragraph('No hay aciertos medidos con los filtros elegidos.'):missesOnly?paragraph('No hay fallos medidos en esta ventana. Los partidos sin dato quedan fuera del recuento.'):'';
 const text=g=>g.result==='missing'?'—':row.binary?g.value?'Sí':'No':decimal(+g.value.toFixed(2));
 return '<details class="jc-logdetail"'+(open?' open':'')+'><summary>'+(status==='hit'?'Ver los aciertos':missesOnly?'Ver los fallos':'Ver partido por partido')+' · '+games.length+'</summary>'+
  '<div class="jc-records">'+games.map(g=>'<div><span>'+esc(g.rival||'Rival sin identificar')+'<small>'+esc(dateOf(g))+
   (g.neutral?' · Neutral':g.home===true?' · Local':g.home===false?' · Visita':'')+'</small></span><b>'+esc(text(g))+'</b><span class="jc-'+g.result+'">'+statusLabels[g.result]+'</span></div>').join('')+
  '</div></details>';
}

export function formChange(e,row,q){
 // Use two disjoint windows. Missing values retain a slot in the correct period.
 const all=sample(row.logs,{...q,size:10});
 const parts=[0,5].map(i=>sample(all.rows.slice(i,i+5),{...q,size:5,venue:'all'}));
 const [a,b]=parts;
 const comparable=a.n>=3&&b.n>=3;
 const change=comparable?a.hits/a.n-b.hits/b.n:null;
 const result=!comparable?'Para medir el cambio necesito al menos tres observaciones en cada bloque.':
  Math.abs(change)<.00001?'La frecuencia de aciertos se mantuvo entre los dos bloques.':
  'La frecuencia de aciertos '+(change>0?'subió':'bajó')+' '+pretty(100*Math.abs(change))+' puntos porcentuales. Cada bloque tiene como máximo cinco partidos.';
 const rival=sample(row.compare,{...q,size:5,venue:({home:'away',away:'home',all:'all'})[q.venue]});
 return {q,change,html:'<h4>'+esc(title(row,q))+'</h4>'+paragraph(result)+
  '<div class="jc-comparebox">'+[a,b].map((x,i)=>'<section><b>'+(i?'Cinco anteriores':'Cinco recientes')+'</b><p>'+esc(countLabel(x,row))+'</p></section>').join('')+'</div>'+
  (rival.n?paragraph('En la muestra reciente del rival, '+e.teams[1-row.side].name+', la condición comparable se cumplió en '+format(rival)+'.'):'')+
  paragraph('Filtro de sede · '+filterText(q)+'. Cada partido pertenece a un único bloque. No se cuentan ausencias de datos como fallos.')+
  logDetails(row,{...q,size:10})};
}
const grade=x=>!x.v.p?'Sin estimación':!x.v.price?'Sin precio':x.v.gap?'Revisar diferencia':!x.ev.good?'Muestra corta':x.v.eligible?'Supera el filtro':x.v.expected<=0?'Precio insuficiente':'En observación';
function compareCard(x,i){
 const {v,ev,q,row}=x;
 const book=q.price?'Tu escenario':v.quote&&!v.quote.archive?v.quote.book:'';
 const label=v.price?book+' · '+price(v.price):'Sin cuota reciente';
 const venue=q.venue==='all'?'':q.venue==='home'?' · Local':' · Visita';
 const metric=(k,value)=>'<div><small>'+esc(k)+'</small><b>'+esc(value)+'</b></div>';
 return '<section><small>Opción '+(i+1)+venue+'</small><b>'+esc(title(row,q))+'</b><p>'+esc(label)+'</p>'+
  metric('Aciertos',format(ev.stats.own))+
  metric('Estimación',v.p?pct(v.p):'—')+metric('Cuota justa',v.p?price(1/v.p):'—')+
  metric('Valor esperado',v.expected!=null?signed(v.expected):'—')+
  metric('Valor prudente',v.stress&&v.price?signed(v.stress*v.price-1):'—')+
  '<span class="jc-grade">'+esc(grade(x))+'</span></section>';
}
export function compareChoices(e,rows,choices,mode='compare'){
 const results=choices.map(q=>{
  const row=rows.find(r=>r.id===q.id);
  if(!row)return null;
  const ev=evidence(e,row,q);
  return {row,q,ev,v:valuation(e,row,q,ev)};
 });
 if(results.length!==2||!results.every(Boolean))return {html:paragraph('Falta una de las dos series. Selecciona de nuevo el mercado en la gráfica.')};
 const [a,b]=results;
 const venue=a.q.venue!==b.q.venue;
 const scenario=!venue&&a.q.id===b.q.id&&a.q.line===b.q.line&&a.q.over===b.q.over;
 const reasons=[];
 if(venue)reasons.push('Las sedes separan los partidos de la muestra. La sede programada del encuentro sigue siendo la misma. Se excluyen campos neutrales.');
 const both=a.v.p&&b.v.p;
 if(both){
  const diff=a.v.p-b.v.p;
  if(Math.abs(diff)>.00001)reasons.push('La opción '+(diff>0?'1':'2')+' tiene una estimación '+pretty(100*Math.abs(diff))+' puntos porcentuales mayor.');
  else reasons.push(scenario?'La probabilidad estimada se mantiene. Cambiar el precio solo cambia el rendimiento.':'Las estimaciones son iguales para esta muestra.');
  if(a.v.price&&b.v.price){
   const shift=b.v.expected-a.v.expected;
   const winner=shift>0?2:1;
   if(Math.abs(shift)>.00001)reasons.push('La opción '+winner+' tiene mayor valor esperado por '+pretty(100*Math.abs(shift))+' puntos porcentuales.');
   if(!a.v.eligible&&!b.v.eligible)reasons.push('Ninguna supera todos los filtros de muestra, precio y riesgo.');
   else if(a.v.eligible!==b.v.eligible)reasons.push('Solo la opción '+(a.v.eligible?'1':'2')+' supera el filtro prudente.');
   else reasons.push('Ambas mantienen un margen estimado en el escenario prudente.');
  }else reasons.push('Para comparar valor faltan precios de la línea exacta. La cuota justa indica el equilibrio estimado.');
 }else reasons.push('Sin estimaciones comparables para ambas opciones. Revisa la muestra, la hora del encuentro y las reglas de devolución.');
 if(a.q.id===b.q.id&&a.q.line!==b.q.line&&a.q.over===b.q.over&&a.q.venue===b.q.venue&&a.q.size===b.q.size){
  const lost=Math.abs(a.ev.stats.own.hits-b.ev.stats.own.hits);
  reasons.push('La línea más exigente deja fuera '+lost+(lost===1?' acierto':' aciertos')+' de la muestra propia.');
 }
 if(mode==='separate'||a.q.id!==b.q.id)reasons.push('Las dos condiciones pertenecen al mismo encuentro. Pueden depender entre sí, así que se evalúan por separado.');
 const own=results.map(x=>x.q);
 return {q:own[0],options:own,comparison:true,html:'<h4>'+(venue?'Local y visitante':mode==='separate'?'Dos selecciones del partido':scenario?'La misma selección a dos precios':'Comparación de líneas')+'</h4>'+
   '<div class="jc-comparebox">'+results.map(compareCard).join('')+'</div>'+paragraph(reasons.join(' '))+
   '<details><summary>Cómo interpretar la comparación</summary>'+paragraph('Los aciertos pertenecen a la serie propia. La estimación usa también la serie comparable del rival cuando corresponde. El valor esperado es el rendimiento teórico por unidad. El escenario prudente reduce en cinco puntos la frecuencia ajustada más baja entre las series y sus cinco registros recientes.')+
   results.map((r,i)=>paragraph('Opción '+(i+1)+' · '+filterText(r.q)+' · '+r.q.size+' partidos como máximo.'+(r.ev.stats.rival.n?' Muestra rival · '+format(r.ev.stats.rival)+'.':'')+(r.v.price?' El precio exige '+pct(1/r.v.price)+'.':''))).join('')+'</details>'};
}

export function nearby(e,rows,prior,step=0){
 const row=rows.find(r=>r.id===prior?.id);
 if(!row||row.binary)return {html:paragraph('Elige un mercado con línea numérica para comparar dos umbrales. Puedes pedirlo en la gráfica o escribir el mercado y la cifra.')};
 const dir=prior.over?1:-1;
 const ev=evidence(e,row,prior);
 const prices=ev.stats.offers.filter(o=>!o.archive&&o.over===prior.over&&o.line!==prior.line&&!Number.isInteger(o.line)&&(!step||Math.sign((o.line-prior.line)*dir)===step))
  .sort((a,b)=>Math.abs(a.line-prior.line)-Math.abs(b.line-prior.line)||b.price-a.price);
 const other=prices[0];
 const alternative={...prior,line:other?.line??prior.line+(step||-1)*dir};
 if(alternative.line<0&&row.key!=='margin'){
  if(step)return {html:paragraph('No se puede bajar más esta línea. Prueba con un umbral más exigente.')};
  alternative.line=prior.line+1;
 }
 delete alternative.price;
 const out=compareChoices(e,rows,[prior,alternative]);
 if(!other)out.html=paragraph('La segunda línea es una simulación. No encontré otra línea publicada en ese sentido.')+out.html;
 return out;
}
export function explainPrice(e,row,q,what){
 const intro=what==='probability'?'La probabilidad exigida se calcula dividiendo 1 entre la cuota decimal. Es la frecuencia que cubriría ese precio sin devoluciones.':
  what==='fair'?'La cuota justa es 1 dividido entre la probabilidad estimada. A ese precio el rendimiento teórico es cero.':
  'El valor esperado estima el rendimiento medio por unidad a lo largo de muchos casos comparables. Se multiplica la probabilidad estimada por la cuota decimal y se resta 1. Un porcentaje positivo puede coincidir con más fallos que aciertos.';
 if(!row)return {html:paragraph(intro)+paragraph('Elige una línea y te muestro el cálculo con los datos del partido.')};
 const ev=evidence(e,row,q),v=valuation(e,row,q,ev);
 let html='<h4>'+esc(title(row,q))+'</h4>'+paragraph(intro);
 if(!v.p)return {q,html:html+paragraph('En este mercado solo puedo mostrar el historial. Faltan datos comparables, el partido comenzó o la línea admite devolución.')+logDetails(row,q)};
 const floor=Math.floor((1/v.p)*100+1e-9)/100+.01;
 html+=paragraph('Con la estimación de '+pct(v.p)+', la cuota justa ronda '+price(1/v.p)+'. La primera cuota de dos decimales por encima del equilibrio es '+price(floor)+'.');
 if(e.vipView)html+=paragraph(v.eligible?(q.price?'Simulación con tu precio.':'La línea supera los filtros de valor VIP.'):'Fuera de VIP. '+caution(v));
 if(v.price){
  const label=q.price?'Tu escenario':v.quote.book;
  const diff=v.p-1/v.price;
  html+=paragraph(label+' · '+price(v.price)+' exige '+pct(1/v.price)+'. La diferencia es de '+pretty(Math.abs(diff)*100)+' puntos porcentuales '+(diff>=0?'a favor':'en contra')+'. El valor esperado es '+signed(v.expected)+'.');
  if(ev.stats.own.hits){
   const lower=v.p-1/(ev.sides.length*(ev.stats.own.n+2));
   html+=paragraph('Si un acierto de la serie propia fuera un fallo, la estimación bajaría a '+pct(lower)+' y el valor esperado a '+signed(lower*v.price-1)+'.'+(v.expected>0&&lower*v.price<=1?' Un solo resultado cambiaría la conclusión.':''));
  }
 }else html+=paragraph('Sin una cuota reciente para esta línea no puedo calcular el valor. Si conoces una, escribe «¿y a cuota 1,85?» para simularla.');
 html+=paragraph('El escenario prudente baja a '+pct(v.stress)+'. '+(v.minimum&&v.minimum<=3?'El mínimo para conservar un margen del 3 % es '+price(v.minimum)+'. También deben cumplirse los demás filtros.':'Ninguna cuota del rango VIP alcanza el margen del 3 %.')+' Son estimaciones basadas en la muestra y pueden fallar.');
 return {q,html:html+logDetails(row,q)};
}
