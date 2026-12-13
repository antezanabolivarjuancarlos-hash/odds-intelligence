import {parseMarket, observed} from './query.mjs';
import {numbers,opportunities} from './analyst.mjs';
import {evidence as estimate} from './line-evidence.mjs';
import {classify,contextAnswer,modelState,installModel,planQuestion} from './match-assistant.mjs';
import {historyMarkets,initialSelection,selectionText,sample,cleanName,decimal,escapeText as esc,dateOf} from './trend-data.mjs';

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
  ['goals',/\bgol(es)?\b/],['points',/\bpuntos?\b|\bpts\b/],['unbeaten',/gana o empata|no pierde|doble oportunidad/],['draw',/\bempate\b/],
  ['win',/\b(gana|ganara|ganar|victoria|ganador|ganase|triunfo|venza)\b/]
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
  const price=t.match(/(?:cuota(?:\s+(?:de|a|es|sube a|baja a))?\s*[:=]?|me pagan|paga(?:n)?(?: a)?|@)\s*(\d+(?:[.,]\d+)?)/)||
    (/\d[.,]\d.*\sa\s+\d+[.,]\d{2,3}\s*\??$/.test(t)&&t.match(/\sa\s+(\d+[.,]\d{2,3})\s*\??$/))||
    (same&&t.match(/^(?:¿?y\s+)?(?:si\s+)?(?:(?:sube|baja|pasa|queda)\s+)?(?:a|en)\s+(\d+[.,]\d{2,3})\s*\??$/));
  const window=t.match(/ultim[oa]s?\s+(5|10|cinco|diez)\b/);
  const setVenue=/de visita|como visitante|fuera de casa/.test(t)?'away':/como local|de local|en casa/.test(t)?'home':/todas las sedes/.test(t)?'all':null;
  if(window)next.size=['5','cinco'].includes(window[1])?5:10;
  if(setVenue&&setVenue!=='all'&&!row.logs.some(g=>g.home!=null))throw Error('Esta serie no incluye el dato de local o visitante.');
  if(setVenue)next.venue=setVenue;
  const clean=t.replace(price?.[0]||'','').replace(window?.[0]||'','')
    .replace(/\b3pm\b/g,'triples').replace(/\b76ers\b/g,'sixers')
    .replace(/\b[ar]?\d+\/10\b/g,'').replace(/\b[a-z]+\b/g,w=>words.includes(w)?String(words.indexOf(w)):w)
    .replace(/(\d+) y medi[oa]/g,'$1.5');
  const nums=clean.match(/[+-]?\d+(?:[.,]\d+)?/g)||[];
  const under=/\b(menos de|under|maximo|por debajo|menos que)\b|</.test(clean);
  const over=/\b(mas de|over|al menos|minimo|supera|superara|mas que)\b|>/.test(clean);
  if(under&&over)throw Error('Indica una sola dirección para la línea.');
  if(under||over)next.over=!under;
  if(row.binary&&nums.length)throw Error('Este mercado se evalúa por resultado. Indica la cuota con la palabra «cuota» o elige una estadística con línea.');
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

function trendAnswer(e,row,q){
  const data=estimate(e,row,q),{own,rival,direct}=data.stats;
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
  const value= numbers(e,row,q,data);
  const current=observed(e,{...q,side:row.category==='Partido'?-1:row.side,key:row.key});
  if(!row.player&&e.state!=='pre'&&current!=null)evidence.unshift('Registro del encuentro actual · '+current+'.');
  const market=row.binary||row.key==='margin'?'':' · '+(q.over?'Más':'Menos')+' de '+decimal(q.line);
  return {q,html:'<h4>'+esc(subject)+' · '+esc(selectionText(row,q)+market)+'</h4><p><b>'+esc(result)+'</b></p><p>'+esc(evidence.join(' '))+'</p>'+value};
}
function teamText(t,e){
 return t.replace(/\b(?:equipo local|el local)\b/g,()=>norm(e.teams[0].name))
 .replace(/\b(?:equipo visitante|el visitante)\b/g,()=>norm(e.teams[1].name))
 .replace(/\b(?:barca|barsa)\b/g,e.teams.some(x=>/barcelona/i.test(x.name))?'barcelona':'barca')
 .replace(/\b(?:saques?|tiros?) de esquina\b/g,'corners')
 .replace(/\b(?:superior a|por encima de|mayor (?:a|que))\b/g,'mas de')
 .replace(/\b(?:inferior a|por debajo de|menor (?:a|que))\b/g,'menos de')
 .replace(/(?<!al )\b(?:mas|menos) (?=\d)/g,m=>m.trim()+' de ')
 .replace(/\b(?:disparos|tiros|remates) al arco\b/g,'remates a puerta');
}
export function respond(text,e,last,plan=null){
 const t=teamText(norm(text.trim()),e),groups=e.analysisSeries||[[],[]];
 const rows=e.trendRows||historyMarkets(e,e.tennisHistory||groups,e.analysisPlayers||[]);
 const teams=people(cleanName(t),e.teams),side=teams.length===1?e.teams.indexOf(teams[0]):-1;
 const prior=last||e.trendSelection;
 const byName=rows.some(r=>r.player&&people(cleanName(t),[r.player]).length);
 const specific=aliases.some(([,re])=>re.test(t))||byName||rows.some(r=>contains(cleanName(t),cleanName(r.label)));
 const stripped=e.teams.reduce((s,team)=>s.replace(norm(team.name),' '),t);
 const follow=!!prior&&/cuota (?:sube|baja|pasa|esta)|^(?:¿?y\b|¿?si\b|¿?a\s+\d)|cuota\s*(?:de|a|es|:)?\s*\d|@|riesgo|argument|grafica|esa (?:linea|opcion)|por que|si sube|si baja|me pagan/.test(t);
 let intent=classify(stripped);
 if(/arbitr|referi|juez central|quien pita/.test(t))intent='referee';
 else if(/clasificar|clasificacion de la liga|puesto en la tabla|que se juega/.test(t))intent='stakes';
 else if(/lesion|bajas\b|alineaci|titular|sancionad/.test(t))intent='lineup';
 else if(/desajustes?|error(?:es)? (?:de|en)|inflada|mal puest|anomali/.test(t))intent='gap';
 else if(/cara a cara|h2h|enfrentamientos? directos?|entre si/.test(t))intent='heads';
 else if(/quien (?:gana|ganara|es (?:el )?favorito)|cual (?:ganara|gana)/.test(t)&&side<0)intent='winner';
 else if(/recomendacion|recomiend|picks?\b|pronostico|mejores? (opciones|mercados)|alto valor/.test(t)&&!specific&&!follow)intent='picks';
 else if(/(?:cuotas|casas|lineas disponibles|mejor cuota)/.test(t)&&!specific&&!follow)intent='price';
 else if(!specific&&!follow&&/forma reciente|como llegan|ultimos partidos|historial|racha/.test(t))intent='form';
 else if(plan&&['unknown','market'].includes(intent))intent=plan.intent;
 if(intent==='winner'){
  const compare=contextAnswer('compare',t,e,side);
  if(!rows.length)return compare;
  const analysis=rows.filter(r=>r.key==='win'&&!r.player).map(r=>trendAnswer(e,r,{id:r.id,line:.5,over:true,size:10,venue:'all'}));
  return {html:compare.html+analysis.map(r=>r.html).join('')+paragraphNote('Las estimaciones históricas de cada lado se calculan por separado. En fútbol existe también el empate.')};
 }
 const direct=/arbitr|lesion|alineaci|bajas\b|clima|lluvia|estadio|desajuste|error|entre si|clasificar|puesto en la tabla/.test(t);
 if(['referee','lineup','weather','stakes','venue','heads','gap'].includes(intent)&&((!follow&&!specific)||direct))return contextAnswer(intent,t,e,side);
 if(!specific&&!follow){
  if(intent==='picks')return opportunities(e,rows,t,side,trendAnswer);
  const context=contextAnswer(intent,t,e,side);
  if(context)return context;
 }
 if(!rows.length)return message(e.trendRows?'Faltan antecedentes para este partido. Puedes preguntar por las cuotas o el árbitro.':'Se están consultando los antecedentes del partido.');
 try{
  const previous=rows.find(r=>r.id===prior?.id);
  const explicitTeam=/\b(?:el equipo|este equipo)\b/.test(t);
  if(explicitTeam&&side===-1&&!previous)throw Error('Indica el equipo que quieres analizar.');
  if(/(tarjetas|cartulinas)/.test(t)&&!/(amarilla|roja)/.test(t))throw Error('¿Amarillas o rojas? Las reglas para sumar tarjetas varían según la casa.');
  if(!specific&&!follow&&intent==='unknown'&&side>=0&&!/gana|vence|ganar/.test(t))return contextAnswer('preview',t,e,side);
  const named=t.match(/^(?:¿?(?:el |la )?)?([\p{L}]+(?:\s+[\p{L}]+){0,2})\s+(?:hace|hara|saca|sacara|marca|anota|anotara|consigue|logra|promedia|lanza|supera|llega a)\b/u)?.[1];
  if(named&&side<0&&!byName&&!/^(?:que|quien|cuanto|cuanta|cual|como|probabilidad|equipo|partido|total|local|visitante|rival|el rival|el equipo|si|y|se)\b/.test(named))throw Error('No identifico a ese equipo o jugador en la ficha. Comprueba el nombre antes de valorar el mercado.');
  let row;
  if(!specific&&previous&&(intent==='risk'||follow)&&side<0&&!/rival|otro equipo|otra jugadora/.test(t))row=previous;
  if(!row&&!specific&&plan?.intent==='market'&&plan.key&&!/\d/.test(t)){
   const i=side>=0?side:plan.subject==='primero'?0:plan.subject==='segundo'?1:-1;
   row=rows.find(r=>r.key===plan.key&&!r.player&&(i<0?r.category==='Partido':r.side===i&&r.category!=='Partido'));
  }
  const compare=/compara|(?:quien|que equipo|cual de los dos) (?:tiene|hace|saca|consigue|genera|promedia|marca|recibe) (?:mas|menos)/.test(t);
  if(!row)row=findRow(compare?t+' del partido':t,e,rows,follow||!specific?prior:last);
  if(!row)return message('Faltan registros de ese mercado para el jugador o equipo elegido. Consulta las opciones disponibles en Tendencias.');
  const sameMarket=previous&&previous.key===row.key&&previous.category===row.category;
  const selection=sameMarket&&previous.side!==row.side&&/^(?:¿?y |el rival|la rival|el otro equipo)/.test(t)?{...prior,id:row.id,price:undefined}:prior;
  const q=parseSelection(t,e,row,selection);
  if(compare&&!row.player){
   const pair=rows.filter(r=>!r.player&&r.key===row.key&&r.category!=='Partido');
   if(pair.length===2){
    const logs=pair.map(r=>sample(r.logs,q));
    if(!row.binary&&!/\d/.test(t)&&logs.every(x=>x.n)){
     const higher=logs[0].mean>logs[1].mean?0:1;
     const diff=Math.abs(logs[0].mean-logs[1].mean);
     return message(pair.map((r,i)=>r.subject+' promedia '+fmt(logs[i].mean)+' en '+logs[i].n+' partidos').join('. ')+'. '+(diff?pair[higher].subject+' supera al rival en '+fmt(diff)+' por partido en '+pair[0].label.toLowerCase()+'.':'Las medias coinciden.'));
    }
    return {html:pair.map(r=>trendAnswer(e,r,{...q,id:r.id,price:undefined}).html).join('')};
   }
  }
  const answer=trendAnswer(e,row,q);
  if(/riesgo|fallar|por que|argument|punto debil|en contra/.test(t)&&answer.q){
   const data=estimate(e,row,q),recent=data.recents[0],own=data.stats.own,rival=data.stats.rival;
   const risk=[];
   if(rival.n&&Math.abs(own.hits/own.n-rival.hits/rival.n)>.2)risk.push('La señal más débil es la discrepancia entre ambos historiales. Se separan por '+fmt(100*Math.abs(own.hits/own.n-rival.hits/rival.n))+' puntos porcentuales.');
   if(recent.n&&recent.hits/recent.n<own.hits/own.n)risk.push('En la ventana reciente bajó la frecuencia de cumplimiento a '+pct(recent.hits/recent.n)+'.');
   if(row.player)risk.push('Los minutos y el rol del jugador pueden cambiar. Solo cuentan apariciones con estadísticas.');
   if(!risk.length)risk.push('Con '+own.n+' observaciones, cambiar un acierto por un fallo mueve la frecuencia en '+fmt(100/own.n)+' puntos. La muestra no controla el nivel de todos los rivales.');
   answer.html=paragraphNote(risk.join(' '))+answer.html;
  }
  return answer;
 }catch(error){return message(error.message)}
}
const paragraphNote=text=>'<p>'+esc(text)+'</p>';
const conversations=new Map();
export function attachChat(node,e){
 node.className='chat';node.id='match-chat';
 const names=e.teams.map(t=>t.name),key=[e.sport,e.id,e.date,...names].join('|');
 const store=conversations.get(key)||{items:[],last:null};
 if(conversations.size>=12&&!conversations.has(key))conversations.delete(conversations.keys().next().value);
 conversations.set(key,store);
 node.innerHTML='<div class="chat-head"><h3>Chat del partido</h3><button type="button" data-clear>Limpiar chat</button></div>'+
  '<p class="jc-about">'+esc(names.join(' · '))+'</p><small data-model>Asistente estadístico local</small><button type="button" data-install hidden>Descargar IA del navegador</button>'+
  '<div class="chatlog" role="log" aria-live="polite"></div><div class="chat-shortcuts"></div><form><input required maxlength="400" autocomplete="off" aria-label="Pregunta sobre el partido" placeholder="Pregunta por un equipo, línea o jugador"><button>Enviar</button></form>'+
  '<small data-reply role="status"></small><details><summary>Cómo funciona el chat</summary><p>Interpreta preguntas deportivas con un clasificador local y, cuando está disponible, con el modelo de idioma del navegador. Los cálculos usan la ficha del partido. Los datos de una conversación anterior conservan la hora de consulta. Tus preguntas se mantienen en esta pestaña.</p></details>';
 const log=node.querySelector('.chatlog'),input=node.querySelector('input'),shortcuts=node.querySelector('.chat-shortcuts');
 const notice=node.querySelector('[data-reply]'),install=node.querySelector('[data-install]'),info=node.querySelector('[data-model]');
 let model=false,job=null;
 const updateModel=state=>{
  model=state==='available';
  install.hidden=!['downloadable','downloading'].includes(state);
  info.textContent=model?'IA del navegador y cálculo local':install.hidden?'Análisis local · Pregunta libre sobre esta ficha':'Análisis local · El modelo opcional requiere una descarga grande en el dispositivo.';
 };
 modelState().then(updateModel);
 install.onclick=async()=>{
  install.disabled=true;
  try{
   await installModel(AbortSignal.timeout(300000),n=>{info.textContent='Descargando modelo local · '+n+' %'});
   updateModel(await modelState());
  }catch{info.textContent='Sigue disponible el asistente estadístico local.'}
  finally{install.disabled=false}
 };
 function action(parent,label,fn){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);
 }
 function display({text,answer,time}){
  const item=document.createElement('article');
  item.innerHTML='<div class="asked">'+esc(text)+'</div>'+answer.html+'<small class="jc-clock">Consulta · '+esc(new Date(time).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'}))+' en Bolivia</small>';
  if(answer.q){
   action(item,'Ver en la gráfica',()=>e.showTrend?.({...answer.q,price:undefined}));
   if(e.state==='pre'&&!answer.q.price)action(item,'Añadir al boleto',()=>{
    const r=e.trendRows?.find(r=>r.id===answer.q.id);
    if(r&&Date.parse(e.date)>Date.now())e.addTicket(r,answer.q);
    else notice.textContent='Vuelve a consultar la línea antes de añadirla.';
   });
   for(const [i,q] of (answer.alternatives||[]).entries())action(item,'Explicar opción '+(i+2),()=>ask('Explícame la opción '+(i+2),q));
  }
  log.append(item);
  while(log.children.length>12)log.firstChild.remove();
  log.scrollTop=item.offsetTop-log.firstElementChild.offsetTop;
 }
 function suggestions(){
  const prompts=['Recomendación final','Comparar equipos','¿Hay errores de cuota?','Analiza la gráfica'];
  if(e.sport==='tennis')prompts[1]='¿Quién llega mejor?';
  if(store.last)prompts.push('¿Por qué podría fallar?','¿Y en los últimos '+(store.last.size===5?'10':'5')+'?');
  else prompts.push('¿Cómo viene '+names[0]+'?');
  shortcuts.replaceChildren();
  for(const p of prompts)action(shortcuts,p,()=>ask(p,p==='Analiza la gráfica'?e.trendSelection:null));
 }
 async function ask(text,explicit){
  job?.abort();
  const task=job=new AbortController();
  notice.textContent='';
  const prior=explicit||store.last;
  let plan;
  if(model&&!explicit){
   notice.textContent='Interpretando tu pregunta en el dispositivo…';
   const timer=setTimeout(()=>task.abort(),7000);
   try{plan=await planQuestion(text,e,prior,task.signal)}catch{}finally{clearTimeout(timer)}
   if(task!==job||!node.isConnected)return;
   notice.textContent='';
  }
  const r=explicit&&e.trendRows?.find(r=>r.id===explicit.id);
  const answer=r?trendAnswer(e,r,explicit):respond(text,e,prior,plan);
  if(answer.q)store.last=answer.q;
  const item={text,answer,time:Date.now()};
  store.items.push(item);
  if(store.items.length>12)store.items.shift();
  display(item);suggestions();
 }
 node.querySelector('[data-clear]').onclick=()=>{
  job?.abort();job=null;store.items=[];store.last=null;log.replaceChildren();notice.textContent='';input.value='';suggestions();input.focus();
 };
 for(const item of store.items)display(item);
 suggestions();
 node.querySelector('form').onsubmit=ev=>{
  ev.preventDefault();const text=input.value.trim();
  if(!text)return;
  ask(text,/grafic/.test(norm(text))?e.trendSelection:null);input.value='';
 };
 e.askTrend=(selection,title)=>{
  ask(title||'Analiza la gráfica',selection);
  node.scrollIntoView({block:'start',behavior:'smooth'});
 };
}
