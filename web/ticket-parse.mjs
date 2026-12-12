import {cleanName} from './trend-data.mjs';
import {addDays} from './model.mjs';
import {findRow} from './chat.mjs';

export const strip=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const contains=(all,part)=>part&&(' '+all+' ').includes(' '+part+' ');
const token=name=>cleanName(name).replace(/\b(cf|fc|afc|sc|club|ac|ud|cd|bk|nba|nfl)\b/g,' ').replace(/\s+/g,' ').trim();
const extraNames=new Map([
 ['psg','paris saint germain'],['man utd','manchester united'],['man city','manchester city'],['bayern munich','bayern munchen'],
 ['atletico madrid','atletico de madrid'],['inter milan','internazionale'],['barca','barcelona'],['la lakers','los angeles lakers'],
 ['okc thunder','oklahoma city thunder'],['la clippers','los angeles clippers']
]);
export const matchName=e=>e.teams.map(x=>x.name).join(' vs ');
const vs=/\s+(?:vs?\.?|contra|x|[-–—]|@)\s+(?=[^\d\s])/i;
const marketWords=/\b(mas|menos|over|under|ambos|btts|gana|ganador|victoria|goles?|corners?|puntos|pts|rebotes|handicap|empate|total|1x2|doble oportunidad|moneyline|primer set|sets|juegos|yardas|remates|ml)\b|[><≥≤]|\d\+/;
export function priceValue(raw){
 const str=String(raw??'').trim().replace(',','.');
 if(!/^\d{1,7}(?:\.\d{1,4})?$/.test(str))return null;
 const n=Number(str);
 return n>1&&n<1e7?n:null;
}
function normalized(s){
 return s.replace(/[‐‑–—]/g,'-').replace(/[^\S\n]+/g,' ').replace(/(\d)\s*([.,])\s*(?=\d)/g,'$1$2')
  .replace(/(\d)[.,]([0-9])[Oo](?=\s|$)/g,'$1.$20')
  .replace(/\b(de|over|under)\s*[il|][.,]([05])\b/gi,'$1 1.$2')
  .replace(/(?:^|\s)[liI|][.,](\d{1,2})\b/g,' 1.$1').replace(/\b(de)(\d)/gi,'$1 $2')
  .replace(/\b([Oo])[.,]([05])\b/g,'0.$2').replace(/\b(?:vs|v)\.?(?=\s)/gi,'vs')
  .replace(/\b(?:goles|corners|puntos|juegos|rebotes|sets)\s*[-:]\s*(?=(?:m[aá]s|menos|over|under))/gi,x=>x.replace(/[-:]/,' '))
  .replace(/[•|·]/g,' ').trim().replace(/\s+/g,' ');
}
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
const totalRx=/^(?:cuota[s]? (?:total|combinada|acumulada)|total (?:de )?(?:cuotas?|odds)|total odds|odds total|multiplicador|coeficiente total)\b/;
const skip=/^(?:(?:apuesta|boleto|ticket) (?:combinada?|simple|multiple|sencilla)|combinada|simple|sencilla|multiple|bet slip|selecciones|reutilizar|en vivo|hoy\b|manana\b|(?:bet id|compartir|cobrar|boleto n|retirar|apuesta gratis|importe|id|saldo|dinero|pago|premio|apuesta total|total (?:de (?:la )?apuesta|a pagar|a cobrar|apostado|ganancias?|estimado|invertido)|apostado|apuesta de|posible|ganancia|retorno|cobro|cash out|beneficio|potencial|bono|stake|monto|bs|bob|usd|eur|codigo|fecha|cerrar apuesta|mi cuenta|1xbet|metabet|micasino)\b|\d{1,2}[:/]\d{2}\b)/;
function extractPrice(s){
 const m=/(?:^|\s|(?=@))(?:(?:cuota|odds|precio|@)\s*[:=]?\s*)?(\d{1,4}[.,]\d{1,3})\s*$/i.exec(s);
 if(!m)return {s};
 const head=s.slice(0,m.index).trim();
 if(head&&!/cuota|odds|precio|@/i.test(m[0])&&!/\d[.,]\d/.test(head)&&(/(?:\b(?:over|under|mas|menos|de|linea|total|handicap)|[<>≥≤])\s*$/i.test(strip(head))||m[1].split(/[.,]/)[1].length===1))return {s};
 return {s:head,price:m[1].replace(',','.')};
}
export function parseTicket(raw,baseDate=''){
 const lines=String(raw||'').slice(0,12000).split(/\r?\n/).map(normalized).filter(Boolean);
 let total='',event='',pieces=[],price='',expectTotal=false,expected=0,date='',after=false;
 const legs=[];
 function flush(){
  if(!pieces.length&&!price)return;
  const market=pieces.join(' ').trim();
  legs.push({event,market,price,...(date?{date}:{})});
  if(after)event='';
  pieces=[];price='';date='';
 }
 for(let line of lines){
  let t=strip(line);
  if(baseDate){
   const stamp=t.match(/(?:^|\s)([0-3]?\d)[/.]([01]?\d)[/.](20\d\d)(?=$|\s)/);
   if(stamp){
    const candidate=stamp[3]+'-'+stamp[2].padStart(2,'0')+'-'+stamp[1].padStart(2,'0');
    if(Number.isFinite(Date.parse(candidate))&&new Date(candidate).toISOString().startsWith(candidate)){
     date=candidate;
     line=line.replace(stamp[0],' ').trim();
    }
   }else if(/^(?:hoy|manana)(?:\s|$)/.test(t)){
    date=t.startsWith('hoy')?baseDate:addDays(baseDate,1);
    line=line.replace(/^\S+\s*/,'');
   }
   line=line.replace(/(?:^|\s)[0-2]?\d:[0-5]\d(?:\s*(?:am|pm))?\b/ig,' ').trim();
   if(!line)continue;
   t=strip(line);
  }
  const count=t.match(/(\d{1,2})\s*(?:selecciones|apuestas|pronosticos|eventos)/);
  if(count)expected=Number(count[1]);
  if(expectTotal&&priceValue(line)){total=line.replace(',','.');expectTotal=false;continue}
  expectTotal=false;
  if(totalRx.test(t)){
   flush();total=t.match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(',','.')||'';expectTotal=!total;continue;
  }
  if(skip.test(t)||count||/^(?:[$€]|(?:total|cuota|odds|mercado|resultado final|partido)\s*$)/.test(t))continue;
  line=line.replace(/^(?:\d+[.)]\s+|[✓✔✗×]+\s*|(?:partido|evento|mercado|selecci[oó]n)\s*:\s*)/i,'');
  const prefix=line.match(/^(\d+[.,]\d{2,3})\s+(.+)$/);
  const parsed=prefix&&marketWords.test(strip(prefix[2]))?{price:prefix[1].replace(',','.'),s:prefix[2]}:extractPrice(line);
  line=parsed.s;
  const split=line.split(vs),left=strip(split[0]),right=strip(split[1]);
  const isMarket=marketWords.test(left)||/^(?:ambos marcan|si|no|mas de |menos de |over |under |ganador|doble oportunidad|goles|puntos|handicap|corners|rebotes)/.test(right);
  if(vs.test(line)&&!isMarket){
   if(event&&pieces.length)flush();
   if(!event&&price&&pieces.length)after=true;
   const sep=line.match(vs),from=line.indexOf(sep[0])+sep[0].length;
   const match=strip(line.slice(from)).match(/\s+(?=(?:mas |menos |over |under |gana |ambos |btts|empate|total |doble oportunidad|handicap|moneyline|1x2|goles |puntos |corners |[<>]))/);
   event=match?line.slice(0,from+match.index):line;
   line=match?line.slice(from+match.index).trim():'';
   if(price&&pieces.length)flush();
  }
  if(line){
   if(isMarket)line=line.replace(/\s+-\s+/g,' ');
   if(price&&pieces.length&&marketWords.test(strip(line))&&!/^(?:total|ganador|doble oportunidad|1x2)\b/.test(strip(pieces.join(' '))))flush();
   pieces.push(line);
  }
  if(parsed.price){
   if(price&&pieces.length)flush();
   price=parsed.price;
   if(event&&pieces.length)flush();
  }
 }
 flush();
 if(!legs.length&&event)legs.push({event,market:'',price:''});
 if(legs.length===1&&!legs[0].price&&total)legs[0].price=total;
 return {legs,total,expected};
}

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
 if(!t)throw Error('Falta la selección. Indica el mercado y su línea.');
 if(/\b(anotador|marcador exacto|asiatic[oa]|clasifica|prorroga|penal(?:es|tis)?|sin empate|draw no bet|dnb|mitad final|descanso final|primer gol|primero en|especial|empate no valido|constructor|combinad[oa]|cuarto|periodo|tarjetas(?! (?:amarilla|roja)))\b/.test(t))throw Error('Esta modalidad tiene reglas propias. No la sustituí por un mercado parecido.');
 const [home,away]=e.teams;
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
