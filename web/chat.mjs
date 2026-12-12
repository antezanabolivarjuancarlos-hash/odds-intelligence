import {parseMarket, observed} from './query.mjs';
import {publishedRows} from './house.mjs';
import {matchMarkets} from './desk-analysis.mjs';
import {historyMarkets,initialSelection,evaluateTrend,selectionText,sample,cleanName,decimal,escapeText as esc,dateOf} from './trend-data.mjs';

const norm=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const fmt=n=>decimal(n.toFixed(1));
const pct=n=>fmt(100*n)+' %';
const message=text=>({html:'<p>'+esc(text)+'</p>'});
const words=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince'];
const aliases=[
  ['pra',/\bpra\b|puntos.*rebotes.*asistencias/],['target',/(remate|disparo|tiro)s? (al (arco|marco)|a (la )?(puerta|porteria))/],
  ['corners',/corner|cornes|esquina/],['shots',/remates?|disparos?|tiros totales/],
  ['yellow',/amarilla/],['red',/rojas?/],['offsides',/fuera[s]? de juego|offsides?/],['fouls',/faltas/],
  ['both',/ambos (equipos )?(anotan|marcan)|btts/],['clean',/porteria a cero|valla invicta/],
  ['half',/primer(a)? (tiempo|parte|mitad)/],['second',/segund[ao] (parte|tiempo)/],
  ['margin',/handicap|margen de victoria/],['conceded',/(goles|puntos) (recibidos|en contra)/],
  ['firstSet',/primer set/],['setsWon',/sets? (ganados?|a favor)/],['setsLost',/sets? (cedidos?|perdidos?)/],
  ['gamesWon',/juegos? (ganados?|a favor)/],['gamesLost',/juegos? (cedidos?|perdidos?)/],
  ['sets',/\bsets?\b/],['games',/\bjuegos?\b|\bgames?\b/],['tieBreak',/tie[ -]?break/],
  ['aces',/\baces?\b/],['breaks',/\bbreaks?\b|quiebres/],['doubleFaults',/dobles faltas/],
  ['passYds',/yardas (de|por) pase/],['rushYds',/yardas (por|de) carrera|yardas terrestres/],
  ['recYds',/yardas (de|por) recepcion/],['totalYards',/yardas/],['rec',/recepciones/],
  ['oreb',/rebotes ofensivos/],['dreb',/rebotes defensivos/],['reb',/rebote/],['three',/triples?|3pm/],
  ['ast',/asistencia/],['blk',/tapones|bloqueos/],['stl',/robos/],['min',/minutos/],
  ['goals',/\bgol(es)?\b/],['points',/\bpuntos?\b|\bpts\b/],['draw',/\bempate\b/],
  ['win',/\b(gana|ganara|victoria|ganador)\b/]
];
const contains=(text,name)=>name&&(' '+text+' ').includes(' '+name+' ');
function people(text,items) {
  const full=items.filter(x=>contains(text,cleanName(x.name))||cleanName(x.short).length>=2&&contains(text,cleanName(x.short)));
  if(full.length)return full;
  const excluded=['real','club','city','united','sporting','athletic','inter','deportivo'];
  return items.filter(x=>cleanName(x.name).split(' ').some(w=>w.length>=4&&!excluded.includes(w)&&contains(text,w)));
}
export function findRow(t,e,rows,last){
  const plain=cleanName(t);
  const current=rows.find(r=>r.id===last?.id);
  const players=[...new Set(rows.map(r=>r.player).filter(Boolean))];
  const matches=people(plain,players);
  const teams=people(plain,e.teams);
  const total=/del partido|entre ambos|total del encuentro/.test(t);
  let key=aliases.find(([,re])=>re.test(t))?.[0];
  const exact=rows.filter(r=>contains(plain,cleanName(r.label))).sort((a,b)=>b.label.length-a.label.length)[0];
  if(exact&&(!key||exact.label.includes(' ')&&cleanName(exact.label).length>10))key=exact.key;
  if(e.sport==='tennis'&&/dobles faltas/.test(t))key='doubleFaults';
  if(matches.length>1&&!teams.length)throw Error('Hay varios jugadores con ese nombre. Escribe nombre y apellido.');
  const player=matches.length===1&&!total?matches[0]:null;
  const side=teams.length===1?e.teams.indexOf(teams[0]):-1;
  const follow=/^¿?(y\b|entonces|ahora|si |con |a |en |por que)|riesgo|valor|cuota|ultim|esa linea|esta linea|grafi|compar|rival|s[uú]be|baja|promedio|aciertos|frecuencia|fall[oó]|cumpli|menos de|mas de/.test(t);
  if(current&&!key&&!player&&side<0&&/^(?:y )?(?:el |la )?(?:rival|otro equipo|otra jugadora|otro jugador)$/.test(plain)){
    if(current.player)throw Error('Elige un jugador del otro equipo para comparar el mismo mercado.');
    return rows.find(r=>r.category===current.category&&r.key===current.key&&r.side===1-current.side);
  }
  if(!key&&!player&&side<0){
    if(current&&follow)return current;
    throw Error('Pregunta por un mercado del partido, por la forma reciente o por la recomendación final. También puedes seleccionar una gráfica y pedir «¿qué riesgo tiene?»');
  }
  if(!key)key=player?(current?.player?current.key:rows.find(r=>r.player===player)?.key):current?.key||'win';
  const contextual=side<0&&!total&&!player&&current&&(follow||!teams.length);
  if(key==='points'&&(player||contextual&&current.player))key='pts';
  if(e.sport==='football'&&player&&key==='rushingYards')key='rushYds';
  if(e.sport==='football'&&player&&key==='netPassingYards')key='passYds';
  if(key==='ast'&&e.sport==='soccer')key='assists';
  if(!player&&e.sport==='football'&&!(contextual&&current.player)){
    if(key==='rushYds')key='rushingYards';
    if(key==='passYds')key='netPassingYards';
  }
  const candidates=rows.filter(r=>r.key===key);
  if(player)return candidates.find(r=>r.player===player);
  if(contextual&&current.player){
    const other=candidates.find(r=>r.player===current.player);
    if(other)return other;
  }
  if(side>=0&&!total){
    return candidates.find(r=>r.side===side&&!r.player&&r.category!=='Partido')||
      candidates.find(r=>r.side===side&&r.category==='Partido');
  }
  if(contextual&&!total&&!teams.length){
    const other=candidates.find(r=>r.category===current.category&&r.subject===current.subject);
    if(other&&(!/\btotal(es)?\b/.test(t)||key==='shots'))return other;
  }
  const group=candidates.filter(r=>r.category==='Partido');
  if(group.length){
    if(!teams.length&&!total&&!follow&&['goals','points','corners','shots','target','yellow','red','fouls','offsides'].includes(key)){
      // Keep the existing team-name check for explicit questions about another fixture.
      try{const parsed=parseMarket(t,e);if(parsed.side>=0)return candidates.find(r=>r.side===parsed.side&&r.category==='Equipo')}
      catch(err){if(err.message.includes('equipo hablas'))throw err}
    }
    return group.find(r=>r.side===current?.side)||group[0];
  }
  const individuals=candidates.filter(r=>!r.player);
  if(individuals.length===1)return individuals[0];
  if(candidates.length)throw Error('Indica el equipo o el jugador que quieres analizar en este mercado.');
}

function parseSelection(t,e,row,last){
  const same=last?.id===row.id;
  const next=same?{...last}:initialSelection(e,row);
  const price=t.match(/(?:cuota\s*[:=]?|@)\s*(\d+(?:[.,]\d+)?)/);
  const window=t.match(/ultim[oa]s?\s+(5|10|cinco|diez)\b/);
  const setVenue=/como local|de local|en casa/.test(t)?'home':/de visita|como visitante|fuera de casa/.test(t)?'away':/todas las sedes/.test(t)?'all':null;
  if(window)next.size=['5','cinco'].includes(window[1])?5:10;
  if(setVenue&&row.logs.some(g=>g.home!=null))next.venue=setVenue;
  const clean=t.replace(price?.[0]||'','').replace(window?.[0]||'','')
    .replace(/\b3pm\b/g,'triples').replace(/\b76ers\b/g,'sixers')
    .replace(/\b[ar]?\d+\/10\b/g,'').replace(/\b[a-z]+\b/g,w=>words.includes(w)?String(words.indexOf(w)):w)
    .replace(/(\d+) y medi[oa]/g,'$1.5');
  const nums=clean.match(/[+-]?\d+(?:[.,]\d+)?/g)||[];
  const under=/\b(menos de|under|maximo|por debajo|menos que)\b|</.test(clean);
  const over=/\b(mas de|over|al menos|minimo|supera|superara|mas que)\b|>/.test(clean);
  if(under&&over)throw Error('Indica una sola dirección para la línea.');
  if(under||over)next.over=!under;
  if(nums.length>1)throw Error('Usa una línea a la vez. Para incluir el precio puedes escribir «cuota 1,85».');
  if(!row.binary&&nums.length){
    const number=Number(nums[0].replace(',','.'));
    if(!Number.isFinite(number)||Math.abs(number)>100000||!Number.isInteger(2*number))throw Error('Prueba una línea entera o con medio punto.');
    const signed=row.key==='margin'&&/handicap/.test(t);
    const strict=/\b(mas de|menos de|supera|superara|over|under|mas que|menos que)\b|[<>]/.test(clean);
    if(signed){next.over=true;next.line=-number}
    else if(/\blinea (?:de )?\d/.test(clean))next.line=number;
    else if(/(sube|baja) (?:en )?\d+ (punto|gol|unidad|juego)/.test(clean)){
      next.line+=(/sube/.test(clean)?1:-1)*number;
    }else{
      if(!under&&!over&&(!same||/alcanza|llega|hace|\d\+/.test(clean)))next.over=true;
      const diff=next.over?1:-1;
      next.line=Number.isInteger(number)?number+diff*(strict ? .5 : -.5):number;
    }
  }else if(!row.binary&&/\b(sube|baja)\b/.test(clean))next.line+=/sube/.test(clean)?1:-1;
  if(row.binary&&/\bno\b/.test(t))next.over=false;
  if(row.binary&&/\bsi\b/.test(t)&&!/\bsi (sube|baja)\b/.test(t))next.over=true;
  if(next.line<0&&row.key!=='margin')throw Error('Para este mercado necesitas una línea de cero o mayor.');
  if(!same||last.line!==next.line||last.over!==next.over)delete next.price;
  if(price){
    next.price=Number(price[1].replace(',','.'));
    if(!(next.price>1&&Number.isFinite(next.price)))throw Error('La cuota decimal debe ser mayor que 1.');
  }
  return next;
}

function priceArgument(e,row,q,stats){
  const published=stats.quote,price=q.price||(!published?.archive&&published?.price);
  const source=q.price?'Cuota que indicaste · '+price.toFixed(2):published?
    (published.archive?'Archivo · ':'')+published.book+' · '+published.price.toFixed(2):'';
  const pre=e.state==='pre'&&Date.parse(e.date)>Date.now();
  const observedValue=observed(e,{...q,side:row.category==='Partido'?-1:row.side,key:row.key});
  if(!pre)return !row.player&&observedValue!=null?'Resultado del encuentro · '+observedValue+' en esta selección.':'El historial se limita a los partidos previos al encuentro.';
  if(row.player?.flag)return 'Disponibilidad en duda · '+row.player.flag+'. Revisa el parte antes de valorar la línea.';
  if(!price){
    const near=stats.offers.filter(o=>!o.archive&&o.over===q.over).sort((a,b)=>Math.abs(a.line-q.line)-Math.abs(b.line-q.line))[0];
    return (source?source+'. ':'')+'Valor pendiente. Falta una cuota vigente para esta línea y este lado.'+
      (near?' '+near.book+' tiene '+selectionText(row,near)+' a '+near.price.toFixed(2)+'. Es otra línea.':'');
  }
  if(Number.isInteger(q.line)||stats.own.pushes||row.key==='win'&&e.sport==='football')return source+'. Para valorar el precio hace falta confirmar cómo se liquidan los empates.';
  const intro=source+'. Necesitas superar '+pct(1/price)+' para cubrir el precio. ';
  if(price<1.4)return intro+'Está por debajo del mínimo de 1,40.';
  const samples=row.player||!row.compare.length&&row.category==='Tenista'?[row.logs]:[row.logs,row.compare];
  const opposite={home:'away',away:'home',all:'all'}[q.venue];
  const data=samples.map((g,i)=>sample(g,i?{...q,venue:opposite}:q));
  if(data.some(x=>x.n<8))return intro+'La muestra es demasiado corta para atribuir valor.';
  const rates=data.map(x=>(x.hits+1)/(x.n+2));
  const last=data.map(x=>sample(x.known,{...q,size:5,venue:'all'})).map(x=>(x.hits+1)/(x.n+2));
  const stress=Math.max(.01,Math.min(...rates,...last)-.05);
  const mean=rates.reduce((a,b)=>a+b,0)/rates.length;
  const verdict=price>3||Math.abs(mean-1/price)>=.25?'La diferencia con el mercado requiere revisión.':
    stress*price>=1.03?'Hay valor estimado bajo este criterio.':'El precio no supera el filtro de valor.';
  return intro+verdict+' La menor frecuencia suavizada de las muestras y sus cinco registros recientes, con cinco puntos de descuento, queda en '+pct(stress)+'.';
}
function trendAnswer(e,row,q){
  const stats=evaluateTrend(e,row,q),{own,rival,direct}=stats;
  const subject=row.category==='Partido'?'Partidos de '+row.subject:row.subject;
  if(!own.n)return message('No hay registros medidos para esa selección. Prueba otra sede o una muestra más amplia.');
  const venue={home:' como local',away:' de visita',all:''}[q.venue];
  const recent=sample(row.logs,{...q,size:5});
  const result=own.hits+'/'+own.n+' ('+pct(own.hits/own.n)+')'+venue+
    (own.pushes?' · '+own.pushes+' en la línea':'')+(row.binary?'':'. Media de '+fmt(own.mean))+
    (own.n>recent.n?'. En los últimos '+recent.rows.length+' se cumplió en '+recent.hits+'/'+recent.n:'')+'.';
  const evidence=[];
  if(rival.n){
    const rivalName=e.teams[1-row.side].name;
    const comparison=row.category==='Partido'?'En los partidos de '+rivalName:row.key==='win'?'Derrotas de '+rivalName:
      ['clean','conceded','setsLost','gamesLost'].includes(row.key)?'Producción de '+rivalName:'Lo que permitió '+rivalName;
    evidence.push(comparison+' · '+rival.hits+'/'+rival.n+(row.binary?'':', media de '+fmt(rival.mean))+'.');
  }
  if(direct)evidence.push('En el cruce del '+dateOf(direct)+' ante '+direct.rival+' registró '+(row.binary?(direct.value?'sí':'no'):fmt(direct.value))+(direct.min?' en '+fmt(direct.min)+' minutos':'')+'.');
  const minutes=own.known.filter(g=>Number.isFinite(g.min));
  if(minutes.length)evidence.push('Promedió '+fmt(minutes.reduce((s,g)=>s+g.min,0)/minutes.length)+' minutos en '+minutes.length+' apariciones.');
  const miss=own.known.find(g=>g.result==='miss');
  if(miss)evidence.push('Último fallo · '+dateOf(miss)+' ante '+miss.rival+(row.binary?'':', con '+fmt(miss.value))+'.');
  if(!row.binary){
    const next={...q,line:q.line+(q.over?1:-1)};
    if(next.line>=0||row.key==='margin')evidence.push('Si exiges '+selectionText(row,next)+', se cumple en '+sample(row.logs,next).hits+'/'+own.n+'.');
  }
  if(own.missing)evidence.push('Se excluyeron '+own.missing+' partidos sin registro de esta métrica.');
  const price=priceArgument(e,row,q,stats);
  return {q,html:'<h4>'+esc(subject)+' · '+esc(selectionText(row,q))+'</h4><p><b>'+esc(result)+'</b></p><p>'+esc(evidence.join(' '))+'</p><p>'+esc(price)+'</p>'};
}
function recommended(t,e,groups){
  if(e.sport==='tennis'||e.state!=='pre'){
    return message('Las recomendaciones de valor necesitan una cuota previa comparable. Puedo analizar el gráfico y contrastar la línea con el historial.');
  }
  const max=Number(t.match(/\b([123])\s*(?:picks?|recomendaciones|pronosticos)/)?.[1]||3);
  const markets=matchMarkets(e,groups,e.analysisPlayers||[]);
  const first=markets[0],qualify=markets.filter(x=>x.eligible).slice(0,max);
  if(!qualify.length){
    const detail=first?' '+first.label+' está en observación en '+first.book+' a cuota '+first.price.toFixed(2)+'. '+first.why:' Falta una cuota vigente con suficientes antecedentes comparables.';
    return message('Ninguna línea supera los filtros de valor.'+detail);
  }
  return {html:qualify.map(r=>'<h4>'+esc(r.label)+'</h4><p>'+esc(r.book)+' · '+r.price.toFixed(2)+'</p><p>'+esc(r.why)+'</p>').join('')};
}
export function respond(text,e,last){
  const t=norm(text.trim()),groups=e.analysisSeries||[[],[]],brief=e.analysisBrief;
  const rows=e.trendRows||historyMarkets(e,e.tennisHistory||groups,e.analysisPlayers||[]);
  if(/arbitr|referi|juez/.test(t))return message([e.assignment?.ref||brief?.refs?.join(', ')||e.previewInfo?.ref||'La designación aún no aparece en las fuentes de este partido.',e.assignment?.source||brief?.refSource].filter(Boolean).join(' · '));
  if(/lesion|bajas|alineaci|titular/.test(t)){
    const injuries=(brief?.injuries||[]).map(x=>x.name+' · '+x.status);
    const starters=(brief?.teams||[]).map(x=>x.starters?.length?x.name+' · '+x.starters.join(', '):'').filter(Boolean);
    return message([injuries.join('. ')||'Sin parte de lesiones confirmado en esta ficha.',...starters].join(' '));
  }
  if(/recomendacion final|recomiend|picks?\b|pronostico|mejores? (opciones|mercados)|alto valor/.test(t)&&!aliases.some(([,re])=>re.test(t))){
    if(e.sport==='tennis'){
      const report=respond('Forma reciente',e);
      return {html:report.html+'<p>Selecciona una línea de juegos o sets en Tendencias para contrastarla con ambos historiales.</p>'};
    }
    return recommended(t,e,groups);
  }
  if(/cuotas|casas|lineas disponibles/.test(t)&&!/[0-9]/.test(t)){
    const fresh=Date.now()-Date.parse(e.captureTime)<120000&&e.state==='pre'&&Date.parse(e.date)>Date.now();
    const prices=publishedRows(e).filter(r=>(r.archive||fresh)&&(!e.selectedBook||r.book===e.selectedBook));
    if(!prices.length)return message('Faltan precios publicados para este encuentro.');
    return {html:prices.slice(0,12).map(r=>'<p>'+esc(r.label)+' · '+esc(r.book)+' '+r.price.toFixed(2)+(r.archive?' (archivo)':'')+'</p>').join('')};
  }
  if(/forma reciente|como llegan|ultimos partidos|historial|racha/.test(t)&&!aliases.some(([,re])=>re.test(t))){
    const history=e.tennisHistory||groups;
    return {html:history.map((games,i)=>{
      const recent=games.slice(0,5);
      const wins=recent.filter(x=>x.won??(x.a>x.b)).length;
      const logs=recent.map(x=>x.rival+' '+(x.score??(x.a+'–'+x.b)));
      return '<p><b>'+esc(e.teams[i].name)+'</b> · '+(logs.length?wins+'/'+logs.length+' victorias. '+esc(logs.join(' · ')):'Sin historial disponible.')+'</p>';
    }).join('')};
  }
  if(!rows.length)return message(e.trendRows?'Faltan antecedentes para este partido. Puedes preguntar por las cuotas o el árbitro.':'Se están consultando los antecedentes del partido.');
  try{
    const prior=last||e.trendSelection;
    const row=findRow(t,e,rows,prior);
    if(!row)return message('Faltan registros de ese mercado para el jugador o equipo elegido. Consulta las opciones disponibles en Tendencias.');
    const previous=rows.find(r=>r.id===prior?.id);
    const useLine=previous&&previous.side!==row.side&&previous.key===row.key&&previous.category===row.category&&
      /^(?:¿?y |el rival|la rival|el otro equipo)/.test(t);
    const selection=useLine?{...prior,id:row.id,price:undefined}:prior;
    return trendAnswer(e,row,parseSelection(t,e,row,selection));
  }catch(error){return message(error.message)}
}

export function attachChat(node,e){
  node.className='chat';node.id='match-chat';
  node.innerHTML='<div class="chat-head"><h3>Pregunta al analista</h3><span>Datos de este encuentro</span></div>'+
    '<div class="chatlog" role="log" aria-live="polite"></div>'+
    '<div class="chat-shortcuts"></div><form><input required maxlength="400" aria-label="Pregunta sobre el partido" placeholder="¿Qué cambia si sube la línea?"><button>Enviar</button></form>';
  let last;
  const log=node.querySelector('.chatlog'),input=node.querySelector('input'),shortcuts=node.querySelector('.chat-shortcuts');
  function ask(text,explicit){
    const answer=respond(text,e,explicit||last);
    last=answer.q||last;
    const item=document.createElement('article');
    item.innerHTML='<div class="asked">'+esc(text)+'</div>'+answer.html;
    if(answer.q){
      const view=document.createElement('button');
      view.type='button';view.textContent='Ver en la gráfica';
      view.onclick=()=>e.showTrend?.({...answer.q,price:undefined});
      item.append(view);
    }
    log.append(item);
    while(log.children.length>12)log.firstChild.remove();
    log.scrollTop=item.offsetTop-log.firstElementChild.offsetTop;
    suggestions();
  }
  function suggestions(){
    const prompts=['Analiza la gráfica','Forma reciente'];
    if(last){
      prompts.push('¿Y en los últimos '+(last.size===5?'10':'5')+'?');
      if(!e.trendRows?.find(r=>r.id===last.id)?.binary)prompts.push('¿Y si sube la línea?');
    }
    if(e.sport==='soccer')prompts.push('Árbitro');
    if(e.sport!=='tennis'&&e.state==='pre')prompts.push('Recomendación final');
    shortcuts.replaceChildren(...prompts.map(text=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=text;b.onclick=()=>ask(text,text==='Analiza la gráfica'?e.trendSelection:null);
      return b;
    }));
  }
  suggestions();
  node.querySelector('form').onsubmit=ev=>{
    ev.preventDefault();
    const question=input.value.trim();
    if(!question)return;
    ask(question,/grafic/.test(norm(question))?e.trendSelection:null);
    input.value='';
  };
  e.askTrend=selection=>{
    ask('Analiza la gráfica',selection);
    node.scrollIntoView({block:'start',behavior:'smooth'});
  };
}
