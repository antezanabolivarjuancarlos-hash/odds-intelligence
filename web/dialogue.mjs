import {compareChoices,nearby,formChange,logDetails,explainPrice} from './chat-insights.mjs';
import {priceHistory} from './quote-history.mjs';
import {cleanName,decimal,escapeText as esc,selectionText} from './trend-data.mjs';
import {contextAnswer,classify} from './match-assistant.mjs';

const msg=t=>({html:'<p>'+esc(t)+'</p>'});
const value=n=>Number(n.replace(',','.'));
const number=/\d+(?:[.,]\d+)?/;
const metric=/\b(?:c[oó]rners?|goles?|tarjetas?|faltas?|puntos?|remates?|tiros?|rebotes?|triples?|asistencias?|yardas?|sets?|juegos?|aces?|gana|victoria|empate|amarillas?|rojas?|handicap|anotan|marcan|marcara|ganara|ganador)\b/;
const periods=/(?<![\d.,])(?:5|cinco) (?:vs\.?|y los|contra|frente a) (?:5|cinco)(?![\d.,])/;
const direction=/\b(?:mas de|menos de|over|under|minimo|maximo|al menos|supera)\b|[<>]|\d\+/;
const indexOfWord=t=>['primera','segunda','tercera'].findIndex((x,i)=>t.includes(x)||t.includes(String(i+1)));
const keyList=[
 ['referee',/\b(arbitro|arbitraje|juez|referi)\b/],['lineup',/lesion|bajas\b|alineaci|titular|sancionad|once inicial/],
 ['weather',/\b(clima|viento|lluvia|temperatura|llover)\b/],['venue',/\b(estadio|horario|a que hora|donde juegan)\b/],
 ['stakes',/en la tabla|que se juega|puesto ocupa/],['heads',/\bh2h\b|enfrentamientos? directos?|entre si|cara a cara/],
 ['form',/como (?:llega|viene)n?\b|forma reciente|racha actual/]
];

export function optionQueries(a){
 return a?.options||(a?.q&&a.alternatives?.length?[a.q,...a.alternatives]:[]);
}
function optionIndex(t){
 const m=cleanName(t).match(/^(?:y |ahora |me |puedes |por favor |explicame |explica |analiza |quiero |elige |ver |desarrolla |la |el |sobre |detalla |dime |dame |muestrame |mas de |mas sobre |prefiero )*(?:(?:opcion|alternativa|pick|pronostico|numero) )?(primera|segunda|tercera|primero|segundo|tercero|[123])(?: (?:opcion|alternativa|pick|pronostico|por favor|por que|en detalle|a fondo))*$/);
 if(!m)return -1;
 return indexOfWord(m[1].replace(/o$/,'a'));
}
function twoParts(t){
 // A comparison requires two explicit sides. Do not split "5 o más", "dos y medio" or PRA.
 const parts=t.split(/\s+(o bien|o|versus|vs\.?|frente a|contra|y tambien|y|con respecto a)\s+|\s*(;)\s*/);
 if(parts.length<4)return;
 const chunks=[];
 for(let i=1;i<parts.length;i+=3){
  const op=parts[i]||parts[i+1],a=parts[i-1],b=parts[i+2];
  if(/^(?:mas|menos)\b(?! de \d)|^medi[oa]\b/.test(b)||/gana o empata/.test(t))continue;
  if(number.test(a)&&number.test(b)||metric.test(a)&&metric.test(b)&&(/gana|anotan|marcan|victoria|empate|[0-9]/.test(a+b))){
   if(!/puntos.*rebotes.*asistencias/.test(t))chunks.push({a,b,op});
  }
 }
 if(chunks.length>1)return {tooMany:true};
 if(chunks.length===1&&parts.length===4)return chunks[0];
}
function promptFor(row,q){
 return (row.category==='Partido'?'Partido':row.player?.name||row.subject)+' · '+selectionText(row,q);
}
function cleanPrice(t){
 return t.replace(/\b(?:a|por)\s+(\d+[,.]\d{2,3})\s*\??$/,(all,n,index)=>number.test(t.slice(0,index))?'cuota '+n:all);
}
function splitAnswer(parts,e,rows,prior,one){
 if(parts.tooMany)return msg('Elige dos opciones para comparar. Puedes preguntar por la tercera después.');
 const clean=s=>cleanPrice(s.replace(/^(?:¿?que (?:es mejor|conviene mas|tiene mas valor)|¿?compara(?:me)?|entre)\s*[,:]?\s*/,'').replace(/^(?:entre|la linea de)\s+/,''));
 let a=clean(parts.a),b=clean(parts.b);
 const simple=s=>!metric.test(s)&&number.test(s)&&!/(cuota|precio|pagan|paga)\s*[0-9]/.test(s.replace(/\d+[.,]\d+.*$/,''));
 if(simple(a)&&metric.test(b)&&!metric.test(a)){
  const tail=b.match(/(?:^|\s)(?:goles?|corners?|tarjetas?|puntos|rebotes|triples|asistencias|juegos|sets|aces|yardas|remates|tiros)\b[^?]*/)?.[0]?.replace(/(?: a | cuota | @)\d.*$/,'');
  if(tail)a+=' '+tail.trim();
 }
 if(!metric.test(a)&&!prior&&/cuota|precio/.test(a))return msg('Primero elige una línea o un mercado para comparar esos dos precios.');
 if(!metric.test(a)&&!direction.test(a)&&!prior&&!metric.test(b))return msg('Indica el mercado que quieres comparar y, si corresponde, el nombre del jugador o equipo.');
 if(prior&&/^¿?[+-]?\d+(?:[.,]\d+)?\??$/.test(a))a='y con '+a.replace('¿','');
 const left=one(a,prior);
 if(!left.q)return left;
 if(!metric.test(b)&&!direction.test(b)&&number.test(b)&&!/cuota|precio|@/.test(b)){
  b=(left.q.over?'más de ':'menos de ')+b;
 }
 const right=one(b,{...left.q,price:undefined});
 if(!right.q)return {html:'<p>Necesito aclarar la segunda opción.</p>'+right.html,clarify:right.clarify};
 if(left.q.id===right.q.id&&left.q.line===right.q.line&&left.q.over===right.q.over&&left.q.price===right.q.price)return msg('Las dos opciones representan la misma selección. Cambia el umbral o indica dos cuotas diferentes.');
 return compareChoices(e,rows,[left.q,right.q],['y','y tambien',';'].includes(parts.op)?'separate':'compare');
}
function detail(e,row,q,misses){
 const html='<h4>'+esc(promptFor(row,q))+'</h4>'+logDetails(row,q,true,misses);
 return {q,html};
}
export function dialogue(t,e,rows,last,options,one,show,side,plan){
 const prev=rows.find(r=>r.id===last?.id);
 const use=prev?last:null;
 const picked=optionIndex(t);
 if(picked>=0&&!options?.length&&/opcion|alternativa|primera|segunda|tercera/.test(t))return msg('Primero compara dos líneas o pide recomendaciones. Así puedo identificar esa opción.');
 if(picked>=0&&options?.length){
  const choice=options[picked],r=rows.find(r=>r.id===choice?.id);
  return r?show(e,r,choice):msg('Esa opción no figura en la comparación. Elige una de las que aparecen en la respuesta.');
 }
 const hint=(!number.test(t)&&!metric.test(t)&&side<0)?classify(t):null;
 const route=hint==='unknown'||hint==='market'?plan?.intent:hint;
 if(/cuota justa/.test(t)&&/valor esperado/.test(t)&&/(?:diferencia|significa|que son|explica)/.test(t)){
  const answer=explainPrice(e,prev,use,'value');
  return {...answer,html:msg('La cuota justa es el precio de equilibrio del modelo. El valor esperado mide cuánto se gana o pierde en promedio al evaluar un precio concreto con esa estimación.').html+answer.html};
 }
 if(/(?:en casa|como local|de local|\blocal\b)/.test(t)&&/(?:de visita|visitante|fuera de casa)/.test(t)&&!/(?:el local|el visitante|equipos)/.test(t)){
  const ask=metric.test(t)?one(t.replace(/(?:comparar?|en casa|como local|de local|\blocal\b|de visita|visitante|fuera de casa|\bvs\b)/g,' '),use):{q:use};
  const row=rows.find(r=>r.id===ask.q?.id);
  if(!row)return ask.html?ask:msg('Indica el mercado que quieres comparar por sede.');
  if(!row.logs.some(g=>g.home!=null&&!g.neutral))return msg('Esta muestra no identifica sedes locales y visitantes.');
  return compareChoices(e,rows,['home','away'].map(venue=>({...ask.q,venue})));
 }
 if(/(?:cual|con cual|por cual) (?:de las dos |de esas |de ellas )?(?:te quedas|prefieres|elegirias|escogerias|me recomiendas|recomendarias|conviene|tiene mas valor|es mejor)/.test(t)&&options?.length>=2&&!number.test(t)){
  return compareChoices(e,rows,options.slice(0,2));
 }
 if(!number.test(t)&&(/(?:que es|como (?:calculas|se calcula|sacas|obtienes)|que significa|explicame|por que|que quiere decir).{0,20}(?:cuota justa|valor esperado|porcentaje de valor|probabilidad (?:exigida|implicita))|cuota (?:minima|necesaria)|a partir de que cuota|desde que cuota|que cuota necesito|cuanto (?:deberia|debe) pagar|cuanto (?:pide|exige) (?:el precio|la cuota)|un acierto menos/.test(t)||route==='explain')){
  return explainPrice(e,prev,use,/exigida|implicita/.test(t)?'probability':/cuota/.test(t)?'fair':'value');
 }
 if(route==='movement'||/(?:cambio|cambiaron|cambiado|variacion|movimiento|movieron|historial|evolucion|subieron|bajaron).*(cuota|precio)|(?:cuotas|precios).*(cambiaron|variaron|movieron|subieron|bajaron)/.test(t)){
  return {html:'<h4>Movimiento de cuotas</h4>'+priceHistory(e)};
 }
 const money=t.match(/(?:cuota|precio|paga|pagan)\s*(?:(?:pasa|sube|baja|cambia)\s+)?(?:de\s+)?(\d+[.,]\d{1,3})\s+(?:a|o|vs\.?|frente a)\s+(?:cuota\s+)?(\d+[.,]\d{1,3})/);
 if(money){
  const entry=metric.test(t)?one(t.replace(money[0],''),use).q:use;
  if(!entry)return msg('Selecciona primero el mercado para comparar las dos cuotas.');
  const prices=money.slice(1).map(value);
  if(!prices.every(p=>p>1))return msg('Las dos cuotas decimales deben ser mayores que uno.');
  return compareChoices(e,rows,prices.map(price=>({...entry,price})));
 }
 const multi=keyList.filter(([,rx])=>rx.test(t));
 if(multi.some(([k])=>k==='referee')&&/tarjetas|amarillas|rojas|faltas/.test(t)&&/promed|media|saca|muestra/.test(t)){
  return {html:contextAnswer('referee',t,e,side).html+msg('La ficha no incluye una serie de tarjetas o faltas por árbitro. Las cifras de los equipos corresponden a otra muestra.').html};
 }
 // Keep the factual question and the priced market in a single reply.
 const pairContext=t.split(/\s+y\s+(?:tambien\s+)?|[;?]\s+(?:y\s+)?/).filter(Boolean);
 if(multi.length===1&&pairContext.length===2){
  const [key,rx]=multi[0];
  const part=pairContext.find(s=>!rx.test(s)&&metric.test(s));
  const info=pairContext.find(s=>rx.test(s)&&!metric.test(s));
  if(part&&info){
   const primary=one(part,use),context=contextAnswer(key,info,e,side);
   if(context)return {...primary,html:primary.html+'<h4>Contexto del encuentro</h4>'+context.html};
  }
 }
 if(multi.length>1&&!number.test(t)&&!metric.test(t)){
  const html=multi.slice(0,4).map(([key])=>contextAnswer(key,t,e,side)?.html||'').join('');
  if(html)return {html};
 }
 if(/tarjetas?\b/.test(t)&&!/amarilla|roja/.test(t)&&!(/arbitro|juez/.test(t))){
  return {...msg('¿Quieres analizar tarjetas amarillas o rojas? La forma de sumarlas depende de cada casa.'),clarify:['amarillas','rojas'].map(color=>({label:color==='amarillas'?'Amarillas':'Rojas',question:t.replace(/\btarjetas?\b/,'tarjetas '+color)}))};
 }
 if(/(?:ganar?|victoria|empate|resultado|ganador).*(?:descanso|primera mitad|primer tiempo|medio tiempo)|(?:descanso|primera mitad|primer tiempo|medio tiempo).*(?:ganar?|victoria|empate|resultado|ganador)/.test(t))return msg('Para ese resultado necesito marcadores al descanso. El resultado final del partido corresponde a un mercado diferente.');
 if(/(?:primer|segundo|tercer|cuarto|1er|2do|3er|4to) cuarto|primer periodo|primer gol|marcador exacto|goleador|gol en cada|clasificara|penaltis|asiatico/.test(t))return msg('No encuentro una serie con esas reglas. Revisa los periodos o mercados disponibles en la gráfica.');
 const pair=periods.test(t)?null:twoParts(t);
 if(pair)return splitAnswer(pair,e,rows,use,one);
 if(/(?:compara|comparar|muestrame|dame|ver|otra|alternativa).{0,25}(?:lineas?|umbrales?|escalones)|otra opcion (?:mas )?(?:facil|prudente)|linea mas (?:baja|alta|facil|exigente)|alternativa mas (?:prudente|segura|facil)/.test(t)&&!/cuotas (de|entre)|casas/.test(t)){
  let q=use;
  if(metric.test(t)){
   const answer=one(t.replace(/^(?:¿?compara(?:me)?|dame|muestrame)\s+(?:dos |las )?(?:lineas? (?:de )?)?/,'').replace(/\?$/,''),use);
   if(!answer.q)return answer;
   q=answer.q;
  }
  const dir=/prudente|facil|segura/.test(t)?-1:/exigente/.test(t)?1:/mas alta/.test(t)?(q?.over?1:-1):/mas baja/.test(t)?(q?.over?-1:1):0;
  return nearby(e,rows,q,dir);
 }
 const log=route==='detail'||/en que partidos|que dias (?:fallo|acerto)|cuando (?:acerto|cumplio)|partido (?:por|a) partido|uno por uno|ver (?:el )?detalle|ver (?:los )?registros|en cuales|contra quien|cuando (?:fallo|perdio)|muestra(?:me)? (?:sus |los )?(?:partidos|fallos|aciertos)|de donde (?:sale|salen)/.test(t);
 const change=periods.test(t)||route==='change'||/cinco (?:contra|frente|anteriores)|(?:subiendo|bajando|mejoro|empeoro|cambio|cambia|mejorando|empeorando).*(?:forma|ritmo|rendimiento|tendencia|racha|ultim)|(?:5|cinco) (?:vs\.?|y los) (?:5|cinco)|comparar rachas/.test(t);
 if(log||change){
  let q=use;
  if(metric.test(t)){
   const answer=one(t.replace(periods,'').replace(/(?:compara|comparar) /,''),use);
   if(!answer.q)return answer;
   q=answer.q;
  }
  const r=rows.find(r=>r.id===q?.id);
  if(!r)return msg('Elige una línea o abre una gráfica antes de consultar su historial.');
  return change?formChange(e,r,q):detail(e,r,q,/fall|perdio|no (?:se )?cumplio|no acerto/.test(t)?true:/acierto|acerto|cumplio/.test(t)?'hits':false);
 }
 if(prev&&!prev.binary){
  const move=t.match(/\b(bajo|subo|bajara|subiera|reduzco|agrego|quito|subir|bajar|sube|baja|menos|mas)\s+(?:en\s+)?(un|una|dos|medio|media|1|2)\s+(punto|gol|corner|rebote|juego|unidad|yarda|tiro|remate|triple|asistencia)/);
  if(move&&!/(cuota|precio)/.test(t)){
   const allowed={gol:['goals','conceded','half','second'],corner:['corners'],punto:['points','pts','pra','margin','conceded'],rebote:['reb','oreb','dreb'],triple:['three'],asistencia:['ast','assists'],juego:['games','gamesWon','gamesLost'],tiro:['shots','target'],remate:['shots','target'],yarda:['passYds','rushYds','recYds','netPassingYards','rushingYards','totalYards']};
   if(allowed[move[3]]&&!allowed[move[3]].includes(prev.key))return msg('El último mercado fue '+prev.label.toLowerCase()+'. Indica qué línea quieres usar en el nuevo mercado.');
   const n=/medio|media/.test(move[2])?.5:/dos|2/.test(move[2])?2:1;
   const line=use.line+(/bajo|bajar|reduzco|quito|menos|baja/.test(move[1])?-n:n);
   if(line<0&&prev.key!=='margin')return msg('No se puede bajar tanto esta línea.');
   return show(e,prev,{...use,line,price:undefined});
  }
 }
 if(!metric.test(t)&&!number.test(t)&&route==='compareLines'&&!/\b(?:sube|baja|subo|bajo)\b/.test(t)&&prev)return nearby(e,rows,use);
}
