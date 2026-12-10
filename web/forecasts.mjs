// Compare production with what the opponent allowed in its own recent matches.
export function forecasts(e,groups){
 if(!['soccer','basketball','football'].includes(e.sport)||e.state!=='pre')return [];
 const [home,away]=groups.map(g=>g.slice(0,10)),rows=[];
 const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function assess(key,label,a,b,thresholds,sides){
  a=a.filter(Number.isFinite);b=b.filter(Number.isFinite);
  if(Math.min(a.length,b.length)<4)return;
  const center=(avg(a)+avg(b))/2;
  const line=thresholds?.reduce((x,y)=>Math.abs(y-center)<Math.abs(x-center)?y:x)??Math.max(.5,Math.floor(center)+.5);
  for(const over of [true,false]){
   const hits=v=>v.filter(x=>over?x>line:x<line).length;
   const h=hits(a),v=hits(b),score=Math.min(h/a.length,v/b.length);
   const pooled=(h+v)/(a.length+b.length);
   if(score<.35||pooled<.55)continue;
   rows.push({key,title:label+' · '+(sides?sides[over?0:1]:(over?'más':'menos')+' de '+line),score:score*.7+pooled*.3,why:e.teams[0].short+' aporta '+h+'/'+a.length+' registros de ese lado de la línea y '+e.teams[1].short+' aporta '+v+'/'+b.length+'. Promedios respectivos '+avg(a).toFixed(1)+' y '+avg(b).toFixed(1)+'.'});
  }
 }
 const soccer=e.sport==='soccer',unit=soccer?'goles':'puntos',lines=soccer?[.5,1.5,2.5,3.5]:null;
 assess('total','Total de '+unit,home.map(x=>x.a+x.b),away.map(x=>x.a+x.b),lines);
 for(const [i,t] of e.teams.entries())assess('team'+i,t.short+' · '+unit+' a favor frente a los recibidos por el rival',home.map(x=>i?x.b:x.a),away.map(x=>i?x.a:x.b),lines);
 if(soccer){
  assess('both','Ambos equipos marcan',home.map(x=>Number(x.a>0&&x.b>0)),away.map(x=>Number(x.a>0&&x.b>0)),[.5],['sí','no']);
  assess('result','Resultado',home.map(x=>Number(x.a>=x.b)),away.map(x=>Number(x.b>=x.a)),[.5],[e.teams[0].short+' gana o empata',e.teams[1].short+' gana']);
 }else{
  assess('margin','Margen a favor de '+e.teams[0].short,home.map(x=>x.a-x.b),away.map(x=>x.b-x.a),Array.from({length:61},(_,i)=>i-30.5));
 }
 if(soccer)for(const [k,label] of Object.entries({corners:'Córners totales',target:'Remates a puerta totales',shots:'Remates totales',yellow:'Amarillas totales',offsides:'Fueras de juego totales'}))
  assess(k,label,home.map(x=>x.totals?.[k]),away.map(x=>x.totals?.[k]));
 return rows.sort((a,b)=>b.score-a.score).slice(0,5);
}

// A quarter handicap splits the same stake between the two adjacent half lines.
export function handicapReturn(margin,line,price){
 const half=Math.floor(line*2)/2,other=Math.ceil(line*2)/2;
 const outcome=h=>margin+h>0?price-1:margin+h<0?-1:0;
 return (outcome(half)+outcome(other))/2;
}
export function pricedForm(e,groups){
 if(e.state!=='pre'||Date.parse(e.date)<=Date.now()||groups.some(g=>g.length<4))return [];
 const result=[],sample=groups.map(g=>g.slice(0,10));
 const current=e.offers||[];
 const offers=[...current,...(e.references||[])];
 for(const o of offers){
  if(o.inPlay||o.suspended||!o.book||e.selectedBook&&e.selectedBook!==o.book)continue;
  function evaluate(key,title,price,settle){
   if(!(Number.isFinite(price)&&price>1))return;
   const field=key==='total'?'totalMarket':'handicap';
   if(o.archive&&current.some(v=>v.book.toLowerCase()===o.book.toLowerCase()&&v[field]?.line===o[field].line))return;
   const returns=sample.map((g,i)=>g.filter(x=>Number.isFinite(x.a)&&Number.isFinite(x.b)).map(x=>settle(x,i,price)));
   if(returns.some(a=>a.length<4))return;
   const scores=returns.map(a=>a.reduce((sum,x)=>sum+x,0)/a.length);
   if(Math.min(...scores)<=0)return;
   const why=returns.map((a,i)=>e.teams[i].short+' · '+a.filter(x=>x>0).length+' a favor, '+a.filter(x=>x===0).length+' nulas y '+a.filter(x=>x<0).length+' en contra ('+a.length+' partidos)').join('. ');
   result.push({key,title,price,book:o.book,archive:o.archive,time:o.quoteTime,why,score:Math.min(...scores)});
  }
  const m=o.totalMarket;
  if(m&&Number.isFinite(m.line)&&m.line%1===.5)m.prices.forEach((p,i)=>evaluate('total',(i?'Menos':'Más')+' de '+m.line+(e.sport==='soccer'?' goles':' puntos'),p,(x,side,price)=>((i?x.a+x.b<m.line:x.a+x.b>m.line)?price-1:-1)));
  const h=o.handicap;
  if(h&&Number.isFinite(h.line)&&Number.isInteger(h.line*4))h.prices.forEach((p,i)=>{
   const line=i?-h.line:h.line;
   evaluate('handicap','Hándicap '+e.teams[i].short+' '+(line>0?'+':'')+line,p,(x,side,price)=>handicapReturn(i===side?x.a-x.b:x.b-x.a,line,price));
  });
 }
 result.sort((a,b)=>Number(!!a.archive)-Number(!!b.archive)||b.score-a.score);
 return result.filter((r,i)=>result.findIndex(x=>x.key===r.key)===i);
}
