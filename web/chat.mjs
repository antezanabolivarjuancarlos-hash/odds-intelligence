import {copyAnalysis,marketPicker,promptMarkup,topic} from './chat-controls.mjs';
import {dialogue,optionQueries} from './dialogue.mjs';
import {logDetails} from './chat-insights.mjs';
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
  ['corners',/corner|cornes|esquina/],['shots',/remates?|disparos?|tiros(?: totales)?\b/],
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
  if(current?.player&&contextual&&key!=='win'&&key!=='draw'&&!candidates.some(r=>r.player===current.player)){
    throw Error('No encontré esa estadística para '+current.player.name+'. Si buscas el total, escribe «del partido».');
  }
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
    (same&&t.match(/^¿?(?:y\s+)?(?:si\s+)?(?:(?:sube|baja|subo|bajo|pasa|queda)\s+)?(?:a|en)\s+(\d+[.,](?:\d{2,3}|[1-46-9]))\s*\??$/));
  const window=t.match(/ultim[oa]s?\s+(5|10|cinco|diez)\b/);
  const setVenue=/de visita|como visitante|fuera de casa|de visitante|en cancha ajena/.test(t)?'away':/como local|de local|en casa|en su cancha/.test(t)?'home':/todas las sedes/.test(t)?'all':null;
  if(window)next.size=['5','cinco'].includes(window[1])?5:10;
  if(setVenue&&setVenue!=='all'&&!row.logs.some(g=>g.home!=null))throw Error('Esta serie no incluye el dato de local o visitante.');
  if(setVenue)next.venue=setVenue;
  const clean=t.replace(price?.[0]||'','').replace(window?.[0]||'','')
    .replace(/\b3pm\b/g,'triples').replace(/\b76ers\b/g,'sixers')
    .replace(/\b[ar]?\d+\/10\b/g,'').replace(/\b[a-z]+\b/g,w=>words.includes(w)?String(words.indexOf(w)):w)
    .replace(/(\d+) y medi[oa]/g,'$1.5');
  const nums=clean.match(/[+-]?\d+(?:[.,]\d+)?/g)||[];
  const under=/\b(menos de|under|maximo|por debajo|menos que|a lo sumo|o menos)\b|[<≤]/.test(clean);
  const over=/\b(mas de|over|al menos|minimo|supera|superara|mas que|o mas)\b|[>≥]|\d\+/.test(clean);
  if(under&&over)throw Error('Indica una sola dirección para la línea.');
  if(under||over)next.over=!under;
  else if(row.key!=='margin'&&/\+\s*\d/.test(clean))next.over=true;
  if(row.binary&&nums.length)throw Error('Este mercado se evalúa por resultado. Indica la cuota con la palabra «cuota» o elige una estadística con línea.');
  if(nums.length>1)throw Error('Usa una línea a la vez. Para incluir el precio puedes escribir «cuota 1,85».');
  if(!row.binary&&nums.length){
    const number=Number(nums[0].replace(',','.'));
    if(!Number.isFinite(number)||Math.abs(number)>100000||!Number.isInteger(2*number))throw Error('Prueba una línea entera o con medio punto.');
    const signed=row.key==='margin'&&/handicap/.test(t);
    const strict=/\b(mas de|menos de|supera|superara|over|under|mas que|menos que)\b|[<>]/.test(clean);
    if(signed){next.over=true;next.line=-number}
    else if(/\blinea (?:de |a )?\d/.test(clean))next.line=number;
    else if(/(sube|baja) (?:en )?\d+ (punto|gol|unidad|juego)/.test(clean)){
      next.line+=(/sube/.test(clean)?1:-1)*number;
    }else{
      if(!under&&!over&&(!same||/alcanza|llega|hace|\d\+/.test(clean)))next.over=true;
      const diff=next.over?1:-1;
      next.line=Number.isInteger(number)?number+diff*(strict ? .5 : -.5):number;
    }
  }else if(!row.binary&&/\b(sube|baja)\b/.test(clean))next.line+=/sube/.test(clean)?1:-1;
  if(row.binary&&/\bno\b/.test(t))next.over=false;
  if(row.binary&&/^(?:si|que si|ahora si)$/.test(cleanName(t)))next.over=true;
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
  return {q,source:q.price||data.stats.quote?.archive?null:data.stats.quote,html:'<h4>'+esc(subject)+' · '+esc(selectionText(row,q)+market)+'</h4><p><b>'+esc(result)+'</b></p><p>'+esc(evidence.join(' '))+'</p>'+value+logDetails(row,q)};
}
function teamText(t,e){
 return t.replace(/\b(?:equipo local|el local)\b/g,()=>norm(e.teams[0].name))
 .replace(/\b(?:equipo visitante|el visitante)\b/g,()=>norm(e.teams[1].name))
 .replace(/\b(?:barca|barsa)\b/g,e.teams.some(x=>/barcelona/i.test(x.name))?'barcelona':'barca')
 .replace(/\b(?:el anfitrion|los locales)\b/g,()=>norm(e.teams[0].name))
 .replace(/\b(?:el visitante|los visitantes)\b/g,()=>norm(e.teams[1].name))
 .replace(/\b(?:saques?|tiros?) de esquina\b/g,'corners')
 .replace(/\b(?:superior a|por encima de|mayor (?:a|que)|superar|rebasar|rebasara|superaria)\b/g,'mas de')
 .replace(/\b(?:inferior a|por debajo de|menor (?:a|que))\b/g,'menos de')
 .replace(/(?<!al )\b(?:mas|menos) (?=\d)/g,m=>m.trim()+' de ')
 .replace(/\b(?:disparos|tiros|remates) al (?:arco|marco)\b/g,'remates a puerta')
 .replace(/\b(?:corneres|corner[s]?s|cornel[s]?|cornners|corne[rs])\b/g,'corners')
 .replace(/\b(?:haga|hace|llega a|consigue) (\d+) o mas\b/g,'al menos $1')
 .replace(/\b(?:maximo de|no mas de)\s+/g,'maximo ')
 .replace(/\b(?:ambos (?:equipos )?(?:meten gol|hacen gol|anotaran|marcaran))\b/g,'ambos marcan')
 .replace(/\b(?:goles recibidos por|goles que (?:recibe|concede))\b/g,'goles recibidos')
 .replace(/\b(?:anota|marca) un gol\b/g,'al menos 1 gol')
 .replace(/\b(?:disparos|tiros|remates) al arco\b/g,'remates a puerta');
}
export function respond(text,e,last,plan=null,options=[]){
 let question=teamText(norm(text.trim()),e);
 const reference=question.match(/\b(?:la (primera|segunda|tercera)(?: opcion)?|(?:la )?opcion ([123]))\b/);
 if(reference&&options?.length&&!/(?:primera (?:mitad|parte)|segunda (?:mitad|parte))/.test(question)){
  const idx=reference[2]?Number(reference[2])-1:['primera','segunda','tercera'].indexOf(reference[1]);
  const rest=question.replace(reference[0],'').replace(/\s{2,}/g,' ').trim();
  if(/riesgo|fall|acert|cuota|pagan|ultimos|pasaria|como (?:local|visitante)|si (?:sube|baja)/.test(rest)){
   if(!options[idx])return message('Elige una de las opciones de la comparación.');
   last=options[idx];question=rest;text=rest;
  }
 }
 const rows=e.trendRows||historyMarkets(e,e.tennisHistory||e.analysisSeries||[[],[]],e.analysisPlayers||[]);
 const teams=people(cleanName(question),e.teams);
 const side=teams.length===1?e.teams.indexOf(teams[0]):-1;
 const one=(phrase,prior)=>answerOne(phrase,e,prior,null,true);
 try{
  const result=dialogue(question,e,rows,last||e.trendSelection,options,one,trendAnswer,side,plan);
  if(result)return result;
  return answerOne(text,e,last,plan);
 }catch{return message('No pude combinar las condiciones. Pregunta por una selección del partido y vuelve a intentar la comparación.')}
}
function answerOne(text,e,last,plan=null,strict=false){
 const t=teamText(norm(text.trim()),e),groups=e.analysisSeries||[[],[]];
 const rows=e.trendRows||historyMarkets(e,e.tennisHistory||groups,e.analysisPlayers||[]);
 const teams=people(cleanName(t),e.teams),side=teams.length===1?e.teams.indexOf(teams[0]):-1;
 const prior=last||(strict?null:e.trendSelection);
 const byName=rows.some(r=>r.player&&people(cleanName(t),[r.player]).length);
 const specific=aliases.some(([,re])=>re.test(t))||byName||rows.some(r=>contains(cleanName(t),cleanName(r.label)));
 const stripped=e.teams.reduce((s,team)=>s.replace(norm(team.name),' '),t);
 const follow=!!prior&&/^(?:¿?(?:en los ultimos|con|para|de visita|de local|como visitante|como local|en casa|al menos|mas de|menos de|over|under)\b)|cuota (?:sube|baja|pasa|esta)|^(?:¿?y\b|¿?si\b|¿?a\s+\d)|cuota\s*(?:de|a|es|:)?\s*\d|@|riesgo|argument|grafica|esa (?:linea|opcion)|por que|si sube|si baja|ultimos (?:5|10|cinco|diez)\b|me pagan|es (?:buena opcion|buena linea|recomendable|rentable)|me conviene|vale la pena|tiene sentido/.test(t);
 let intent=classify(stripped);
 if(/puntos (?:fuertes|debiles)|fortalezas|debilidades/.test(t))return contextAnswer('preview',t,e,side);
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
 if((/jugador(?:a|es|as)?\b|props?\b/.test(t)||intent==='players')&&!byName&&!/lesion|bajas|alineaci|titular/.test(t)){
  const key=aliases.find(([,rx])=>rx.test(t))?.[0];
  const group=rows.filter(r=>r.player&&(side<0||r.side===side)&&(!key||r.key===(key==='points'?'pts':key)));
  if(!group.length)return message('No hay estadísticas individuales verificables para ese mercado en la ficha. Las líneas del equipo se evalúan por separado.');
  if(/recomiend|mejor|picks?|pronostico|valor|opciones|elige|elegiria|individuales/.test(t))return opportunities(e,group,t,side,trendAnswer,true);
  const unique=[...new Set(group.map(r=>r.player.name))];
  return {...message('Tengo registros de '+unique.length+' jugadores para tu consulta. Elige uno o escribe su nombre y el mercado.'),clarify:unique.slice(0,8).map(label=>({label,question:label+' '+group.find(r=>r.player.name===label).label}))};
 }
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
  const subject=t.replace(/^(?:¿?(?:quiero|dame|analiza|dime|a ver|por favor|como ves|ves valor en|estadisticas|para|el|la|de|del) +)*/,'')
    .match(/^¿?([\p{L}]+(?:\s+[\p{L}]+){0,2})\s+(?:(?:mas de|menos de|al menos|over|under|superara|supera)\s+|[+])\d/u)?.[1];
  const unknown=subject&&!/^(?:a|con|que|quien|hacer|si|en|llega|llegara|saca|consigue|ya|cuando|por|anota|hace|linea|cuota|probabilidad|tiene|hay|seran|total|partido|equipo|rival|local|visitante|valor|me|se|al|y|o|opcion|menos|mas|compara|porcentaje)\b/.test(subject)&&!aliases.some(([,rx])=>rx.test(subject));
  if(side<0&&!byName&&unknown)throw Error('No encuentro a «'+subject+'» en esta ficha. Abre «Elegir un mercado» para consultar los equipos y jugadores con datos.');
  if(named&&side<0&&!byName&&!/^(?:que|quien|cuanto|cuanta|cual|como|probabilidad|equipo|partido|total|local|visitante|rival|el rival|el equipo|si|y|se)\b/.test(named))throw Error('No identifico a ese equipo o jugador en la ficha. Comprueba el nombre antes de valorar el mercado.');
  let row;
  if(!specific&&previous&&(intent==='risk'||follow)&&side<0&&!/rival|otro equipo|otra jugadora/.test(t))row=previous;
  if(!row&&!specific&&plan?.intent==='market'&&plan.key&&!/\d/.test(t)){
   if(plan.subject==='anterior'&&previous)row=rows.find(r=>r.key===plan.key&&r.subject===previous.subject&&r.category===previous.category);
   const i=side>=0?side:plan.subject==='primero'?0:plan.subject==='segundo'?1:-1;
   if(!row&&plan.subject!=='anterior')row=rows.find(r=>r.key===plan.key&&!r.player&&(i<0?r.category==='Partido':r.side===i&&r.category!=='Partido'));
  }
  const compare=/compara|(?:quien|que equipo|cual de los dos) (?:tiene|hace|saca|consigue|genera|promedia|marca|recibe) (?:mas|menos)/.test(t);
  if(!row)row=findRow(compare?t+' del partido':t,e,rows,follow||!specific?prior:last);
  if(!row)return message('Faltan registros de ese mercado para el jugador o equipo elegido. Consulta las opciones disponibles en Tendencias.');
  if(teams.length===1&&row.category==='Partido'&&!/del partido|entre ambos|total del encuentro/.test(t)&&!['both','draw','tieBreak','games','sets'].includes(row.key))return message('Solo hay información del partido completo para ese mercado. Indica «del partido» si quieres consultar el total.');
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
 node.className='chat';node.id=e.vipView?'vip-chat':'match-chat';
 const names=e.teams.map(t=>t.name),key=[e.sport,e.id,e.date,...names,...(e.vipView?['vip',e.vipView.id,e.vipView.line,e.vipView.over]:[])].join('|');
 const store=conversations.get(key)||{items:[],last:null};
 if(conversations.size>=12&&!conversations.has(key))conversations.delete(conversations.keys().next().value);
 conversations.set(key,store);
 node.innerHTML='<div class="chat-head"><h3>Chat del partido</h3><button type="button" data-clear>Limpiar chat</button></div>'+
  '<p class="jc-about">'+esc(names.join(' · '))+'</p><small data-model>Asistente estadístico local</small><button type="button" data-install hidden>Descargar IA del navegador</button>'+
  '<div class="chatlog" role="log" aria-live="polite"></div>'+promptMarkup+'<div class="chat-shortcuts" aria-label="Sugerencias"></div><form><input enterkeyhint="send" required maxlength="400" autocomplete="off" aria-label="Pregunta sobre el partido" placeholder="Pregunta por un equipo, línea o jugador"><button>Enviar</button></form>'+
  '<small data-reply role="status"></small><details><summary>Cómo funciona el chat</summary><p>Interpreta preguntas deportivas con un clasificador local y, cuando está disponible, con el modelo de idioma del navegador. Los cálculos usan la ficha del partido. Las respuestas conservan la hora de la consulta. Los precios pueden cambiar. Para contrastar dos líneas, escribe «más de 4,5 o 5,5 córners» o usa «Comparar líneas». Tus preguntas se mantienen en esta pestaña.</p></details>';
 const log=node.querySelector('.chatlog'),input=node.querySelector('form input'),shortcuts=node.querySelector('.chat-shortcuts');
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

 const focus=node.querySelector('.jc-focus');
 const picker=marketPicker(node,e,ask);
 const rowFor=q=>e.trendRows?.find(r=>r.id===q?.id);
 function display({text,answer,time,capture,book},scroll=false){
  const item=document.createElement('article');
  const old=!!capture&&(capture!==e.captureTime||book!==e.selectedBook||Date.now()-time>=120000);
  const when=new Date(time).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'});
  item.innerHTML='<div class="asked">'+esc(text)+'</div>'+answer.html+'<small class="jc-clock">'+(old?'Consulta anterior':'Consulta')+' · '+esc(when)+' en Bolivia</small>';
  for(const c of answer.clarify||[])action(item,c.label,()=>ask(c.question));
  if(answer.comparison){
   for(const [i,q] of answer.options.entries())action(item,'Explicar opción '+(i+1),()=>ask('Explícame la opción '+(i+1),q,answer.options));
  }else if(answer.q){
   const q=answer.q;
   action(item,'Ver en la gráfica',()=>{
    if(rowFor(q))e.showTrend?.({...q,price:undefined});
    else notice.textContent='Esa serie aún no aparece en los datos actuales.';
   });
   if(e.state==='pre'&&!q.price&&answer.source)action(item,'Añadir al boleto',()=>{
    const r=rowFor(q),update=r&&estimate(e,r,q).stats.quote;
    if(update&&!update.archive&&answer.source.book===update.book&&answer.source.price===update.price)e.addTicket?.(r,q);
    else notice.textContent='El precio cambió o venció. Actualiza las cuotas y vuelve a consultar la selección.';
   });
   for(const [i,q] of (answer.alternatives||[]).entries())action(item,'Explicar opción '+(i+2),()=>ask('Explícame la opción '+(i+2),q,optionQueries(answer)));
   if(old)action(item,'Revisar con datos actuales',()=>ask('Revisar la misma selección',q));
  }
  if(answer.q||answer.html.length>180)action(item,'Copiar análisis',()=>copyAnalysis(item,names,notice));
  log.append(item);
  while(log.children.length>12)log.firstChild.remove();
  log.scrollTop+=item.getBoundingClientRect().top-log.getBoundingClientRect().top-10;
  if(scroll&&log.getBoundingClientRect().top<0)log.scrollIntoView({block:'start',behavior:'smooth'});
 }
 function suggestions(){
  const q=store.last,r=rowFor(q);
  focus.hidden=!r;
  focus.querySelector('span').textContent=r?topic(r,q)+(q.price?' · Tu cuota '+decimal(q.price):'')+
   (q.venue==='home'?' · Local':q.venue==='away'?' · Visita':'')+(q.size===5?' · Últimos 5':''):'';
  const prompts=r?[...(!r.binary?['Comparar líneas']:[]),'¿Cuándo falló?','5 vs 5','¿Qué cuota necesito?','¿Por qué podría fallar?','¿Y en los últimos '+(q.size===5?'10':'5')+'?']:
   ['Recomendación final','Comparar equipos','Analiza la gráfica','¿Hay errores de cuota?'];
  if(!r&&e.sport==='tennis')prompts[1]='¿Quién llega mejor?';
  if(!r&&e.trendRows?.some(x=>x.player))prompts.push('Picks de jugadores');
  if(e.state==='pre')prompts.push('¿Qué cuotas se movieron?');
  if(!r)prompts.push('¿Cómo viene '+names[0]+'?');
  shortcuts.replaceChildren();
  for(const p of prompts)action(shortcuts,p,()=>ask(p,p==='Analiza la gráfica'?e.trendSelection:null));
  shortcuts.scrollLeft=0;
  input.placeholder=r?'¿Y si sube la cuota a 1,90?':'Pregunta por un equipo, línea o jugador';
 }
 node.querySelector('[data-reset]').onclick=()=>{
  job?.abort();job=null;store.last=null;store.options=[];store.from=store.items.length;
  notice.textContent='Nuevo tema. También puedes elegir una estadística en el menú.';suggestions();input.focus();
 };
 e.chatUpdated=()=>{picker();suggestions()};
 async function ask(text,explicit,choices){
  job?.abort();
  const task=job=new AbortController();
  notice.textContent='';
  const prior=explicit||store.last;
  let plan;
  if(model&&!explicit){
   notice.textContent='Interpretando tu pregunta en el dispositivo…';
   const timer=setTimeout(()=>task.abort(),7000);
   try{plan=await planQuestion(text,e,prior,task.signal,store.items.slice(store.from||0),store.options)}catch{}finally{clearTimeout(timer)}
   if(task!==job||!node.isConnected)return;
   notice.textContent='';
  }
  const r=explicit&&e.trendRows?.find(r=>r.id===explicit.id);
  if(explicit&&!r){notice.textContent='Aún no hay datos para esta selección. Espera la carga o elige otro mercado.';return}
  const answer=r?trendAnswer(e,r,explicit):respond(text,e,prior,plan,store.options);
  if(optionQueries(answer).length)store.options=optionQueries(answer);
  else if(choices)store.options=choices;
  else if(answer.q&&!store.options?.some(q=>q.id===answer.q.id&&q.over===answer.q.over&&q.line===answer.q.line))store.options=[];
  if(answer.q)store.last=answer.q;
  const item={text,answer,time:Date.now(),capture:e.captureTime,book:e.selectedBook};
  store.items.push(item);
  if(store.items.length>12){store.items.shift();store.from=Math.max(0,(store.from||0)-1)}
  display(item,true);suggestions();
 }
 node.querySelector('[data-clear]').onclick=()=>{
  job?.abort();job=null;store.items=[];store.from=0;store.last=null;store.options=[];log.replaceChildren();notice.textContent='';input.value='';suggestions();input.focus();
 };
 for(const item of store.items)display(item);
 e.chatUpdated();
 node.querySelector('form').onsubmit=ev=>{
  ev.preventDefault();const text=input.value.trim();
  if(!text)return;
  ask(text,/^analiza la grafica\b/.test(norm(text))?e.trendSelection:null);input.value='';
 };
 e.askTrend=(selection,title)=>{
  ask(title||'Analiza la gráfica',selection);
  node.scrollIntoView({block:'start',behavior:'smooth'});
 };
}
