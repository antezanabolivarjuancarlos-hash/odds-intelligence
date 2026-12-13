import {cleanName,escapeText as esc,dateOf} from './trend-data.mjs';
import {priceGroups,labelPrice,discrepancy,priceTime} from './odds-desk.mjs';

// Local nearest-neighbour classifier. TF-IDF over words and character n-grams
// tolerates misspellings without downloading a model or sending the conversation.
const examples={
 change:['compara las dos rachas','está mejorando últimamente','cómo cambió el rendimiento','viene en subida o en bajada','el equipo va a más o a menos','se mantiene la tendencia','evolución de la racha','cómo ha variado su ritmo'],
 detail:['ver los resultados uno por uno','enséñame cada partido de la muestra','en cuáles falló','cuándo se cumplió','contra quiénes falló','quiero comprobar los registros','enséñame el desglose por rival','cómo se reparten los aciertos'],
 compareLines:['contrasta las líneas','quiero otra línea','dame un umbral alternativo','qué cambia al pedir más','hay una línea más sencilla','compara dos umbrales','compara líneas'],
 movement:['qué cuotas se movieron','cambios de precio','qué pasó con las cuotas','cómo ha variado el precio','subieron las cuotas','qué cuotas bajaron','evolución de precios'],
 players:['qué jugadores tienen estadísticas','recomiéndame jugadores','apuestas de jugadores','qué jugador elegirías','mejores props','muestra los jugadores disponibles','qué opciones individuales hay'],
 explain:['cómo calculas el valor esperado','qué significa ese valor esperado','explica la cuota justa','cuál es el precio mínimo','cuál es el punto de equilibrio','cuánto tiene que pagar para que valga la pena','explica el porcentaje exigido','cómo cambia con un fallo más'],
 form:['Cómo viene el equipo','Qué tal anda de visitante','cómo llegan a este duelo','racha de los últimos partidos','cómo le fue jugando en su cancha','cuántos partidos ha ganado','forma reciente','rendimiento en casa','últimos resultados','estado de forma'],
 compare:['cuál de los dos llega mejor','compara ambos equipos','quién es más fuerte','qué equipo tiene ventaja','cuál llega en mejor forma','quién es favorito','quién juega mejor','diferencias entre los dos','quién tiene mejor defensa','cuál tiene mejor ataque'],
 preview:['análisis del encuentro','dame una previa','háblame del equipo','qué puedo esperar del partido','qué sabes de este equipo','qué opinas de este cruce','puntos fuertes y débiles','dame un dato interesante','qué destaca hoy','haz un resumen del partido','cómo ves al equipo'],
 heads:['cómo quedaron entre sí','últimos enfrentamientos directos','historial cara a cara','duelos previos','se enfrentaron antes','h2h','cómo le fue contra este rival','antecedentes entre ambos'],
 referee:['quién dirige el partido','arbitraje','árbitro','quién pita','designación del juez central'],
 lineup:['quién está lesionado','hay bajas importantes','sancionados','probables titulares','once inicial','quiénes juegan','cómo sale a la cancha','alineación confirmada','posible formación','está disponible el jugador'],
 stakes:['qué se juega hoy','necesita sumar puntos','cómo van en la tabla','tabla de posiciones','en qué puesto está','clasificación de la liga','motivación de los equipos','cómo va en la liga'],
 weather:['clima','puede llover','viento y temperatura','va a llover','qué tiempo hará','condiciones meteorológicas'],
 venue:['en qué cancha juegan','qué día juega','a qué hora es el partido','dónde se juega','quién es local','nombre del estadio','horario en bolivia'],
 price:['qué pagan las casas','dame las líneas de las casas','cuotas disponibles','cuánto está pagando','precios de las casas','ver mercados publicados','qué cuota hay','qué casa paga mejor'],
 gap:['encuentra errores de cuota','hay cuotas infladas','cuota mal puesta','algún desajuste de precios','compara las casas','alguna cuota equivocada','cuotas fuera de mercado','anomalías en las cuotas'],
 picks:['qué me recomiendas','dame recomendaciones finales','tus mejores picks','qué jugarías','cuál elegirías','tu pronóstico final','dónde hay valor','con qué te quedas','qué opción de valor ves','qué mercado conviene','cuál es la más prudente','elige las mejores opciones','por cuál irías','cuál es tu favorita','qué apostarías'],
 risk:['por qué te gusta','qué puede salir mal','por qué fallaría','por qué ese pick','convénceme con argumentos','qué riesgo tiene','qué tan probable es','qué porcentaje hay','tiene valor','dame más detalles','justifica esa elección','analiza la gráfica','cuál es la cuota justa','es rentable','y con otra cuota','me conviene esa línea'],
 help:['hola','qué te puedo preguntar','en qué me ayudas','cómo funciona el chat','qué puedes hacer','ayuda'],
 market:['estadísticas de goles','más de seis córners','cuántos puntos anota','cuántos rebotes promedia','gana el partido','promedio de remates','tiros de esquina','cuántas yardas por pase','total de juegos','probabilidad de victoria']
};
const features=s=>{
 const words=cleanName(s).split(' ').filter(w=>w.length>1&&!/^(de|en|la|los|las|un|una|el|del|al|por|para|que|como|con|este|esta|sus|es|hay|lo|se|te|me|dos|su|le|si|cual|dame|mas|quien)$/.test(w));
 const data=new Map();
 for(const word of words){
  data.set(word,1.6);
  const v='^'+word+'$';
  for(let i=0;i<v.length-2;i++)data.set('#'+v.slice(i,i+3),1);
 }
 return data;
};
const train=Object.entries(examples).flatMap(([intent,list])=>list.map(q=>({intent,x:features(q)})));
const df=new Map();
for(const {x} of train)for(const key of x.keys())df.set(key,1+(df.get(key)||0));
function unit(x){
 let norm=0;
 for(const [k,v] of x){
  const w=v*Math.log((1+train.length)/(1+(df.get(k)||0)));
  x.set(k,w);norm+=w*w;
 }
 for(const [k,v] of x)x.set(k,v/Math.sqrt(norm||1));
 return x;
}
for(const {x} of train)unit(x);
export function classify(t){
 const input=unit(features(t)),votes=new Map();
 const neighbours=train.map(({intent,x})=>{
  let score=0;
  for(const [k,v] of x)score+=v*(input.get(k)||0);
  return {intent,score};
 }).sort((a,b)=>b.score-a.score).slice(0,4);
 for(const n of neighbours)if(n.score>=.26)votes.set(n.intent,(votes.get(n.intent)||0)+n.score**3);
 return [...votes].sort((a,b)=>b[1]-a[1])[0]?.[0]||'unknown';
}

// Optional on-device language model is a planner only. It cannot create numbers,
// odds, instructions for the app or HTML. A new session isolates every fixture.
const opts={expectedInputs:[{type:'text',languages:['es']}],expectedOutputs:[{type:'text',languages:['es']}]};
export async function modelState(){
 try{return await globalThis.LanguageModel?.availability?.(opts)||'unavailable'}catch{return 'unavailable'}
}
export async function planQuestion(text,e,prior,signal,history=[],options=[]){
 const intents=[...Object.keys(examples),'unknown'];
 const rows=e.trendRows||[];
 const keys=[...new Set(rows.map(r=>r.key))];
 const description=keys.map(k=>[k,rows.find(r=>r.key===k)?.label]);
 const schema={type:'object',properties:{intent:{type:'string',enum:intents},key:{type:'string',enum:['',...keys]},subject:{type:'string',enum:['primero','segundo','total','anterior','ninguno']}},required:['intent','key','subject'],additionalProperties:false};
 const instruction='Interpreta la pregunta sobre el partido. Devuelve JSON. No inventes datos. Clasifica la intención con estas frases de ejemplo '+JSON.stringify(Object.fromEntries(Object.entries(examples).map(([k,v])=>[k,v.slice(0,3)])))+'. Para una estadística concreta usa market y su clave. Si no corresponde, usa unknown y clave vacía. Indica el sujeto del análisis. Usa anterior solo en preguntas de seguimiento. Resuelve referencias con el historial de este encuentro. Usa compareLines para alternativas de un mismo mercado, movement para cambios de cuotas y detail para pedir partidos de la muestra. Nunca calcules cuotas ni generes una recomendación.';
 const session=await globalThis.LanguageModel.create({...opts,signal,initialPrompts:[{role:'system',content:instruction}]});
 try{
  const identify=q=>{
   const r=rows.find(row=>row.id===q?.id);
   return r?{nombre:r.category==='Partido'?'partido':r.subject,mercado:r.label,linea:q.line,mas:q.over,sede:q.venue}:null;
  };
  const context={deporte:e.sport,equipos:e.teams.map(t=>t.name),mercados:description,anterior:identify(prior),
    opciones:options.slice(0,3).map(identify),preguntas:history.slice(-2).map(item=>item.text.slice(0,260)),pregunta:text};
  const result=JSON.parse(await session.prompt(JSON.stringify(context),{signal,responseConstraint:schema}));
  if(!intents.includes(result.intent)||!schema.properties.subject.enum.includes(result.subject)||result.key&&!keys.includes(result.key))return null;
  return result;
 }finally{session.destroy()}
}
export async function installModel(signal,progress){
 const session=await globalThis.LanguageModel.create({...opts,signal,monitor:m=>m.addEventListener('downloadprogress',v=>progress(Math.round(100*v.loaded)))});
 session.destroy();
}
const pc=x=>(100*x).toFixed(1)+' %';
const paragraph=t=>'<p>'+esc(t)+'</p>';
const note=t=>({html:paragraph(t)});
const recent=(games,tennis)=>games.filter(x=>tennis?typeof x.won==='boolean':[x.a,x.b].every(Number.isFinite));
const avg=(g,key)=>g.reduce((v,x)=>v+x[key],0)/g.length;
export function contextAnswer(topic,t,e,side=-1){
 const b=e.analysisBrief||{},teams=e.teams;
 const selected=side<0?[0,1]:[side];
 if(topic==='help')return note('Puedo comparar a '+teams[0].name+' y '+teams[1].name+', revisar una línea, ver bajas y explicar el riesgo. Puedes comparar dos líneas, preguntar «¿cuándo falló?» o «¿qué cuota necesito?» y abrir cada partido de la muestra. En «Elegir un mercado» puedes ver los jugadores con datos.');
 if(topic==='referee')return note([e.assignment?.ref||b.refs?.join(', ')||e.previewInfo?.ref||'La designación aún no aparece en las fuentes de este partido.',e.assignment?.source||b.refSource].filter(Boolean).join(' · '));
 if(topic==='lineup'){
  const news=(b.injuries||[]).filter(i=>side<0||!i.team||i.team===teams[side].name).map(x=>[x.name,x.status,x.source].filter(Boolean).join(' · '));
  const formations=selected.map(i=>b.teams?.[i]).filter(x=>x?.starters?.length).map(x=>[x.name,x.formation,x.starters.join(', ')].filter(Boolean).join(' · '));
  return note([news.join('. ')||'Sin bajas confirmadas en esta ficha.',...formations,formations.length?'':'Aún no se publicó la formación en las fuentes consultadas.'].join(' '));
 }
 if(topic==='stakes'){
  const table=selected.map(i=>b.teams?.[i]).filter(x=>x?.rank).map(x=>x.name+' ocupa el puesto '+x.rank+(x.points!=null?' con '+x.points+' puntos':'')+(x.played?' en '+x.played+' partidos':'')+'.');
  return note([b.stakes,...table].filter(Boolean).join(' ')||'La ficha no incluye posiciones ni condiciones de clasificación.');
 }
 if(topic==='venue')return note([e.league,e.venue||b.venue?.fullName,e.timePending?'Hora por confirmar':new Date(e.date).toLocaleString('es-BO',{timeZone:'America/La_Paz'})+' en Bolivia',e.neutral?'Sede neutral':e.sport==='tennis'?'':'Local · '+teams[0].name].filter(Boolean).join(' · '));
 if(topic==='weather'){
  const w=b.sky;
  if(b.indoor)return note('La sede figura como cubierta. La lluvia y el viento exteriores aportan poco a este análisis.');
  if(!w)return note('No hay pronóstico confirmado para la sede y la hora del partido.');
  return note([Number.isFinite(w.temp)?w.temp+' °C':'',Number.isFinite(w.rain)?w.rain+' % de lluvia':'',Number.isFinite(w.wind)?'Viento de '+w.wind+' km/h':''].filter(Boolean).join(' · ')+'. El cálculo histórico no aplica una corrección por clima.');
 }
 if(topic==='gap'||topic==='price'){
  const prices=priceGroups(e),active=prices.filter(p=>!p.archive),alerts=active.filter(p=>p.alert);
  const matching=side<0?prices:prices.filter(p=>p.target.side===side);
  const show=topic==='gap'?alerts:matching;
  if(!show.length&&topic==='price'&&prices.length&&side>=0)return note('No hay un precio individual de '+teams[side].name+' en esta consulta. Hay precios de otros mercados en la ficha.');
  if(!show.length)return note(!active.length?'Sin precios recientes comparables. Pulsa «Actualizar cuotas» en la ficha.':e.selectedBook?'Elige todas las casas para comparar precios.':active.some(p=>p.median)?'No detecté diferencias del 5 % frente a la mediana de las otras casas.':'Faltan tres casas distintas con la misma selección y con horarios de consulta próximos.');
  return {html:show.slice(0,8).map(g=>paragraph(labelPrice(g)+'. '+priceTime(g)+'. '+discrepancy(g))).join('')};
 }
 if(!['compare','preview','form','heads'].includes(topic))return null;
 const tennis=e.sport==='tennis',history=e.tennisHistory||e.analysisSeries;
 if(!history)return note('Aún se están consultando los antecedentes. Vuelve a preguntar cuando aparezca la gráfica.');
 const window=/ultim[oa]s? (?:10|diez)/.test(t)?10:5;
 const result=games=>games.map(g=>dateOf(g)+' · '+g.rival+' '+(g.score??(g.a+'–'+g.b))).join(' / ');
 if(topic==='heads'){
  const index=side===1?1:0;
  const games=history[index].filter(g=>g.rival&&[teams[1-index].name,teams[1-index].short].some(n=>cleanName(n)===cleanName(g.rival)));
  return note(games.length?'Desde la perspectiva de '+teams[index].name+' encontré '+games.length+' cruces en esta muestra. '+result(games):'Sin enfrentamientos directos identificados en la muestra disponible. No se cuentan como derrotas.');
 }
 const loc=/de visita|visitante|fuera de casa/.test(t)?false:/de local|en casa|en su cancha/.test(t)?true:null;
 const series=history.map(g=>recent(g,tennis).filter(x=>loc===null||!x.neutral&&x.home===loc).slice(0,window));
 const rates=series.map(g=>g.filter(x=>tennis?x.won:x.a>x.b).length/g.length);
 const focus=topic==='compare'||topic==='preview'?[0,1]:selected;
 let html='';
 for(const i of focus){
  const g=series[i],n=g.length;
  html+='<h4>'+esc(teams[i].name)+(loc===null?'':loc?' · Local':' · Visitante')+'</h4>';
  if(!n){html+=paragraph('Sin registros para esta condición.');continue}
  const unit=e.sport==='soccer'?'goles':'puntos';
  const scored=tennis?'': ' Promedia '+avg(g,'a').toFixed(1)+' '+unit+' a favor y '+avg(g,'b').toFixed(1)+' en contra.';
  html+=paragraph(Math.round(n*rates[i])+' victorias en '+n+' partidos ('+pc(rates[i])+').'+scored);
  if(topic==='form')html+=paragraph(result(g));
 }
 if(focus.length===2&&series.every(g=>g.length>=3)){
  const diff=rates[0]-rates[1];
  html+=paragraph(diff?teams[diff>0?0:1].name+' lleva ventaja en frecuencia de victorias por '+(Math.abs(diff)*100).toFixed(1)+' puntos porcentuales.':'Ambos ganaron la misma proporción de su muestra.');
  if(!tennis){
   const attack=avg(series[0],'a')-avg(series[1],'a'),defense=avg(series[0],'b')-avg(series[1],'b');
   const attackLine=attack?teams[attack>0?0:1].name+' produce más en ataque en estos partidos.':'La producción ofensiva media coincide.';
   const defenseLine=defense?teams[defense<0?0:1].name+' concede menos en defensa.':'Ambos conceden el mismo promedio.';
   html+=paragraph(attackLine+' '+defenseLine);
  }
  html+=paragraph('Estas frecuencias dependen del nivel de los rivales y la sede. No equivalen a la probabilidad del duelo actual.');
 }
 return {html};
}
