import {cleanName} from './trend-data.mjs';
import {strip,vs} from './ticket-layout.mjs';
export {parseTicket,priceValue,strip} from './ticket-layout.mjs';
import {findRow} from './chat.mjs';

const contains=(all,part)=>part&&(' '+all+' ').includes(' '+part+' ');
const token=name=>cleanName(name).replace(/\b(cf|fc|afc|sc|club|ac|ud|cd|bk|nba|nfl)\b/g,' ').replace(/\s+/g,' ').trim();
const extraNames=new Map([
 ['psg','paris saint germain'],['man utd','manchester united'],['man city','manchester city'],['bayern munich','bayern munchen'],
 ['atletico madrid','atletico de madrid'],['inter milan','internazionale'],['barca','barcelona'],['la lakers','los angeles lakers'],
 ['okc thunder','oklahoma city thunder'],['la clippers','los angeles clippers']
]);
export const matchName=e=>e.teams.map(x=>x.name).join(' vs ');
function names(t){
 const main=token(t.name),short=token(t.short);
 const list=[main,short.length>=3?short:''];
 for(const [a,b] of extraNames)if(list.includes(a)||list.includes(b))list.push(a,b);
 return list.filter(Boolean);
}
function nameScore(raw,t){
 const text=token(raw),aliases=names(t);
 if(!text)return 0;
 if(aliases.includes(text))return 4;
 if(aliases.some(a=>contains(text,a)))return 3;
 if(text.length>=4&&!/^(real|city|united|inter|deportivo|sporting|athletic|madrid)$/.test(text)&&contains(aliases[0],text))return 2;
 return 0;
}
export function fixturesFor(text,events){
 const parts=text.split(vs).map(x=>x.trim());
 if(parts.length>2||!parts[0])return [];
 const best=events.map(e=>{
  const [a,b]=e.teams;
  const score=(a,b)=>{const x=nameScore(parts[0],a),y=parts[1]?nameScore(parts[1],b):0;return x&&(!parts[1]||y)?x+y:0};
  return {e,score:Math.max(score(a,b),score(b,a))};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
 const seen=new Set();
 return best.filter(x=>{
  if(x.score<best[0].score)return false;
  const k=eventKey(x.e);
  if(seen.has(k))return false;
  seen.add(k);return true;
 }).map(x=>x.e);
}
export const eventKey=e=>e.sport+'|'+e.teams.map(t=>token(t.name)).sort().join('|')+'|'+String(e.date).slice(0,10);
function specific(rows,key,side,category){
 const row=rows.find(r=>r.key===key&&r.side===side&&r.category===category);
 if(!row)throw Error('Falta historial de ese mercado. Comprueba la selección o elige otra estadística.');
 return row;
}
// Isolate ticket settlement from conversational defaults. Never guess the line from a median.
export function decodeMarket(e,rows,text,link,event=''){
 const selection=(row,over,line)=>({row,q:{id:row.id,line,over,size:10,venue:'all'}});
 if(link){
  const r=rows.find(r=>r.id===link.id);
  if(!r)throw Error('La serie de la gráfica ya no está disponible.');
  return selection(r,link.over,link.line);
 }
 let t=strip(text).replace(/\b(?:apuesta\s+)?ganador del (?:encuentro|partido)\b/g,'ganador').replace(/\b1x2\b/g,'').replace(/\b(?:resultado final|resultado del partido|tiempo reglamentario|partido completo|full time|incluye prorroga)\b/g,'')
  .replace(/\b(?:mas|menos)\s*\(\s*([\d,.]+)\s*\)/g,m=>m.replace(/[()]/g,' ')).replace(/\bal menos\b/g,'minimo').replace(/\b(?:mas|menos)\b(?!\s+de\b)/g,m=>m+' de')
  .replace(/(\d)\s*\+\s*(?=[a-z]|$)/g,'$1+ ').replace(/\b(ml|moneyline|winner)\b/g,'gana')
  .replace(/\b1\s+x\s+2\b/g,'').replace(/\b1\s*x\b/g,'1x').replace(/\bx\s*2\b/g,'x2')
  .replace(/\b(?:resultado|doble oportunidad)\s*-\s*/g,'')
  .replace(/[()]/g,' ').replace(/[:|·]/g,' ').replace(/\s+/g,' ').trim();
 if(/\b(?:empate sin apuesta|empate no|sin prorroga|empate apuesta|resultado exacto|anota primero|proximo|anotara en|devolucion|marcara en|minutos? [0-9]|cada tiempo|ambos tiempos|1t|2t|mitad del partido|goleador)\b/.test(t))throw Error('Confirma las reglas de este mercado especial. No hay una serie equivalente.');
 if(/\b(?:suplente|sustituto|reemplazo)\b/.test(t))throw Error('El mercado incluye al sustituto. El historial individual no cubre esa regla.');
 if(!t)throw Error('Falta la selección. Indica el mercado y su línea.');
 if(/\b(anotador|marcador exacto|asiatic[oa]|clasifica|prorroga|penal(?:es|tis)?|sin empate|draw no bet|dnb|mitad final|descanso final|primer gol|primero en|especial|empate no valido|constructor|combinad[oa]|cuarto|periodo|tarjetas(?! (?:amarilla|roja)))\b/.test(t))throw Error('Esta modalidad tiene reglas propias. No la sustituí por un mercado parecido.');
 const [home,away]=e.teams;
 const numbered=t.match(/^total (?:del )?(?:equipo )?([12]) (?=\d)/);
 if(numbered){
  const rivals=event.split(vs);
  if(rivals.length!==2)throw Error('Indica el nombre del equipo para ese total individual.');
  const target=rivals[Number(numbered[1])-1],other=rivals[2-Number(numbered[1])];
  const forward=nameScore(target,home)+nameScore(other,away),reverse=nameScore(target,away)+nameScore(other,home);
  if(forward===reverse)throw Error('Comprueba el orden de los equipos para este total.');
  t=t.replace(numbered[0],strip((forward>reverse?home:away).name)+' ');
 }
 t=t.replace(/\b(mayor|superior) (?:a|que)\b/g,'mas de').replace(/\b(menor|inferior) (?:a|que)\b/g,'menos de')
  .replace(/\b(doble oportunidad|doble posibilidad) (?:1 x|x 2)\b/g,x=>x.replace(/1 x/,'1x').replace(/x 2/,'x2'));
 const code=t.replace(/^(?:doble (?:oportunidad|posibilidad)|ganador(?: del partido)?|gana|resultado)\s*/,'').trim();
 if(/^(1|2|x|1x|x2|12|2x|x1|local|visitante|empate)$/.test(code)){
  const draw=code==='x'||code==='empate'||code==='12',dbl=code.includes('x')&&code.length===2;
  let side=draw?0:code.includes('2')||code==='visitante'?1:0;
  const parts=event.split(vs);
  if(!draw&&/\d/.test(code)&&parts.length===2){
   const forward=nameScore(parts[0],home)+nameScore(parts[1],away);
   const reverse=nameScore(parts[0],away)+nameScore(parts[1],home);
   if(forward===reverse)throw Error('No pude determinar el orden de los rivales. Sustituye el código por el nombre del equipo.');
   if(reverse>forward)side=1-side;
  }
  return selection(specific(rows,draw?'draw':dbl?'unbeaten':'win',side,draw?'Partido':e.sport==='tennis'?'Tenista':'Equipo'),code!=='12',.5);
 }
 t=t.replace(/\b(?:equipo |total )?local\b/g,strip(home.name)).replace(/\b(?:equipo |total )?visitante\b/g,strip(away.name));
 const named=e.teams.filter(team=>names(team).some(a=>contains(cleanName(t),a)));
 if(named.length===1){
  const side=e.teams.indexOf(named[0]);
  if(/\b(?:o empate|o empata|doble oportunidad)\b/.test(t))return selection(specific(rows,'unbeaten',side,'Equipo'),true,.5);
  const bare=t.replace(/\b(?:no|gana|ganador|victoria|equipo|del|el|a|favor|de)\b/g,' ').trim();
  if(nameScore(t,named[0])===4||/\b(?:gana|ganador|victoria)\b/.test(t)&&nameScore(bare,named[0])>=2&&!/primer set|ambos|goles|puntos|mas de|menos de|corners|remates|tarjeta/.test(t)){
   return selection(specific(rows,'win',side,e.sport==='tennis'?'Tenista':'Equipo'),!/\bno\b/.test(t),.5);
  }
 }
 const hasMarket=/gol|points?|puntos?|corners?|remate|tiro|disparo|part[e]|tiempo|rebote|asistenc|pts|triples?|yardas|juegos|games?|set|handicap|amarill|rojas?|falta|ace[s]?\b|anotan|marcan|btts|target|offsides?|fuera[s]? de juego|recepciones|empate|tie.break|porteria a cero|bloqueos|robos|tapones|pra|quiebres|pases|touchdowns|capturas/;
 if(!hasMarket.test(t)&&/\b(total|mas de|menos de|over|under)\b/.test(t)&&e.sport!=='tennis')t+=e.sport==='soccer'?' goles':' puntos';
 t=t.replace(/\bpoints\b/g,'puntos').replace(/\bgoals\b/g,'goles').replace(/\brebounds\b/g,'rebotes').replace(/\bassists\b/g,'asistencias').replace(/\btotal games\b/g,'juegos totales');
 if(!hasMarket.test(t))throw Error('Falta el mercado o no se reconoce al equipo. Prueba con «Más de 2,5 goles».');
 if(/\b(gana|ganador|victoria)\b/.test(t)&&!t.includes('primer set')||/\b(ambos|btts)\b/.test(t)&&/\d/.test(t))throw Error('Separa los mercados de esta apuesta para poder revisar sus condiciones.');
 let row;
 try{row=findRow(t,e,rows)}catch{throw Error('Falta identificar el equipo, jugador o mercado. Usa el nombre que figura en la cartelera.')}
 if(row?.key==='draw'&&!/^(?:no )?empate$/.test(t))throw Error('Revisa la condición de empate. Usa «Empate» o el código de doble oportunidad.');
 if(!row||row.key==='win')throw Error('No encuentro datos para ese jugador o mercado en este partido.');
 if(row.binary){
  if(/\d/.test(t))throw Error('Hay más de una condición en esta selección.');
  return selection(row,!/\b(no|ninguno)\b/.test(t),.5);
 }
 const nums=t.replace(/76ers|3pm/g,'').match(/[-+]?\d+(?:[.,]\d+)?/g)||[];
 const under=/\b(menos de|under|maximo)\b|[<≤]/.test(t),over=/\b(mas de|over|minimo|al menos)\b|[>≥]|\d\+/.test(t);
 if(nums.length!==1||under&&over||(!under&&!over&&row.key!=='margin'))throw Error('Indica una sola línea y dirección, por ejemplo «Más de 8,5 córners».');
 let line=Number(nums[0].replace(',','.'));
 if(!Number.isFinite(line)||!Number.isInteger(2*line)||Math.abs(line)>10000)throw Error('Solo se evalúan líneas enteras o de medio punto. Revisa el decimal.');
 if(row.key==='margin')return selection(row,true,-line);
 if(Number.isInteger(line)&&/≥|≤|al menos|minimo|maximo|\d\+/.test(t))line+=under?.5:-.5;
 if(line<0)throw Error('La línea de este mercado debe ser positiva.');
 if(row.category==='Partido'){
  const residue=cleanName(t.replace(/[\d.,]/g,' ').replace(/\b(total(?:es)?|de|del|en|el|la|partido|encuentro|mas|menos|over|under|minimo|maximo|al|entre|ambos|equipo[s]?|goles?|tiros?|disparos?|remates?|puerta|arco|a|marco|primer[a]?|segunda?|tiempo|parte|mitad|puntos?|pts|corners?|saques?|esquina|amarillas?|rojas?|tarjetas?|pases?|totales?|juegos?|games?|sets?|rebotes?|asistencias?|triples?|faltas?|yardas?|por|pase|carrera|offsides?|fuera[s]?|juego|recepcion|recepciones|ofensivos?|defensivos?)\b/g,' '));
  if(residue||/\b(?:equipo|jugador)\b/.test(t)||named.length===1&&!/\b(del partido|entre ambos|total del encuentro)\b/.test(t))throw Error('No pude distinguir el jugador o equipo del total del partido. Escribe el nombre tal como aparece en la cartelera.');
 }
 return selection(row,!under,line);
}
