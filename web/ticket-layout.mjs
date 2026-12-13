import {addDays} from './model.mjs';
export const strip=text=>String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export const vs=/\s+(?:vs?\.?|contra|x|[-–—]|@)\s+(?=[^\d\s]|\d+[. ]+\p{L}|\d+\p{L})/iu;

export function priceValue(raw){
 const str=String(raw??'').trim().replace(',','.');
 if(!/^\d{1,7}(?:\.\d{1,4})?$/.test(str))return null;
 const n=Number(str);
 return n>1&&n<1e7?n:null;
}
function normalized(s){
 return s.replace(/(\d)\s*[’']\s*([0-9]{2})$/g,'$1.$2')
  .replace(/(?:^|\s)[x×@]\s*(\d+[,.]\d{2,3})\s*$/i,' @$1')
  .replace(/(?:^|\s)[\[(](\d+[.,]\d{2,3})[\])]\s*$/,' $1')
  .replace(/(?:^|\s)[×✕✖✗☒ⓧ]\s*$/,'')
  .replace(/\b1\s*[xх×]\s*2[.:]?\s*(?=[12Xx]\b)/gi,'1X2 ')
  .replace(/(\d+[.,]\d)\s*(?=[@])/, '$1 ')
  .replace(/\b((?:m[aá]s|menos)\s+de\s+\d+[.,]\d)(?=\d[.,]\d\d\b)/gi,'$1 ')
  .replace(/[‐‑–—]/g,'-').replace(/[^\S\n]+/g,' ').replace(/(\d)\s*([.,])\s*(?=\d)/g,'$1$2')
  .replace(/(\d)[.,]([0-9])[Oo](?=\s|$)/g,'$1.$20')
  .replace(/\b(de|over|under)\s*[il|][.,]([05])\b/gi,'$1 1.$2')
  .replace(/(?:^|\s)[liI|][.,](\d{1,2})\b/g,' 1.$1').replace(/\b(de)(\d)/gi,'$1 $2')
  .replace(/\b([Oo])[.,]([05])\b/g,'0.$2').replace(/\b(?:vs|v)\.?(?=\s)/gi,'vs')
  .replace(/\b(?:goles|corners|puntos|juegos|rebotes|sets)\s*[-:]\s*(?=(?:m[aá]s|menos|over|under))/gi,x=>x.replace(/[-:]/,' '))
  .replace(/[•|·]/g,' ').trim().replace(/\s+/g,' ');
}
const totalRx=/^(?:cuota[s]? (?:total|combinada|acumulada)|total (?:de )?(?:cuotas?|odds)|total odds|odds total|multiplicador|coeficiente total)\b/;
const skip=/^(?:(?:apuesta|boleto|ticket) (?:combinada?|simple|multiple|sencilla)|combinada|simple|sencilla|multiple|bet slip|selecciones|reutilizar|en vivo|hoy\b|manana\b|(?:bet id|compartir|cobrar|boleto n|retirar|apuesta gratis|importe|id|saldo|dinero|pago|premio|apuesta total|total (?:de (?:la )?apuesta|a pagar|a cobrar|apostado|ganancias?|estimado|invertido)|apostado|apuesta de|posible|ganancia|retorno|cobro|cash out|beneficio|potencial|bono|stake|monto|bs|bob|usd|eur|codigo|fecha|cerrar apuesta|mi cuenta|1xbet|metabet|micasino)\b|\d{1,2}[:/]\d{2}\b)/;
// A page can be segmented into a column of names and a column of prices.
// Use the word rectangles, never the order of the blocks returned by OCR.
const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)]||1;
const union=(rows,pad=0)=>({
 x0:Math.max(0,Math.min(...rows.map(r=>r.x0))-pad),x1:Math.min(1,Math.max(...rows.map(r=>r.x1))+pad),
 y0:Math.max(0,Math.min(...rows.map(r=>r.y0))-pad),y1:Math.min(1,Math.max(...rows.map(r=>r.y1))+pad)
});
export const fullPage={x0:0,x1:1,y0:0,y1:1};
export function spatialRows(tsv,width,height,region=fullPage,symbol){
 const words=[];
 for(const line of String(tsv||'').split('\n')){
  const fields=line.split('\t');
  if(fields[0]!=='5'||fields.length<12)continue;
  const [x,y,w,h,confidence]=fields.slice(6,11).map(Number);
  const text=fields.slice(11).join(' ').trim();
  if(!text||!(w>0&&h>0)||![x,y,confidence].every(Number.isFinite))continue;
  if(/^[|_~—•]+$/.test(text)||h>height*.75&&w<width*.05)continue;
  words.push({x0:x,y0:y,x1:x+w,y1:y+h,cy:y+h/2,h,text,confidence});
 }
 const size=median(words.filter(w=>/[\d\p{L}]/u.test(w.text)).map(w=>w.h));
 const lines=[];
 for(const w of words.sort((a,b)=>a.cy-b.cy||a.x0-b.x0)){
  if(w.h>size*3.3&&w.confidence<45||w.h<size*.15&&w.text.length>2)continue;
  const prev=lines.at(-1);
  if(!prev||Math.abs(w.cy-prev.cy)>Math.max(size*.45,Math.min(w.h,prev.h)*.54)){
   lines.push({cy:w.cy,h:w.h,words:[w]});continue;
  }
  prev.words.push(w);
  prev.cy=median(prev.words.map(v=>v.cy));
  prev.h=median(prev.words.map(v=>v.h));
 }
 const X=x=>region.x0+(region.x1-region.x0)*x/width;
 const Y=y=>region.y0+(region.y1-region.y0)*y/height;
 // Detect two independent lists only when there are full fixtures on both sides.
 // A normal price column alone must never cause such a split.
 const paired=[];
 for(const line of lines){
  const ordered=line.words.sort((a,b)=>a.x0-b.x0);
  for(let k=1;k<ordered.length;k++){
   const l=ordered[k-1].x1,r=ordered[k].x0;
   if(r-l<Math.max(size*1.25,width*.045)||r<width*.4||l>width*.6)continue;
   const left=ordered.slice(0,k).map(w=>w.text).join(' '),right=ordered.slice(k).map(w=>w.text).join(' ');
   if(splitEvent(left).event&&splitEvent(right).event)paired.push(Math.max(l,Math.min(width*.5,r-1)));
  }
 }
 const cut=paired.length?median(paired):0;
 const slices=cut?[0,1].map(side=>lines.map(line=>({...line,words:line.words.filter(w=>((w.x0+w.x1)/2<cut?0:1)===side)})).filter(line=>line.words.length)):[lines];
 const out=[];
 for(const [column,slice] of slices.entries())for(const line of slice){
  const tokens=line.words.filter(w=>!symbol||!symbol(w)).sort((a,b)=>a.x0-b.x0);
  if(!tokens.length)continue;
  const lead=tokens[0];
  const headingAfterIcon=/^(?:handicap|doble (?:oportunidad|posibilidad)|total de)\b/.test(strip(tokens.slice(1,4).map(w=>w.text).join(' ')));
  if(tokens.length>1&&(lead.confidence<55||headingAfterIcon)&&lead.text.length<=2&&lead.x0<width*.2&&
    !/\d|^vs?$/i.test(lead.text)&&isHeader(tokens.slice(1).map(w=>w.text).join(' ')))tokens.shift();
  const last=tokens.at(-1),before=tokens.at(-2);
  const numericEdge=!!before&&last.x0>width*.68&&last.x0-before.x1>size*1.4&&/^\d{3,4}$/.test(last.text);
  const close=!!before&&last.x0>width*.82&&last.x0-before.x1>size*1.4&&/^[xх×✕]$/i.test(last.text);
  const right=!!before&&last.x0>width*.60&&last.x0-before.x1>size*1.3&&/^[(@]?[0-9lIOo]+[,.][\dOoIl]{1,3}\)?$/.test(last.text);
  const visible=tokens.filter(w=>/[\p{L}\d]/u.test(w.text));
  if(!visible.length&&!/^(vs?|[-–—])$/i.test(last.text))continue;
  const nums=visible.filter(w=>/\d/.test(w.text));
  const text=tokens.map(w=>w.text).join(' ');
  const x0=X(tokens[0].x0),x1=X(last.x1);
  const y0=Y(Math.min(...tokens.map(w=>w.y0))),y1=Y(Math.max(...tokens.map(w=>w.y1)));
  const previous=out.at(-1)?.column===column?out.at(-1):null;
  out.push({text,x0,x1,y0,y1,right,close,column,gap:previous?(y0-previous.y1)/(Y(size)-Y(0)):0,
   numericEdge,confidence:visible.reduce((a,b)=>a+b.confidence,0)/Math.max(1,visible.length),
   numeric:Math.min(100,...nums.map(w=>w.confidence))});
 }
 return out;
}

const funds=/^(?:cobrar|cashout|saldo disponible|ganancia maxima|posibles ganancias|ganancia estimada|ganancias previstas|valor apostado|pozo|a ganar|monto|impuesto|saldo|importe|retorno|pago|beneficio|premio|ganancias?|ganaras|ganaria|total (?:pagado|a pagar|ganado|apostado|de (?:la )?apuesta)|inversion|apuesta (?:total|de |minima|maxima)|apostar|cash ?out|bonificacion|posible (?:pago|retorno|ganancia)|(?:monto|valor) de apuesta|(?:dinero|apuesta) en juego|depositar|apuesta$|stake|balance|payout|potential (?:win|return))\b/;
const decorations=/^(?:(?:futbol|baloncesto|basquetbol|tenis|deportes?|soccer|basketball|partidos?|eventos?|mercados?|seleccion(?:es)?|mi boleto|cupon|mi apuesta|mis apuestas|boleto|en directo|programado|abiert[oa]|cerrad[oa]|en curso|prematch|prepartido|pendiente|en espera|liga de campeones|u?efa champions league|premier league|nba|nfl|la ?liga|serie a|liga 1|bundesliga|ligue 1|atp|wta|aceptar cambios|eliminar|borrar todo|cuotas?|odds|resultado final|tiempo reglamentario|apuestas deportivas)(?:\s+[\d()/:.-]+)?|(?:futbol|baloncesto|tenis|nba|nfl|atp|wta)\s*(?:\/|>|»|\|).+|[0-9]{5,}|[0-9]+:[0-9]+)$/;
const mark=/\b(mas|menos|superior|inferior|over|under|ambos|btts|gana|ganara|ganador|victoria|goles?|corners?|puntos|pts|rebotes|asistencias|tarjetas?|amarillas|handicap|empate|total(?:es)?|1x2|doble oportunidad|moneyline|sets?|juegos|yardas|remates|tiros|saques|aces|triples|ml|equipo \d)\b|[><≥≤]|\d\+/;
const direction=/(?:\b(?:mas|menos|over|under|superior|inferior|al menos)\b|[<>≥≤]|\d\+)/;
const heading=/^(?:el )?(?:total(?:es)?(?: de)?(?: (?:goles|puntos|corners|saques de esquina|juegos|sets|rebotes|tarjetas|remates|tiros))?(?: del partido)?|(?:goles|puntos|juegos|sets|corners|rebotes|tarjetas)(?: totales)?|mercado|1\s*x\s*2|ganador(?: del (?:partido|encuentro))?|resultado (?:del partido|final)|doble (?:posibilidad|oportunidad)|ambos (?:equipos )?(?:marcan|anotan)|btts|mas[/ ]menos|handicap|moneyline|victoria)$/;
const choice=/^(?:[12x]|1x|x2|2x|x1|12|si|no|empate|local|visitante|[12] (?:local|visitante))$/;
const amount=/^(?:@|cuota\s*[:=]?|odds\s*[:=]?)?\s*(\d{1,4}[.,]\d{1,3})$/i;
const dots=v=>v.replace(',','.');
function pricePart(text,right){
 const whole=amount.exec(text);
 if(whole)return {value:dots(whole[1]),body:'',solo:true};
 const prefix=/^(\d{1,3}[.,]\d{2,3})\s+(.+)$/.exec(text);
 if(prefix&&mark.test(strip(prefix[2]))&&!/^(?:goles|puntos|juegos|corners|sets)$/i.test(strip(prefix[2])))return {value:dots(prefix[1]),body:prefix[2]};
 const tail=/(?:^|\s|(?=@))(?:(?:cuota|odds|precio|@)\s*[:=]?\s*)?(\d{1,4}[.,]\d{1,3})\s*$/i.exec(text);
 if(!tail)return {body:text};
 const body=text.slice(0,tail.index).trim();
 const explicit=/cuota|odds|precio|@/i.test(tail[0]);
 const endsInRule=/(?:\b(?:over|under|mas|menos|de|linea|total|handicap|superior|inferior)|[<>≥≤])\s*$/i.test(strip(body));
 if(!explicit&&!/\d[.,]\d/.test(body)){
  if(endsInRule&&!right||tail[1].split(/[.,]/)[1].length===1&&!right)return {body:text};
  if(!right&&/^[+-]?\d+[.,](?:50|00)$/.test(tail[1])&&direction.test(strip(body)))return {body:text};
 }
 return {body,value:dots(tail[1])};
}
function splitEvent(text){
 const line=text.replace(/^([\p{L} .]{2,}\p{L})-(\p{L}[\p{L} .]{2,})$/u,'$1 - $2').replace(/\s*(?:–|—|−)\s*/g,' - ').replace(/\s+vs\.?\s*/i,' vs ');
 const parts=line.match(vs);
 if(!parts)return {};
 const left=line.slice(0,parts.index).trim(),right=line.slice(parts.index+parts[0].length).trim();
 if(!left||!right||mark.test(strip(left))||choice.test(strip(left))||/^(?:ambos|si|no|mas|menos|over|under|ganador|doble oportunidad|handicap|total(?:es)?|goles|puntos|corners|remates|tiros|rebotes|1x2)\b/.test(strip(right)))return {};
 const m=strip(right).match(/\s+(?=(?:mas |menos |over |under |gana(?:dor)? |ambos |btts|empate|total |doble oportunidad|handicap|moneyline|1x2|goles |puntos |corners |[<>]))/);
 const away=(m?right.slice(0,m.index):right).replace(/\s+[-:]$/,'').trim();
 if(!/\p{L}/u.test(left)||!/\p{L}/u.test(away))return {};
 return {event:left+parts[0]+away,body:m?right.slice(m.index).trim():''};
}
function stripStamp(line,baseDate){
 let date='';
 const dayMark=strip(line).match(/(?:^|\s)([0-3]?\d)[/.]([01]?\d)[/.](20\d\d)(?=$|\s)/);
 if(dayMark){
  const iso=dayMark[3]+'-'+dayMark[2].padStart(2,'0')+'-'+dayMark[1].padStart(2,'0');
  if(Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().startsWith(iso)){
   date=iso;line=line.replace(dayMark[0],' ').trim();
  }
 }
 if(baseDate&&/^(?:hoy|manana)(?:\s|,|$)/.test(strip(line))){
  date=strip(line).startsWith('hoy')?baseDate:addDays(baseDate,1);
  line=line.replace(/^\S+\s*/,'');
 }
 line=line.replace(/(?:^|\s)\d{1,2}[/]\d{1,2}(?=\s+\d{1,2}:\d{2})/g,' ').replace(/(?:^|\s)[0-2]?\d:[0-5]\d(?:\s*(?:am|pm))?\b/ig,' ').trim();
 return {date,line};
}
const sportLine=/^(?:(?:futbol(?: americano)?|baloncesto|tenis|basquetbol|soccer|basketball|nba|nfl|atp|wta)\s*[.,:/>|»–-]\s*|(?:espana|inglaterra|francia|italia|bolivia|alemania|brasil|argentina|estados unidos|eua|ee ?uu|europa)\s*[.,:/>|»–-]\s*(?:la ?liga|liga|primera|division|serie|premier|champions|bundesliga|nba|nfl|ligue)|(?:fecha de apuesta|mis boletos|compartir boleto|boleta|codigo de apuesta|betslip|cerrado|cuenta|mi cupon|resumen de apuesta|eliminar selecciones|apuesta combinada|enviar apuesta)\b)/;
const pairKey=s=>strip(s).replace(/[^a-z0-9 ]+/g,' ').replace(/\b(fc|cf|sc|ac)\b/g,' ').replace(/\s+/g,' ').trim();
function alignNames(units,events){
 const pairs=new Map();
 function insert(key,label){
  if(!pairs.has(key))pairs.set(key,label);
  else if(pairs.get(key)!==label)pairs.set(key,null);
 }
 for(const e of events){
  if(e.teams?.length!==2)continue;
  for(const [a,b] of [e.teams,[e.teams[1],e.teams[0]]]){
   const first=[pairKey(a.name),pairKey(a.short)],last=[pairKey(b.name),pairKey(b.short)];
   for(const x of first)for(const y of last)if(x.length>=3&&y.length>=3&&x!==y)insert(x+' '+y,a.name+' vs '+b.name);
  }
 }
 for(let i=0;i<units.length;i++){
  const a=units[i],b=units[i+1];
  if(!anonymousName(a))continue;
  const exact=pairs.get(pairKey(a.body));
  if(exact){a.event=exact;a.body='';a.inferred=true;continue}
  if(!anonymousName(b)||a.price&&b.price)continue;
  const pair=pairs.get(pairKey(a.body+' '+b.body));
  const next=units[i+2],last=units[i-1];
  const twoNames=!a.price&&!b.price&&a.body.length<56&&b.body.length<56&&
    (next?.selection||next?.category)&&(!last||last.price||last.solo||last.date&&!last.body)&&
    !units.some(u=>u.event&&!u.inferred)&&!/\d|[:/]/.test(a.body+b.body);
  if(!pair&&!twoNames)continue;
  a.event=pair||a.body+' vs '+b.body;a.inferred=true;
  a.body='';a.price=a.price||b.price;a.date=a.date||b.date;
  if(Number.isFinite(a.src.y0)&&Number.isFinite(b.src.y0))a.src={...a.src,...union([a.src,b.src])};
  units.splice(i+1,1);
 }
}
// Mobile builders put badges, delete icons and the price of the whole card in
// separate columns. Keep the original OCR rows for the editor and alternate reads.
const builderHeading=/^(?:doble (?:oportunidad|posibilidad)|handicap|(?:total(?:es)?(?: de)? )?(?:goles?|corners?|saques? de esquina|tiros?|remates?|disparos?|faltas?|tarjetas?|puntos|rebotes|asistencias|triples?|juegos|sets|yardas|aces|paradas))\b/;
const signedLine=/(?:^|[\s(])[+-]\s*\d+(?:[,.]\d+)?\s*\)?$/;
function isHeader(body){
 const text=strip(body).replace(/^.+?\s+[-–—]\s+(?=total(?:es)?\b|remates|tiros|corners)/,'');
 return builderHeading.test(text)&&!direction.test(text)&&!signedLine.test(body)&&!/\d[.,]\d/.test(body);
}
function mobileRows(rows){
 const clean=[],list=rows.map(r=>({...r,text:r.text.trim()}));
 let badge;
 for(let i=0;i<list.length;i++){
  const row=list[i],next=list[i+1];
  let s=row.text.replace(/^[|*•▪■·●○◉›✓★⚽🏀🎾👕#~\s]+/u,'').replace(/\s*[✕✗✖×]\s*$/,'').trim();
  // A secondary pass sometimes loses the point in a small price. Keep
  // the match intact, but never reinsert a decimal by guessing its position.
  if(/\s(?:vs?|contra)\.?\s+\d{3,4}$/i.test(s)||(row.numericEdge||/\s{3,}\d{3,4}$/.test(s))&&vs.test(s)){
   row.unclearPrice=s.split(/\s/).at(-1);
   s=s.replace(/\s+\d{3,4}$/,'');
  }
  if(Number.isFinite(row.y0))s=s.replace(/^(?:[|*]?[a-z]{1,2})\s+(?=(?:h[aá]ndicap|doble (?:oportunidad|posibilidad)|total de)\b)/i,'');
  const n=strip(s);
  if(!s||/^(?:limpiar todo|borrar selecciones|ganar\s*[: ]|individual\s+multiple|eliminar todo|anadir seleccion|realizar apuesta|aceptar cambios)/.test(n))continue;
  // The numerator of "BB 3/10" counts markets of this match, not the entire slip.
  const count=n.match(/(?:^|\s)(\d{1,2})\s*\/\s*(?:10|1o|[2-9]|1[1-9]|20)(?:\s*[x×]?)?$/);
  const markBB=/^(?:.{0,5}\b(?:bb|bet ?builder)\b|crea(?:r)? (?:tu )?apuesta\b)/.test(n);
  const nextGame=next&&/(?:\s(?:vs?|contra)\.?(?:\s|$)|\s[-–—]\s)/i.test(next.text);
  if((markBB&&!vs.test(s)&&!mark.test(n)&&!/\d+[.,]\d+/.test(s))||
    (count&&nextGame&&n.length<=20&&Number(count[1])<=10&&n!==count[0]&&!/\d{1,2}:\d{2}/.test(s))){
   badge={size:count?Number(count[1]):0};continue;
  }
  if(nextGame&&/^(?:[o0](?:[o)]|$|\s+(?:[^\s]{1,4}\s+)?[x*o])|[o0]\s*[([]?\s*(?:bb|eb|ei|e)\s*[\])x*]*)$/i.test(n))continue;
  if(nextGame&&n.length<=14&&!amount.test(n)&&!mark.test(n)&&!choice.test(n)&&
    /^(?:[^\d\s]{1,2}\s+){1,3}(?:[023456789]|\d10|[ox])(?:\s*x)?$/.test(n))continue;
  if(!/[\p{L}\d]/u.test(s)&&!/^[-–—@]$/.test(s))continue;
  if(/^\s*[xX]\s*$/.test(s)&&row.x0>.8&&row.x1>.91&&clean.length&&isHeader(clean.at(-1).text))continue;
  if((row.close||isHeader(s)||badge||/^(?:suplente|sustituto)/.test(n))&&!/^1\s*x\s*2/i.test(s))
    s=s.replace(/\s+[xхX✗]\s*$/,'');
  s=s.replace(/^(?:[^\p{L}\d\s+(-]{1,3}\s+)+(?=\p{L})/u,'')
     .replace(/\b(empate)o\s+/i,'$1 o ').replace(/\bc[oó]mers\b/ig,'córners');
  if(!s)continue;
  const hasGame=/\s(?:vs?|contra)\.?(?:\s|$)|\s[-–—]\s/i.test(s);
  clean.push({...row,text:s,...(badge&&hasGame?{badge}:{})});
  if(hasGame||mark.test(n))badge=undefined;
 }
 return clean;
}
function mergedRow(span,text){
 const rect=span.every(x=>Number.isFinite(x.y0))?union(span):{};
 return {...span[0],...rect,text,right:span.some(x=>x.right),wrapped:true,
  numeric:Math.min(...span.map(x=>x.numeric??100)),confidence:Math.min(...span.map(x=>x.confidence??100))};
}
// A single event name can wrap on a phone. Only join across an explicit separator.
function joinFixtureRows(rows){
 const result=[];
 const name=s=>s&&/\p{L}/u.test(s)&&!mark.test(strip(s))&&!vs.test(s)&&!funds.test(strip(s))&&!skip.test(strip(s))&&!decorations.test(strip(s));
 const sep=/^(?:[-–—]|vs?\.?|contra|@)$/i;
 for(let i=0;i<rows.length;i++){
  const a=rows[i],b=rows[i+1],c=rows[i+2];
  // In a narrow header the second team often falls BELOW the right-aligned price.
  const first=pricePart(normalized(a.text),a.right);
  if(first.value&&/\s(?:vs?\.?|contra|[-–—@])$/i.test(first.body)&&name(first.body)&&name(b?.text)&&
    !(b.gap>2.5)&&!pricePart(normalized(b.text),b.right).value&&!b.badge){
   result.push(mergedRow([a,b],first.body+' '+b.text+' @'+first.value));
   i++;continue;
  }
  const ending=/\s(?:[-–—]|vs?\.?|contra|@)$/i.test(a.text.trim());
  if(ending&&b&&amount.test(b.text)&&name(a.text)&&name(c?.text)&&!(b.gap>2.5)&&!(c.gap>2.5)&&
    !pricePart(normalized(c.text),c.right).value&&!c.badge){
   result.push(mergedRow([a,b,c],a.text+' '+c.text+' @'+b.text.match(amount)[1]));
   i+=2;continue;
  }
  const leading=b&&/^(?:[-–—]|vs?\.?|contra|@)\s/i.test(b.text.trim());
  const alone=b&&sep.test(b.text.trim());
  const right=alone?c:b;
  if((ending||leading||alone)&&name(a.text)&&name(right?.text)&&!(b.gap>2.5)&&!(right.gap>2.5)){
   const span=[a,b,...(alone?[c]:[])];
   result.push(mergedRow(span,span.map(x=>x.text).join(' ')));
   i+=span.length-1;
  }else result.push(a);
 }
 return result;
}
function collect(rows,baseDate,events){
 const units=[],notes=[];
 let total='',expected=0,expectTotal=false,skipAmount=false,footer=false,countsGroups=false;
 for(const src of joinFixtureRows(mobileRows(rows))){
  let line=normalized(src.text.replace(/[−–—]/g,' - ').replace(/^\s*(?:[●○◉•›✓✔✗×✕★✪⚽🏀🎾✅⏱>]|[([{]?\d{1,2}[.)\]]\s+)\s*/u,''))
   .replace(/^(?:partido|evento|mercado|selecci[oó]n)\s*:\s*/i,'')
   .replace(/^(?:[|•_*#~]+|[×✕✓✔])\s*/,'').replace(/\s*[|•_*~✓✔×]+$/,'').trim();
  if(!line)continue;
  let n=strip(line);
  if(sportLine.test(strip(src.text)))continue;
  const counter=n.match(/\b(\d{1,2})\s*(?:selecciones|apuestas|pronosticos|eventos|partidos)\b/)||n.match(/^(?:combinada|selecciones|multiple|cupon)\s*[(·:]?\s*(\d{1,2})\s*\)?$/);
  if(counter){
   expected=Number(counter[1]);
   countsGroups=/partidos|eventos|^(?:combinada|multiple|cupon)\b/.test(n)&&!/selecciones/.test(n);
   continue;
  }
  if(expectTotal&&amount.test(line)){total=dots(line.match(amount)[1]);expectTotal=false;continue}
  expectTotal=false;
  if(totalRx.test(n)||/^(?:cuota final|coeficiente combinado|cuotas combinadas|total de la cuota|total combinado|cuota multiplicada)\b/.test(n)){
   const value=n.match(/\d+[.,]\d{1,4}/)?.[0];
   if(value&&total&&Number(total)!==Number(dots(value)))notes.push('Hay más de una cuota total. Revisa el importe final.');
   total=value?dots(value):'';expectTotal=!value;footer=units.length>0;continue;
  }
  if(funds.test(n)||/^(?:c[oó]digo|id|referencia|ticket n|n[ro°]+\.? (?:de )?(?:ticket|apuesta))\b/.test(n)){
   skipAmount=true;continue;
  }
  if(skipAmount&&/^(?:[+$€-]|[\d.,\s]+$|bs\.?|bob\b|usd\b)/i.test(n))continue;
  skipAmount=false;
  if(/(?:^|\s)(?:bs\.?|bob|usd|eur|\$|€)(?=\s|\d|$)/i.test(n)&&!mark.test(n))continue;
  const stamp=stripStamp(line,baseDate);line=stamp.line;
  if(!line){if(stamp.date)units.push({src,date:stamp.date,body:''});continue}
  n=strip(line);
  if(skip.test(n)||decorations.test(n)||/^[^a-z0-9]+$/.test(n)||/^(?:aceptar|cambiar cuota|realizar apuesta|añadir|multiples|eliminar todo|apuestas? (?:abiertas?|deportivas?)|ganancias potenciales)\b/.test(n))continue;
  const compact=/^[\p{L} .]{2,}\p{L}-\p{L}[\p{L} .]{2,}$/u.test(line);
  const parsed=pricePart(line,src.right);
  const fixture=splitEvent(parsed.body);
  if(footer&&!fixture.event&&!mark.test(n))continue;
  if(fixture.event)footer=false;
  const body=(fixture.body??parsed.body).replace(/\s+-\s+/g,' ').replace(/^[\s:]+|[\s:]+$/g,'').trim();
  const b=strip(body);
  const category=heading.test(b)||/^(?:total(?: de)? (?:goles|corners|puntos|juegos|sets)|(?:goles|corners|puntos|juegos|sets) totales) \d+(?:[,.]\d)?$/.test(b);
  const selection=direction.test(b)||choice.test(b)||mark.test(b)&&!category||signedLine.test(body);
  const altered=/[lIiO|][.,]\d|\d[.,]\d?[Oo]\b/.test(src.text);
  units.push({src,event:fixture.event,inferred:!!(fixture.event&&compact),body,price:parsed.value,solo:parsed.solo,date:stamp.date,category,selection,altered});
 }
 // Where an over/under instruction wraps before its line, the first isolated
 // half point is part of the market, not a second price.
 for(let i=1;i<units.length;i++){
  const prev=units[i-1],u=units[i];
  if(u.solo&&/^\d+\.(?:5|50)$/.test(u.price)&&/(?:mas de|menos de|over|under|mayor a|menor a|[<>])$/.test(strip(prev.body))&&!u.src.right){
   prev.body+=' '+u.price;
   if(Number.isFinite(prev.src.y0)&&Number.isFinite(u.src.y0))prev.src={...prev.src,...union([prev.src,u.src])};
   prev.altered||=u.altered;
   units.splice(i--,1);
  }
 }
 // Resolve a multi-line heading before deciding where one selection ends.
 // A label such as "Remates [jugador] y suplente" modifies the following line.
 for(let i=0;i<units.length;i++){
  const u=units[i];
  if(u.event||!(isHeader(u.body)||isHeader(u.src.text)))continue;
  const span=[u];
  let j=i+1;
  while(j<i+3&&anonymousName(units[j])&&!units[j].price&&!(units[j].src.gap>1.7)&&
   !/^(?:handicap|doble)/.test(strip(u.body)))span.push(units[j++]);
  const pick=units[j];
  if(!pick||pick.event||!(pick.selection||signedLine.test(pick.body))||pick.src.gap>2.5)continue;
  if(!direction.test(strip(pick.body))&&!signedLine.test(pick.body)&&!choice.test(strip(pick.body))&&!/\bempate\b/.test(strip(pick.body)))continue;
  if(span.length>1){
   u.body=span.map(x=>x.body).join(' ');
   u.src=mergedRow(span.map(x=>x.src),u.body);
   units.splice(i+1,span.length-1);
  }
  u.category=true;u.selection=false;
 }
 alignNames(units,events);
 // A run of detached prices has lost the alignment of the page. Do not zip it to events by index.
 for(let i=0;i<units.length;i++){
  const row=units[i];
  if(row.solo&&(units[i-1]?.solo||units[i+1]?.solo))row.detached=true;
 }
 return {units,total,expected,notes,countsGroups};
}
const meaningful=group=>group.some(r=>r.event||r.selection||r.price||r.category);
function partition(units,order){
 const groups=[];let group=[];
 function flush(){
  if(meaningful(group))groups.push(group);
  group=[];
 }
 for(const u of units){
  if(u.event&&order==='top')flush();
  group.push(u);
  if(u.event&&order==='bottom')flush();
 }
 flush();
 return groups;
}
// A visible gap may divide cards that use different reading orders. Require
// a separate game and its selection on both sides, never just a pair of prices.
function byCard(units,expected){
 const anchors=units.flatMap((u,i)=>u.event?[i]:[]);
 if(anchors.length<2||anchors.length>16)return;
 const cuts=[0];
 for(let i=1;i<anchors.length;i++){
  const first=anchors[i-1],last=anchors[i];
  const gaps=[];
  for(let j=first+1;j<=last;j++)gaps.push({index:j,size:units[j].src.gap||0});
  gaps.sort((a,b)=>b.size-a.size);
  if(gaps[0].size<1.55||gaps[0].size<(gaps[1]?.size||0)*1.5)return;
  cuts.push(gaps[0].index);
 }
 const cards=cuts.map((start,i)=>units.slice(start,cuts[i+1]));
 if(!cards.every(c=>c.some(u=>u.selection)&&c.some(u=>u.event)&&!c.some(u=>u.detached)))return;
 const groups=cards.map(c=>{
  const a=gather(c,'top',0),b=gather(c,'bottom',0);
  return a.score>=b.score?a:b;
 });
 const legs=groups.flatMap(g=>g.legs);
 if(legs.some(l=>!l.event||!l.market))return;
 return {order:'cards',legs,unassigned:groups.flatMap(g=>g.unassigned),score:groups.reduce((n,g)=>n+g.score,0)-(expected?Math.abs(expected-legs.length)*7:0)};
}
function sliceFor(units){
 const rows=units.map(u=>u.src).filter(r=>Number.isFinite(r.y0));
 if(!rows.length)return;
 const pad=median(rows.map(r=>r.y1-r.y0))*.52;
 const box=union(rows,pad);
 box.x0=Math.max(0,box.x0-.028);box.x1=Math.min(1,box.x1+.028);
 return box;
}
const anonymousName=u=>u?.body&&!u.selection&&!u.category&&!u.event&&!/\d[:/]|@|^\d+$/.test(u.body)&&/\p{L}/u.test(u.body);
function gather(units,order,expected){
 const legs=[],loose=[],blocks=partition(units,order);
 let score=0;
 for(const block of blocks){
  const anchor=block.find(u=>u.event);
  let event=anchor?.event||'',inferred=!!anchor?.inferred;
  const dates=block.filter(u=>u.date);
  const data=block.filter(u=>u.body||u.price);
  const watch=[];
  if(!event){
   const boundary=order==='top'?data.slice(0,2):data.slice(-2);
   if(boundary.length===2&&boundary.every(anonymousName)&&data.some(x=>x.selection)){
    event=boundary.map(x=>x.body).join(' vs ');inferred=true;
    for(const x of boundary){watch.push(x);if(!x.price)data.splice(data.indexOf(x),1)}
   }
  }
  const groupLegs=[];
  let parts=[],amounts=[],selected=false;
  function finish(){
   if(!parts.length&&!amounts.length)return;
   const body=parts.filter(u=>!watch.includes(u));
   let market=body.map(u=>u.body).join(' ').replace(/\s+/g,' ').trim();
   const issues=[];
   // Headings sometimes repeat the threshold above the chosen side.
   if(body.length===2&&body[0].category&&body[1].selection){
    const a=body[0].body.match(/ (\d+[.,]\d)$/)?.[1];
    const b=body[1].body.match(/\b(\d+[.,]\d)\b/)?.[1];
    if(a&&b&&dots(a)===dots(b))market=body[0].body.slice(0,-a.length)+body[1].body;
    else if(a&&b)issues.push('Hay dos líneas distintas en el mismo mercado.');
   }
   if(amounts.length>1){
    issues.push('Hay varias cuotas posibles. Elige la que corresponde a este mercado.');
    loose.push(...amounts.map(a=>a.price));
   }
   const offer=amounts.length===1?amounts[0]:null;
   let price=offer?.price||'';
   if(!event&&!market&&price){loose.push(price);parts=[];amounts=[];selected=false;return}
   const contributors=[...new Set([...parts,...amounts,...watch,...(anchor?[anchor]:[])])];
   if(/^total\s+[12]\s+\(?\d/i.test(market))issues.push('Confirma que el número de equipo coincide con el orden de los rivales.');
   if(contributors.some(x=>/\d[.,]\d\d[.,]\d\d|[\d][’']\d/.test(x.src.text)))issues.push('Hay cifras muy juntas. Revisa la separación de línea y cuota.');
   if(inferred)issues.push('Los rivales aparecen sin separador. Comprueba sus nombres y el orden.');
   if(anchor?.src.unclearPrice)issues.push('El número '+anchor.src.unclearPrice+' aparece sin decimal. Verifica la cuota en la imagen.');
   if(!event)issues.push('No encontré los dos rivales en este bloque.');
   if(!market)issues.push('No pude leer el mercado junto a este partido.');
   if(direction.test(strip(market))&&!/\d/.test(market))issues.push('Falta la cifra de la línea. Comprueba que no esté en el campo de cuota.');
   if(amounts.some(u=>u.solo&&u.src.gap>2.25)){
    if(price)loose.push(price);
    price='';issues.push('La cuota está lejos del mercado.');
   }
   if(!price&&amounts.length<=1)issues.push('Falta una cuota clara. Puedes revisar la estadística sin precio.');
   if(offer&&price&&(!priceValue(price)||Number(price)>100))issues.push('Revisa el decimal de la cuota.');
   if(new Set(dates.map(r=>r.date)).size>1)issues.push('Se leyeron fechas distintas en el bloque.');
   if(contributors.some(r=>r.altered||r.src.numeric<64))issues.push('Algún dígito es poco legible.');
   if(contributors.some(r=>r.src.confidence<54))issues.push('El texto tiene baja nitidez.');
   if(!inferred&&!selected&&market&&!body.some(u=>/^ambos |^btts/.test(strip(u.body)))&&!body.some(u=>event&&strip(event).includes(strip(u.body))))issues.push('Confirma que la selección esté completa.');
   if(market.length>240||event.length>180)issues.push('Hay demasiadas palabras. Recorta solo esta selección.');
   if(body.length>3)issues.push('Pueden haberse unido dos mercados.');
   const box=sliceFor(groupLegs.length&&body.length?body.concat(amounts):contributors);
   const item={event,market,price,...(dates[0]?{date:dates[0].date}:{}),issues,box};
   groupLegs.push(item);
   score+=(event?4:-7)+(market?2:-5)+(selected?3:0)+(priceValue(price)?3:0)-issues.length*1.7;
   if(anchor&&body.length&&box){
    const nearest=Math.min(...body.map(u=>Math.abs(u.src.y0-anchor.src.y0)/Math.max(.001,u.src.y1-u.src.y0)));
    score-=Math.min(nearest,9)*.16;
   }
   parts=[];amounts=[];selected=false;
  }
  for(const [idx,item] of data.entries()){
   if(item.detached){loose.push(item.price);continue}
   const separate=item.body&&parts.length&&(
    selected&&item.selection&&!item.category&&!(parts.length===1&&/^(?:ambos|btts)/.test(strip(parts[0].body))&&choice.test(strip(item.body)))||
    selected&&item.category&&data[idx+1]?.selection||
    selected&&amounts.length&&(item.price||item.src.gap>=1.8)||
    item.price&&amounts.length&&parts.some(p=>p.body)&&item.category);
   if(separate)finish();
   if(item.body)parts.push(item);
   if(item.price)amounts.push(item);
   selected||=!!item.selection||!!(event&&parts.length===2&&parts[0].category&&
    /^(?:1x2|ganador|victoria|moneyline)/.test(strip(parts[0].body))&&
    event.split(vs).some(name=>pairKey(name)===pairKey(item.body)));
  }
  finish();
  if(anchor&&!groupLegs.length){
   groupLegs.push({event,market:'',price:'',issues:['Falta la selección de este partido.'],box:sliceFor([anchor]),...(dates[0]?{date:dates[0].date}:{})});score-=7;
  }
  const badge=anchor?.src.badge;
  const size=badge?.size||0;
  const offers=data.filter(u=>u.price&&!u.detached);
  // A quote on a match header covers the whole builder. Never assign it to
  // the first market or multiply it for every selection in the card.
  const shared=offers.length===1&&(offers[0]===anchor&&!anchor.body||
    badge&&offers[0].solo&&!(offers[0].src.gap>2.25));
  if(event&&(groupLegs.length>1||size>1)&&(shared||(badge||anchor?.src.unclearPrice)&&!offers.length)){
   const bundle={price:shared?offers[0].price:'',size};
   for(const leg of groupLegs){
    leg.market=leg.market
     .replace(/^Total de (goles|puntos|c[oó]rners|juegos|sets)(.*?) ((?:M[aá]s|Menos) de \d+(?:[.,]\d+)?)$/i,'$3 $1$2')
     .replace(/^(Doble (?:oportunidad|posibilidad)) /i,'$1 · ')
     .replace(/^((?:remates|tiros|disparos) .+) ((?:M[aá]s|Menos) de \d+(?:[.,]\d+)?)$/i,'$1 · $2');
    leg.price='';leg.bundle=bundle;
    leg.issues=leg.issues.filter(x=>!x.startsWith('Falta una cuota'));
    if(size&&size!==groupLegs.length)leg.issues.push('El grupo indica '+size+' selecciones. Encontré '+groupLegs.length+'. Revisa el recorte.');
    if(!bundle.price)leg.issues.push('No se distingue la cuota conjunta del partido.');
    if(!badge&&leg===groupLegs[0])leg.issues.push('Confirma que la cuota de la cabecera corresponde a todo el grupo.');
   }
   score+=(groupLegs.length-1)*(shared?4.7:1.7);
   if(size)score+=size===groupLegs.length?4:-8*Math.abs(size-groupLegs.length);
  }else if(groupLegs.length>1&&event){
   for(const leg of groupLegs)leg.issues.push('Hay varias selecciones bajo el mismo partido. Confirma el rival.');
   score-=(groupLegs.length-1)*3;
  }
  legs.push(...groupLegs);
 }
 if(expected)score-=Math.abs(legs.length-expected)*7;
 return {legs,unassigned:loose,order,score:score-loose.length*2};
}
// A shared object identifies one physical header, even for two cards with the same teams.
export function ticketPrice(legs){
 if(!legs.length)return null;
 let product=1;
 const groups=new Set();
 for(const l of legs){
  if(l.bundle){
   if(groups.has(l.bundle))continue;
   const rows=legs.filter(x=>x.bundle===l.bundle);
   if(l.bundle.size&&rows.length!==l.bundle.size||rows.some(x=>x.event!==l.event||x.date!==l.date||!x.market||x.price))return null;
   groups.add(l.bundle);
  }
  const price=priceValue(l.bundle?l.bundle.price:l.price);
  if(!price)return null;
  product*=price;
 }
 return Number.isFinite(product)?product:null;
}
export function inspectTicket(input,baseDate='',mode='auto',events=[]){
 const rows=typeof input==='string'?input.slice(0,12000).split(/\r?\n/).map(text=>({text})):input.slice(0,300);
 if(rows.some(r=>r.column===1)){
  const columns=[0,1].map(c=>inspectTicket(rows.filter(r=>r.column===c).map(r=>({...r,column:0})),baseDate,mode,events));
  const legs=columns.flatMap(c=>c.legs);
  const notes=['Hay dos columnas. Comprueba que ambas pertenezcan a la misma combinada.',...columns.flatMap(c=>c.notes)];
  for(const l of legs)l.issues.push('Confirma que la selección pertenece al boleto.');
  return {legs,notes,total:'',expected:0,unassigned:columns.flatMap(c=>c.unassigned),order:mode,rank:columns.reduce((a,c)=>a+c.rank,0)/2};
 }
 const {units,total,expected:counter,notes,countsGroups}=collect(rows,baseDate,events);
 let expected=countsGroups?0:counter;
 const up=gather(units,'top',expected),down=gather(units,'bottom',expected);
 const cards=mode==='auto'?byCard(units,expected):null;
 const picked=cards||(mode==='bottom'||mode==='auto'&&down.score>up.score?down:up);
 const {legs,unassigned}=picked;
 if(countsGroups){
  const bets=new Set(legs.map(l=>l.bundle||l)).size;
  if(!legs.some(l=>l.bundle))expected=counter;
  else if(bets!==counter){
   notes.push('El encabezado indica '+counter+' grupos y se leyeron '+bets+'. Revisa si falta algún partido.');
   for(const l of legs)l.issues.push('Comprueba el número de grupos del boleto.');
  }
  picked.score-=Math.abs(counter-bets)*7;
 }
 const single=legs[0]?.bundle;
 if(single&&!single.price&&total&&priceValue(total)&&!unassigned.length&&
    (countsGroups?counter===1:!expected||expected===legs.length)&&
    legs.every(l=>l.bundle===single)&&(!single.size||single.size===legs.length)){
  single.price=total;
  for(const leg of legs)leg.issues=leg.issues.filter(s=>!s.startsWith('No se distingue la cuota conjunta'));
 }
 if(legs.length===1&&!legs[0].bundle&&!legs[0].price&&total&&!unassigned.length&&expected<=1){
  legs[0].price=total;
  legs[0].issues=legs[0].issues.filter(s=>!s.startsWith('Falta una cuota'));
 }
 if(!cards&&mode==='auto'&&Math.abs(up.score-down.score)<1&&up.legs.length===down.legs.length){
  for(let i=0;i<legs.length;i++){
   const a=up.legs[i],b=down.legs[i];
   if(a.event!==b.event||a.price!==b.price||a.market!==b.market)legs[i].issues.push('El orden es ambiguo. Comprueba si el partido está arriba o abajo.');
  }
 }
 if(unassigned.length)notes.push('Hay cuotas sueltas. No se asignaron por orden para evitar cruces entre partidos.');
 if(legs.length&&expected&&legs.length!==expected)notes.push('El número de selecciones no coincide con el encabezado.');
 const product=ticketPrice(legs);
 if(total&&product){
  if(Math.abs(Number(total)-product)>Math.max(.02,product*.015)){
   picked.score-=5;
   for(const l of legs)l.issues.push('El producto difiere de la cuota total. Verifica el precio.');
  }else picked.score+=4;
 }
 const keys=legs.map(l=>strip(l.event)+'|'+strip(l.market));
 for(const [i,l] of legs.entries()){
  if(/\b(suplente|sustituto|reemplazo)\b/.test(strip(l.market)))l.issues.push('La condición incluye al sustituto. Confirma la regla del boleto.');
  if(l.event&&l.market&&keys.indexOf(keys[i])!==i)l.issues.push('La selección aparece repetida. Comprueba si la captura la incluye dos veces.');
  l.issues=[...new Set(l.issues)];
 }
 const size=expected||Math.max(1,legs.length);
 const rank=picked.score/size+Math.min(3,legs.filter(l=>l.market&&l.event&&priceValue(l.bundle?.price||l.price)).length)*.6;
 return {...picked,rank,total,expected,notes};
}
export function parseTicket(text,baseDate=''){
 const {legs,total,expected}=inspectTicket(text,baseDate);
 return {legs:legs.map(({event,market,price,date,bundle})=>({event,market,price,...(date?{date}:{}),...(bundle?{bundle}:{})})),total,expected};
}
// Each OCR pass is a whole proposal. Never mix a price in one pass with another pass's fixture.
export function chooseScan(passes,baseDate='',mode='auto',events=[]){
 const candidates=passes.map(p=>{
  const outcome=inspectTicket(p.rows,baseDate,mode,events);
  return {...outcome,source:p,rank:outcome.legs.length?outcome.rank+(p.confidence||0)/130:-1000};
 }).sort((a,b)=>b.rank-a.rank);
 const signature=l=>[pairKey(l.event),pairKey(l.market),Number(l.bundle?.price||l.price)||0].join('|');
 for(const a of candidates){
  const signatures=a.legs.map(signature);
  if(!signatures.length)continue;
  for(const b of candidates){
   if(a===b||b.legs.length!==a.legs.length)continue;
   a.rank+=1.35*b.legs.filter(l=>signatures.includes(signature(l))).length/a.legs.length;
  }
 }
 candidates.sort((a,b)=>b.rank-a.rank);
 const first=candidates[0];
 if(!first)return;
 // A pass that splits headings from their values can report twice as many
 // rows. Only a comparable, coherent read should challenge the selected count.
 const grouped=first.legs.some(l=>l.bundle);
 const otherCount=candidates.slice(1).find(c=>{
  if(c.legs.length<=first.legs.length||!c.legs.every(l=>l.event&&l.market))return false;
  if(c.expected===c.legs.length)return true;
  if(c.rank<=first.rank-2.5)return false;
  if(!grouped)return true;
  const confirmed=candidates.some(b=>b!==c&&b.legs.length===c.legs.length&&
    b.legs.every((leg,i)=>signature(leg)===signature(c.legs[i])));
  const complete=c.legs.every(l=>l.bundle?.size&&l.bundle.size===c.legs.filter(other=>other.bundle===l.bundle).length);
  return confirmed||complete;
 });
 if(otherCount&&(!first.expected||first.expected!==first.legs.length)){
  first.notes.push('La segunda lectura encontró '+otherCount.legs.length+' filas. Comprueba si falta alguna antes de analizar.');
  if(!first.expected&&(!grouped||otherCount.expected))first.expected=otherCount.legs.length;
 }
 const digits=s=>(s.match(/[+-]?\d+(?:[.,]\d+)?/g)||[]).map(d=>Number(dots(d))).join('|');
 for(const leg of first.legs){
  if(!leg.box)continue;
  for(const other of candidates.slice(1)){
   const near=other.legs.filter(l=>{
    if(!l.box||l.box.x1<leg.box.x0||l.box.x0>leg.box.x1)return false;
    const overlap=Math.min(leg.box.y1,l.box.y1)-Math.max(leg.box.y0,l.box.y0);
    return overlap>Math.max(leg.box.y1-leg.box.y0,l.box.y1-l.box.y0)*.54;
   });
   if(near.length!==1)continue;
   const alt=near[0];
   if(leg.event&&alt.event&&pairKey(leg.event)!==pairKey(alt.event))leg.issues.push('Las lecturas difieren en los rivales. Comprueba los nombres.');
   const price=leg.bundle?.price||leg.price,alternate=alt.bundle?.price||alt.price;
   if(price&&alternate&&Number(price)!==Number(alternate))leg.issues.push('Las lecturas difieren en la cuota. Verifica '+price+' frente a '+alternate+'.');
   if(digits(leg.market)&&digits(alt.market)&&digits(leg.market)!==digits(alt.market))leg.issues.push('Las lecturas difieren en la línea. Comprueba el número.');
   if(direction.test(strip(leg.market))&&direction.test(strip(alt.market))&&/\b(menos|under)\b/.test(strip(leg.market))!==/\b(menos|under)\b/.test(strip(alt.market)))leg.issues.push('Confirma si pide más o menos.');
  }
  leg.issues=[...new Set(leg.issues)];
 }
 return first;
}
