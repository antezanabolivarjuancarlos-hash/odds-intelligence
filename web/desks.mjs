import {houseBoard} from './house.mjs';
import {mergeCards} from './reading.mjs';
import {snapshot,pacePanel} from './pace.mjs';
import {addDays} from './model.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=x=>(100*x).toFixed(1)+' %';
const dec=x=>x.toFixed(2);
export {playing,fraction,liveLines} from './live.mjs';
import {playing,liveLines} from './live.mjs';
import {trendDesk,liveChoices,renderChoices} from './trenddesk.mjs';
export function deskController(node,fixtures,histories,settings,summary,paceHistory){
 let mode='board',run=0,busy=false;const clock=()=>new Date().toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'});
 async function refresh(background=false){
  const gen=++run;busy=mode!=='board';if(!busy)return;
  const {s,l,today:day}=settings(),start=Date.now();
  const view=background?document.createElement('div'):node;
  view.innerHTML='<h2>Partidos en vivo</h2><p>Marcador con fuente identificada · Revisión automática cada 45 segundos.</p><p data-status>Consultando la cartelera…</p><div data-games></div>';
  const status=view.querySelector('[data-status]'),list=view.querySelector('[data-games]');let completed=false;
  try{const fetched=await fixtures(s,l,day,day,partial=>{
    if(gen!==run)return;status.textContent='Ampliando la jornada · '+partial.coverage;

   });if(gen!==run)return;const d={...fetched};
   if(Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/La_Paz',hour:'2-digit',hourCycle:'h23'}).format(new Date()))<4){
    const previous=addDays(day,-1);try{const prior=await fixtures(s,l,previous,previous);d.rows=[...new Map([...prior.rows.filter(playing),...d.rows].map(e=>[e.id,e])).values()]}catch{d.coverage=(d.coverage||'')+' · Jornada anterior sin respuesta'}
   }
   if(gen!==run)return;list.replaceChildren();
   const coverage=(d.coverage?d.coverage+' · ':'')+d.rows.length+' encuentros detectados. ';
   const events=d.rows.filter(playing);
   if(!events.length){completed=true;status.textContent=coverage+'Ahora mismo no hay partidos en juego en este deporte y competición.';return}
   status.textContent=events.length+' partidos en juego · Consulta '+clock()+' (Bolivia). Analizando antecedentes…';
   let shown=0;
   for(let i=0;i<events.length&&gen===run;i+=4){
    await Promise.all(events.slice(i,i+4).map(async e=>{

     const [g,priced]=await Promise.all([histories(e).catch(()=>[[],[]]),houseBoard(e)]);e=priced;if(gen!==run)return;
     const lines=liveLines(e,g).filter(p=>p.value&&p.price);
     shown++;const names=e.teams.map(t=>esc(t.name)),score=e.teams.map(t=>esc(e.sport==='tennis'&&t.sets?.length?t.sets.join(' · '):t.score)).join(' – ');
     const card=document.createElement('article');card.className='deskcard';card.dataset.match=e.sport+'|'+e.id;
     card.innerHTML='<small>'+esc(e.league)+' · '+esc(e.source||(e.external?'TheSportsDB':'ESPN'))+'</small><h3>'+names.join(' vs. ')+'</h3>'+'<b>'+score+' · '+esc(e.detail||e.displayClock)+'</b>'+(lines.map(p=>
      '<section><b>'+(p.idx?'Menos':'Más')+' de '+p.line+' '+p.unit+'</b><p>'+ (p.value?'Valor estimado':p.price?'Cuota inferior al mínimo':'Condicionado a cuota')+' · '+(p.price?esc(p.book)+' '+dec(p.price)+' · ':'')+'mínimo '+dec(p.floor)+'.</p><p>Modelo '+pct(p.p)+' con '+p.total+' '+p.unit+' en el marcador. Proyección al final del tiempo reglamentario: '+p.center.toFixed(1)+'. La estimación combina el tiempo restante, el ritmo observado y la media histórica.</p><p>'+names.map((n,i)=>n+' '+p.hits[i]+'/'+p.counts[i]).join(' · ')+' en encuentros previos para esa línea.</p></section>').join('')||'<p>Sin proyección disponible con el reloj, el deporte y el historial recibidos.</p>');
     if(lines.length){
      for(const [i,section] of [...card.querySelectorAll('section')].entries()){
       const p=lines[i];section.insertAdjacentHTML('beforeend','<p>'+ (p.idx?'El menos admite hasta '+(Math.floor(p.line)-p.total)+' más':'Para superar la línea faltan '+(Math.floor(p.line)+1-p.total))+' antes del final. El ritmo proyecta '+Math.abs(p.center-p.line).toFixed(1)+' '+p.unit+' '+(p.center>=p.line?'por encima':'por debajo')+' de la línea. '+(p.price?'La cuota publicada exige acertar '+pct(1/p.price)+' para cubrir su precio.':'La línea queda en seguimiento hasta que se publique una cuota en vivo.')+'</p>');
       if(p.price&&p.quoteTime){
        const expire=()=>{section.replaceChildren();const msg=document.createElement('p');msg.textContent='Cuota vencida · '+p.book+'. Esperando un precio actualizado para esta línea.';section.append(msg)};
        const delay=Date.parse(p.quoteTime)+90000-Date.now();
        if(delay>0)setTimeout(expire,delay);else expire();
       }
      }
     }
     if(summary&&!e.external&&e.sport!=='tennis'){
      const holder=document.createElement('div');card.append(holder);
      summary(e).then(d=>{if(gen!==run)return;const sample=snapshot(e,d),rows=liveChoices(e,g,sample,null);
       if(rows.length){const h=document.createElement('h4'),dock=document.createElement('div');h.textContent='Recomendaciones por ritmo';holder.append(h,dock);renderChoices(dock,rows,e,'')}
       pacePanel(holder,e,sample,paceHistory)}).catch(()=>{});
     }
     if(e.sport!=='tennis'){const dock=document.createElement('div');card.append(dock);trendDesk(dock,e,g,start,[],summary?()=>summary(e):undefined)}
     list.append(card);
    }));
   }
   if(gen!==run)return;
   completed=true;status.textContent=coverage+shown+' partidos en juego · Consulta '+clock()+' (Bolivia).';
  }catch{if(gen===run)status.textContent='La fuente de la cartelera no respondió. Pulsa Actualizar para reintentar.'}finally{if(gen===run){busy=false;if(background){node.querySelector('[data-status]').textContent=status.textContent;if(completed)mergeCards(node.querySelector('[data-games]'),list)}}}
 }
 return {switchTo(next){mode=next;refresh()},refresh,auto(){if(!busy&&!node.querySelector('form:focus-within'))refresh(true)},get mode(){return mode}};
}
