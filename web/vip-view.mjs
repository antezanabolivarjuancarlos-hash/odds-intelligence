import {day,addDays} from './model.mjs';
import {createScan} from './vip-scan.mjs';
import {formatPrice,groups,sports,playable,selectPicks} from './vip-engine.mjs';
import {cardText,localTime} from './vip-card.mjs';
import {escapeText as esc,evaluateTrend} from './trend-data.mjs';
import {attachChat} from './chat.mjs';
import {attachTrends} from './trend-view.mjs';
import {priceGroups} from './odds-desk.mjs';

const options=values=>Object.entries(values).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');
const make=(tag,cls)=>{const node=document.createElement(tag);node.className=cls;return node};
const button=(label,attr='')=>'<button type="button" '+attr+'>'+esc(label)+'</button>';
const tag=(key,label)=>button(label,'data-sport="'+key+'" aria-pressed="'+(key==='')+'"');
const heading=(date,today)=>'<div class="vp-calendar"><div>'+[0,1].map((n)=>button(n?'Mañana':'Hoy','data-day="'+n+'" aria-pressed="'+(date===addDays(today,n))+'"')).join('')+'</div><input type="date" aria-label="Fecha de Picks VIP" value="'+esc(date)+'"></div>'+
 '<nav class="vp-sports" aria-label="Deporte de Picks VIP">'+Object.entries({'':'Todos',...sports}).map(([k,v])=>tag(k,v)).join('')+'</nav>'+
 '<div class="vp-status"><div role="status"></div><progress aria-label="Partidos revisados"></progress>'+
 '<details class="vp-detail"><summary>Fuentes y cobertura</summary><div></div></details></div>'+
 '<div class="vp-controls"><label>Selecciones<select data-tier>'+options({'':'Todas',value:'Con valor',watch:'Sin cuota',review:'En revisión'})+'</select></label>'+
 '<label>Mercado<select data-category>'+options({'':'Todos',...groups})+'</select></label><label>Competición<select data-league><option value="">Todas</option></select></label></div>'+
 '<div class="vp-sub"><h2>Selecciones del día</h2><span></span></div><div class="vp-empty"></div><div class="vp-list"></div>'+
 '<div class="vp-buttons">'+button('Ver más selecciones','data-show hidden')+button('Analizar más partidos','data-more hidden')+button('Día siguiente','data-tomorrow hidden')+button('Reintentar','data-retry hidden')+'</div>'+
 '<details class="vp-guide"><summary>Cómo se eligen los picks</summary>'+
 '<p>Buscamos líneas previas al inicio en los cuatro deportes. Mostramos una selección por partido y damos prioridad a las de valor esperado positivo, con cuota reciente desde 1,40.</p>'+
 '<p>Para calcular la estimación necesitamos cinco datos por serie, con tres entre los últimos cinco. Sumamos un acierto y un fallo a cada muestra y promediamos las series comparables. El valor esperado es la estimación multiplicada por la cuota menos uno.</p>'+
 '<p>En revisión quedan los precios que no cubren el riesgo estimado, los datos incompletos, la participación sin confirmar y las diferencias de 25 puntos o más frente a la cuota. Las referencias sin precio aparecen en seguimiento. La cuota objetivo es el primer precio de dos decimales que supera el equilibrio, con un mínimo de 1,40.</p>'+
 '<p>Las barras van del partido más antiguo al más reciente. Verde indica acierto, coral indica fallo y gris indica falta de datos. Un porcentaje histórico no garantiza el próximo resultado.</p></details>';

function waitingList(jobs,now){
 const upcoming=[...jobs].sort((a,b)=>Number(!!b.result?.priced)-Number(!!a.result?.priced)||Date.parse(a.event.date)-Date.parse(b.event.date)).slice(0,3);
 return '<div class="vp-pending"><b>Próximos partidos · Sin estimación</b>'+upcoming.map(j=>{
  const e=j.eventData||j.event;
  const line=priceGroups(e,now).find(x=>!x.archive&&x.price>=1.4);
  const caption=line?line.label+' · '+line.book+' '+formatPrice(line.price):j.state==='done'?'Sin línea comparable':j.state==='running'?'Consultando historial':'En espera';
  return '<div><span>'+esc(sports[e.sport]+' · '+localTime(e.date)+' · '+e.teams.map(t=>t.name).join(' vs. '))+'</span><small>'+esc(caption)+'</small></div>';
 }).join('')+'</div>';
}

export function vipController(node,{fixtures,makeAnalysis,save,context,ticket,setDate}){
 let scan=null,latest,clock,timer,view,generation=0,filter={},page=6,modal=null;
 const cards=new Map(),saved=new Set();
 const $=sel=>view.querySelector(sel);
 function close(){
  generation++;scan?.close();scan=null;clearTimeout(timer);clearInterval(clock);
  timer=null;modal?.close();modal?.remove();modal=null;latest=null;cards.clear();
  node.classList.remove('vip-shell');node.setAttribute('aria-live','polite');
 }
 function explore(x){
  const dialog=modal=make('dialog','vp-dialog');
  dialog.setAttribute('aria-label','Análisis del pick');
  dialog.innerHTML='<div class="vp-dialogtop"><strong>'+esc(x.e.teams.map(t=>t.name).join(' vs. '))+'</strong>'+button('Cerrar','autofocus')+'</div><section></section><section></section>';
  document.body.append(dialog);
  const [chat,chart]=dialog.querySelectorAll('section');
  const e={...x.e,vipView:{...x.q}};
  e.addTicket=(r,q)=>{dialog.close();ticket(e,r,q)};
  const update=attachTrends(chart,e);
  attachChat(chat,e);
  update(e.analysisSeries,e.analysisPlayers);
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();if(dialog===modal)modal=null};
  dialog.showModal();
  e.askTrend({...x.q},'Analiza '+x.choice);
 }
 function card(x){
  const key=JSON.stringify([x.key,x.q.id,x.q.line,x.q.over,x.book?.book,x.v.price,x.tier]);
  const cached=cards.get(key);
  if(cached?.x===x)return cached.el;
  const el=make('article','vp-card vp-'+x.tier);
  el.innerHTML=cardText(x);
  const query=sel=>el.querySelector(sel);
  const note=query('[data-note]');
  const valid=()=>{
   if(!playable(x.e)){note.textContent='La previa de este partido terminó.';return false}
   if(!x.book)return true;
   const now=evaluateTrend(x.e,x.row,x.q).quote;
   if(Date.now()>=x.until||!now||now.archive||now.price!==x.v.price||now.book!==x.book.book){
    note.textContent='La cuota venció o cambió. Actualiza la jornada.';return false;
   }
   return true;
  };
  query('[data-ask]').onclick=()=>{if(valid())explore(x)};
  const slip=query('[data-slip]');
  if(slip)slip.onclick=()=>{if(valid())ticket(x.e,x.row,x.q)};
  const keep=query('[data-save]');
  if(keep){
   const done=()=>{keep.textContent='Guardado';keep.disabled=true};
   if(saved.has(key))done();
   keep.onclick=()=>{
    if(!valid())return;
    save({e:x.e,i:x.index,book:x.book.book,choice:x.choice,price:x.v.price,p:x.v.p,stamp:x.e.captureTime});
    saved.add(key);done();
   };
  }
  const more=query('.vp-context');
  if(more){
   let loading=false;
   more.ontoggle=()=>{
    if(!more.open||loading)return;
    loading=true;
    const holder=more.querySelector('div');holder.textContent='Consultando la ficha…';
    context(x.e,(html,brief)=>{holder.innerHTML=html;x.e.analysisBrief=brief}).catch(()=>{holder.textContent='La fuente de contexto no respondió.';loading=false});
   };
  }
  if(cached){
   for(const d of cached.el.querySelectorAll('details[open]'))el.querySelector('.'+d.className).open=true;
  }
  cards.set(key,{el,x});return el;
 }
 function paint(){
  timer=null;
  const state=latest;if(!state||!view?.isConnected)return;
  const now=Date.now(),scope=state.jobs.filter(j=>playable(j.event,now)&&(!filter.sport||j.event.sport===filter.sport));
  const names=[...new Set(scope.map(j=>j.event.league).filter(Boolean))].sort();
  const league=$('[data-league]');
  const pending=state.pending.some(s=>!filter.sport||s===filter.sport);
  if(filter.league&&pending&&!names.includes(filter.league))names.unshift(filter.league);
  const signature=JSON.stringify(names);
  if(league.dataset.options!==signature){
   league.dataset.options=signature;
   league.replaceChildren(new Option('Todas',''),...names.map(n=>new Option(n,n)));
   if(!names.includes(filter.league))filter.league='';
   league.value=filter.league;
  }
  const jobs=scope.filter(j=>!filter.league||filter.league===j.event.league);
  const count=jobs.length,done=jobs.filter(j=>j.state==='done').length;
  const prices=jobs.reduce((n,j)=>n+(j.result?.deadlines.filter(t=>t>now).length||0),0);
  const live=pending||jobs.some(j=>j.state==='running'||j.state==='waiting'&&state.busy);
  const status=$('.vp-status [role=status]');
  const message=(!count&&live?'Buscando partidos…':(live?'En curso':done<count?'Tanda terminada':'Revisión terminada')+' · '+done+' de '+count+(count===1?' revisado':' revisados'))+
   ' · '+prices+(prices===1?' precio reciente':' precios recientes');
  if(status.textContent!==message)status.textContent=message;
  const bar=$('progress');bar.hidden=!live;
  if(count){bar.max=count;bar.value=done}else bar.removeAttribute('value');
  $('.vp-detail>div').innerHTML=Object.entries(sports).map(([key,label])=>{
   const data=state.boards.get(key);
   const rows=state.jobs.filter(j=>j.event.sport===key&&playable(j.event,now));
   const msg=data?.error?'Cobertura parcial':!data?.done?'Consultando':'Consulta terminada';
   return '<p><b>'+label+'</b> · '+rows.length+' por iniciar · '+msg+'</p>'+(data?.coverage?'<small>'+esc(data.coverage)+'</small>':'');
  }).join('')+'<p>'+state.markets+' líneas evaluadas entre todos los deportes. '+state.failed+' consultas incompletas.</p>'+
   (state.jobs.some(j=>j.eventData?.regionalStatus==='unconfigured')?'<p>La conexión adicional con casas regionales no está configurada. Se usan los precios publicados por las demás fuentes.</p>':'');
  const selected=selectPicks(state.results,{...filter,limit:page+1,now});
  const list=$('.vp-list'),visible=selected.slice(0,page);
  const required=visible.map(card);
  for(const el of [...list.children])if(!required.includes(el))el.remove();
  required.forEach((el,i)=>{if(list.children[i]!==el)list.insertBefore(el,list.children[i]||null)});
  const total=visible.filter(r=>r.tier==='value').length;
  const title=$('.vp-sub span');
  title.textContent=total?total+' con valor':visible.length?'Sin valor confirmado':'';
  const empty=$('.vp-empty');
  const some=Object.values(filter).some(Boolean);
  const expired=jobs.some(j=>j.result?.deadlines.some(t=>t<=now));
  let info='';
  if(!visible.length){
   info=live?'Buscando antecedentes y líneas. Los resultados aparecerán a medida que lleguen.':
    !count?'No hay partidos por iniciar con hora confirmada para esta fecha y estos filtros.':
    filter.tier||filter.category?'Ninguna selección coincide con estos filtros.':
    prices?'Las cuotas disponibles no tienen suficientes datos comparables o no cumplen el mínimo de 1,40.':'Todavía faltan datos para proponer una línea.';
  }else if(!total&&!filter.tier){
   info=visible.some(r=>r.tier==='watch')?'Las líneas en seguimiento muestran qué cuota buscar. Aún falta confirmar el precio.':'Estas líneas requieren revisión. Ninguna supera el filtro de valor con los precios recibidos.';
  }
  if(expired)info+=' Hay precios vencidos. Pulsa Actualizar para consultarlos de nuevo.';
  const cleared=!visible.length&&some;
  empty.hidden=!info;
  const preview=!visible.length&&!filter.tier&&!filter.category&&jobs.length?waitingList(jobs,now):'';
  const markup=info?'<p>'+esc(info)+'</p>'+preview+(cleared?button('Quitar filtros','data-reset'):''):'';
  if(empty.innerHTML!==markup)empty.innerHTML=markup;
  $('[data-show]').hidden=selected.length<=page;
  $('[data-more]').hidden=!state.waiting||state.busy||!jobs.some(j=>j.state==='waiting');
  $('[data-more]').textContent='Analizar '+Math.min(24,state.waiting)+' partidos más';
  $('[data-tomorrow]').hidden=live||!!total;
  $('[data-retry]').hidden=live||!!total;
 }
 function open(date,keep=false){
  close();const gen=generation;
  node.setAttribute('aria-live','off');node.classList.add('vip-shell');
  view=make('div','vp-body');node.replaceChildren(view);
  const today=day(Date.now());
  if(!keep)filter={sport:'',category:'',tier:'',league:''};
  page=6;
  view.innerHTML=heading(date,today);
  for(const tab of view.querySelectorAll('[data-sport]'))tab.setAttribute('aria-pressed',String(tab.dataset.sport===filter.sport));
  for(const k of ['category','tier'])$('[data-'+k+']').value=filter[k];
  view.onclick=ev=>{
   const b=ev.target.closest('button');if(!b||gen!==generation)return;
   if(b.hasAttribute('data-day'))setDate(addDays(today,Number(b.dataset.day)));
   if(b.hasAttribute('data-tomorrow'))setDate(addDays(date,1));
   if(b.hasAttribute('data-retry'))open(date,true);
   if(b.hasAttribute('data-more'))scan.more();
   if(b.hasAttribute('data-show')){page+=6;paint()}
   if(b.hasAttribute('data-reset')){
    filter.category=filter.tier=filter.league='';
    for(const s of view.querySelectorAll('select'))s.value='';
   }
   if(b.hasAttribute('data-sport')||b.hasAttribute('data-reset')){
    filter.sport=b.dataset.sport||'';filter.league='';page=6;
    for(const t of view.querySelectorAll('[data-sport]'))t.setAttribute('aria-pressed',String(t.dataset.sport===filter.sport));
    $('[data-league]').value='';scan.prefer(filter.sport);paint();
   }
  };
  view.onchange=ev=>{
   if(ev.target.type==='date'){if(ev.target.value)setDate(ev.target.value);else ev.target.value=date;return}
   for(const k of ['category','tier','league'])if(ev.target.hasAttribute('data-'+k)){filter[k]=ev.target.value;page=6;paint()}
  };
  scan=createScan(date,{fixtures,analyse:makeAnalysis(),notify:state=>{
   if(gen!==generation)return;
   latest=state;
   if(!timer)timer=setTimeout(paint,90);
  }});
  if(filter.sport)scan.prefer(filter.sport);
  scan.start();
  clock=setInterval(()=>{if(!document.hidden&&latest){latest=scan.state();paint()}},5000);
 }
 return {open,close};
}
