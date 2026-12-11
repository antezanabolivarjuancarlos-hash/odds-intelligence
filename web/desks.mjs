import {houseBoard} from './house.mjs';
import {mergeCards} from './reading.mjs';
import {shortlist} from './individual.mjs';
import {file} from './advance.mjs';
import {feedName,matchRow} from './pricefiles.mjs';
import {board} from './booklines.mjs';
import {snapshot,pacePanel} from './pace.mjs';
import {addDays} from './model.mjs';
import {lineAlerts} from './booklines.mjs';
import {compareMarkets,totalResult} from './markets.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=x=>(100*x).toFixed(1)+' %';
const dec=x=>x.toFixed(2);
export {playing,fraction,liveLines} from './live.mjs';
import {playing,liveLines} from './live.mjs';
import {trendDesk,liveChoices,renderChoices} from './trenddesk.mjs';
export function topVip(rows){
 return rows.filter(x=>(x.p.pending||x.p.price>=1.40)&&Date.parse(x.p.e.date)>Date.now()).sort((a,b)=>Number(!!a.p.pending)-Number(!!b.p.pending)||b.p.adjusted-a.p.adjusted||b.p.stress-a.p.stress).filter((x,i,all)=>all.findIndex(y=>y.p.e.id===x.p.e.id&&y.p.e.sport===x.p.e.sport)===i).slice(0,2);
}
export function vipLines(e,g){
 if(e.state!=='pre'||Date.parse(e.date)<=Date.now()||g.some(x=>x.length<8))return [];
 const offers=e.offers.filter(o=>!o.inPlay&&!o.archive);
 const alerts=[false,true].flatMap(archive=>lineAlerts(offers.filter(o=>!!o.archive===archive).map(o=>({...o,prices:o.prices||[]})))).filter(x=>x.alert&&x.count>=3);
 const ranked=compareMarkets({...e,offers},g,10,1.40).filter(p=>p.price>=1.40&&p.backed&&p.stress>.55&&Math.abs(p.p-p.market)<.18).flatMap(p=>{
 const flags=g.map((s,side)=>s.slice(0,10).map(x=>p.i>=1000?totalResult(p.i,x.a+x.b):e.sport==='soccer'&&p.i===1?x.a===x.b:side===(p.i===0?0:1)?x.a>x.b:x.a<x.b));
 const hits=flags.map(s=>s.filter(Boolean).length),counts=flags.map(s=>s.length),last=flags.map(s=>s.slice(0,5).filter(Boolean).length);
 if(hits.some((h,i)=>h/counts[i]<.7)||Math.min(...last)<3)return [];
 const lower=hits.map((h,i)=>{const n=counts[i],rate=h/n,z=1.282;return (rate+z*z/(2*n)-z*Math.sqrt(rate*(1-rate)/n+z*z/(4*n*n)))/(1+z*z/n)});
 const stress=Math.min(p.stress,...lower);
 if(stress*p.price<1.05)return [];
 const key=p.i<1000?'r'+p.i:'t'+Math.floor((p.i-1000)/2)/2+'/'+(p.i%2);
 const alert=alerts.find(a=>a.key===key&&a.book===p.book&&a.price===p.price);
 return [{...p,stress,hits,alert,last,counts,adjusted:stress*p.price-1}];
 }).sort((a,b)=>b.adjusted-a.adjusted);
 return ranked.filter((p,i)=>ranked.findIndex(x=>x.i===p.i)===i).slice(0,4);
}
// Indicative prices are kept separate from offers carried by the current fixture.
async function referenceLines(e,g){
 const key=feedName(e);if(!key||g.some(x=>x.length<8))return [];
 try{
  const f=await file(key),age=Date.now()-Date.parse(f.modified);
  if(!(age>=0&&age<36*3600000))return [];
  const r=matchRow(f.rows,e);if(!r)return [];
  return vipLines({...e,offers:board(r)},g).map(p=>({...p,pending:true,archiveDate:f.modified}));
 }catch{return []}
}
export function watchLine(e,g){
 const row=shortlist(e,g).find(x=>x.recent>=3&&(x.category!=='Partido'||x.peer));
 if(!row)return null;
 const floor=Math.max(1.40,Math.ceil(103*Math.max(row.floor,row.peer?.floor||0))/100);
 return {e,pending:true,choice:(row.category==='Partido'?'Total del partido':row.subject)+' · '+row.title,floor,stress:1/Math.max(row.floor,row.peer?.floor||0),adjusted:0,why:row.subject+' cumplió '+row.hits+'/10 y '+row.recent+'/5 recientes.'+(row.peer?' En los partidos de '+row.peer.subject+' se cumplió '+row.peer.hits+'/10.':'')};
}
export function deskController(node,fixtures,histories,settings,loadContext,scout,summary,saveSelection,paceHistory){
 let mode='board',run=0,busy=false;const clock=()=>new Date().toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'});
 async function refresh(background=false){
  const gen=++run;busy=mode!=='board';if(!busy)return;
  const live=mode==='live',{s,l,date,today}=settings(),day=live?today:date,start=Date.now();
  const view=background?document.createElement('div'):node;
  view.innerHTML='<h2>'+(live?'Partidos en vivo':'Picks VIP')+'</h2><p>'+(live?'Marcador con fuente identificada · Revisión automática cada 45 segundos.':'Hasta dos picks de partidos distintos, con cuota desde 1,40. VIP exige al menos ocho partidos por equipo, un 70 % de cumplimiento por muestra y tres aciertos en los últimos cinco. La cuota debe dejar un margen estimado del 5 % después del ajuste por tamaño de muestra.')+'</p><p data-status>Consultando la cartelera…</p><div data-games></div>';
  const status=view.querySelector('[data-status]'),list=view.querySelector('[data-games]');let completed=false;
  try{const fetched=await fixtures(s,l,day,day,partial=>{
    if(gen!==run)return;status.textContent='Ampliando la jornada · '+partial.coverage;
    
   });if(gen!==run)return;const d={...fetched};
   if(live&&Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/La_Paz',hour:'2-digit',hourCycle:'h23'}).format(new Date()))<4){
    const previous=addDays(day,-1);try{const prior=await fixtures(s,l,previous,previous);d.rows=[...new Map([...prior.rows.filter(playing),...d.rows].map(e=>[e.id,e])).values()]}catch{d.coverage=(d.coverage||'')+' · Jornada anterior sin respuesta'}
   }
   if(gen!==run)return;list.replaceChildren();const pool=live?d.rows:d.rows.filter(e=>e.state==='pre'&&Date.parse(e.date)>Date.now());if(gen!==run)return;
   const coverage=(d.coverage?d.coverage+' · ':'')+d.rows.length+' encuentros detectados. ';
   const events=live?pool.filter(playing):pool.sort((a,b)=>Number(!!b.offers.length)-Number(!!a.offers.length)||Date.parse(a.date)-Date.parse(b.date));
   if(!events.length){if(!live){const button=document.createElement('button');button.textContent='Ver la jornada siguiente';button.onclick=()=>{const dateInput=document.getElementById('date');dateInput.value=addDays(day,1);dateInput.dispatchEvent(new Event('change'))};list.append(button)}completed=true;status.textContent=coverage+(live?'Ahora mismo no hay partidos en juego en este deporte y competición.':'Ya no quedan partidos programados para esta selección. Puedes cambiar la fecha o la competición.');return}
   status.textContent=coverage+events.length+' encuentros · Consulta '+clock()+' (Bolivia). Analizando antecedentes…';
   let shown=0,picks=0,shortHistory=0;const finalists=[];let watching=0;
   for(let i=0;i<events.length&&gen===run;i+=4){
    await Promise.all(events.slice(i,i+4).map(async e=>{

     const [g,priced]=await Promise.all([histories(e).catch(()=>[[],[]]),houseBoard(e)]);e=priced;if(gen!==run)return;
     const lines=live?liveLines(e,g).filter(p=>p.value&&p.price):vipLines(e,g).slice(0,1);
     if(!live&&!lines.length){
      if(g.some(group=>group.length<8))shortHistory++;return
     }
     picks+=lines.length;
     shown++;const names=e.teams.map(t=>esc(t.name)),score=e.teams.map(t=>esc(e.sport==='tennis'&&t.sets?.length?t.sets.join(' · '):t.score)).join(' – ');
     const card=document.createElement('article');card.className='deskcard';card.dataset.match=e.sport+'|'+e.id;
     card.innerHTML='<small>'+esc(e.league)+' · '+esc(e.source||(e.external?'TheSportsDB':'ESPN'))+'</small><h3>'+names.join(' vs. ')+'</h3>'+(live?'<b>'+score+' · '+esc(e.detail||e.displayClock)+'</b>':'')+(lines.map(p=>live?
      '<section><b>'+(p.idx?'Menos':'Más')+' de '+p.line+' '+p.unit+'</b><p>'+ (p.value?'Valor estimado':p.price?'Cuota inferior al mínimo':'Condicionado a cuota')+' · '+(p.price?esc(p.book)+' '+dec(p.price)+' · ':'')+'mínimo '+dec(p.floor)+'.</p><p>Modelo '+pct(p.p)+' con '+p.total+' '+p.unit+' en el marcador. Proyección al final del tiempo reglamentario: '+p.center.toFixed(1)+'. La estimación combina el tiempo restante, el ritmo observado y la media histórica.</p><p>'+names.map((n,i)=>n+' '+p.hits[i]+'/'+p.counts[i]).join(' · ')+' en encuentros previos para esa línea.</p></section>':
      p.why?'<section data-kind="watch"><small>En seguimiento · falta cuota publicada</small><h4>'+esc(p.choice)+'</h4><p>'+esc(p.why)+'</p><p>Considerar desde '+dec(p.floor)+'.</p></section>':'<section data-kind="'+(p.pending?'watch':'priced')+'"><small>'+(p.pending?'Precio de referencia · '+esc(new Date(p.archiveDate).toLocaleDateString('es-BO',{timeZone:'America/La_Paz'}))+' · reconfirmar':'VIP con cuota publicada')+'</small><h4>'+esc(p.choice)+'</h4><b>'+dec(p.price)+' en '+esc(p.book)+'</b><p>La cuota exige '+pct(1/p.price)+' para llegar al equilibrio.</p><p>'+ (p.alert?'Precio destacado frente a la mediana '+dec(p.alert.median)+' de '+(p.alert.count-1)+' casas comparables. Reconfirma disponibilidad. ':'')+'Cuota mínima para conservar el margen VIP: '+dec(Math.max(1.40,Math.ceil(100*1.05/p.stress)/100))+'.</p><p>'+names.map((n,i)=>n+' '+p.hits[i]+'/'+p.counts[i]+' y '+p.last[i]+'/5 recientes').join(' · ')+'. Con la estimación conservadora de '+pct(p.stress)+', la ventaja estimada es '+pct(p.adjusted)+'.</p></section>').join('')||'<p>Sin proyección disponible con el reloj, el deporte y el historial recibidos.</p>');
     if(live&&lines.length){
      for(const [i,section] of [...card.querySelectorAll('section')].entries()){
       const p=lines[i];section.insertAdjacentHTML('beforeend','<p>'+ (p.idx?'El menos admite hasta '+(Math.floor(p.line)-p.total)+' más':'Para superar la línea faltan '+(Math.floor(p.line)+1-p.total))+' antes del final. El ritmo proyecta '+Math.abs(p.center-p.line).toFixed(1)+' '+p.unit+' '+(p.center>=p.line?'por encima':'por debajo')+' de la línea. '+(p.price?'La cuota publicada exige acertar '+pct(1/p.price)+' para cubrir su precio.':'La línea queda en seguimiento hasta que se publique una cuota en vivo.')+'</p>');
       if(p.price&&p.quoteTime){
        const expire=()=>{section.replaceChildren();const msg=document.createElement('p');msg.textContent='Cuota vencida · '+p.book+'. Esperando un precio actualizado para esta línea.';section.append(msg)};
        const delay=Date.parse(p.quoteTime)+90000-Date.now();
        if(delay>0)setTimeout(expire,delay);else expire();
       }
      }
     }
     if(live&&summary&&!e.external&&e.sport!=='tennis'){
      const holder=document.createElement('div');card.append(holder);
      summary(e).then(d=>{if(gen!==run)return;const sample=snapshot(e,d),rows=liveChoices(e,g,sample,null);
       if(rows.length){const h=document.createElement('h4'),dock=document.createElement('div');h.textContent='Recomendaciones por ritmo';holder.append(h,dock);renderChoices(dock,rows,e,'')}
       pacePanel(holder,e,sample,paceHistory)}).catch(()=>{});
     }
     if(live&&e.sport!=='tennis'){const dock=document.createElement('div');card.append(dock);trendDesk(dock,e,g,start,[],summary?()=>summary(e):undefined)}
     if(!live&&saveSelection&&!lines[0].pending){
      const save=document.createElement('button');save.textContent='Guardar pick VIP';
      save.onclick=()=>{if(Date.now()-start>=120000||Date.now()>=Date.parse(e.date)){save.textContent='Actualiza la cuota';save.disabled=true;return}
       saveSelection({...lines[0],stamp:new Date(start).toISOString()});save.textContent='Guardado';save.disabled=true};
      card.append(save);
     }
     if(!live&&loadContext&&!e.external){
      const details=document.createElement('details'),summary=document.createElement('summary'),info=document.createElement('div');
      summary.textContent='Lesiones, alineaciones, arbitraje y clima';details.append(summary,info);card.append(details);
      const risk=document.createElement('p');risk.dataset.risk='';details.before(risk);let requested=false;
      const read=()=>{if(requested)return;requested=true;info.textContent='Consultando la ficha…';loadContext(e,(html,brief)=>{if(gen!==run)return;info.innerHTML=html;const risk=card.querySelector('[data-risk]');if(risk)risk.textContent=[...brief.injuries.slice(0,3).map(x=>x.name+' ('+x.team+', '+x.status+')'),brief.sky&&(brief.sky.wind>=25||brief.sky.rain>=65)?'Revisar ritmo y precisión con viento de '+brief.sky.wind+' km/h y precipitación prevista de '+brief.sky.rain+' %.':''].filter(Boolean).join(' · ')}).catch(()=>{info.textContent='La ficha de contexto no respondió.'})};
      details.ontoggle=()=>{if(details.open)read()};card.loadBrief=read;
     }
     if(live)list.append(card);else finalists.push({card,p:lines[0]});
     if(!live)status.textContent=coverage+'Comparando cuota y respaldo entre partidos…';
    }));
    if(!live&&gen===run&&!list.children.length&&finalists.length){const first=topVip(finalists)[0];if(first)list.append(first.card)}
   }
   if(gen!==run)return;
   if(!live){const best=topVip(finalists);watching=best.filter(x=>x.p.pending).length;picks=best.length-watching;list.replaceChildren(...best.map(x=>x.card));for(const {card} of best)card.loadBrief?.()}
   completed=true;status.textContent=coverage+(live?shown+' partidos en juego.':picks+' VIP con precio publicado · '+watching+' en seguimiento entre '+events.length+' partidos próximos. '+shortHistory+' con historial incompleto.')+' Consulta '+new Date(start).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'})+' (Bolivia).'+(!live&&!shown?' Ningún encuentro aportó una selección con el respaldo mínimo.':'');
  }catch{if(gen===run)status.textContent='La fuente de la cartelera no respondió. Pulsa Actualizar para reintentar.'}finally{if(gen===run){busy=false;if(background){node.querySelector('[data-status]').textContent=status.textContent;if(completed)mergeCards(node.querySelector('[data-games]'),list)}}}
 }
 return {switchTo(next){mode=next;refresh()},refresh,auto(){if(!busy&&!node.querySelector('form:focus-within'))refresh(true)},get mode(){return mode}};
}
