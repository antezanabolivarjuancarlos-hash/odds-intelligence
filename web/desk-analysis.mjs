const pct=v=>(100*v).toFixed(1)+' %';
const clamp=v=>Math.min(.99,Math.max(.01,v));
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const priceText=v=>v.toFixed(2);
export function matchMarkets(e,groups,players=[],now=Date.now()){
 if(e.state!=='pre'||!(Date.parse(e.date)>now))return [];
 const rows=[];
 function add(family,label,book,price,samples,archive,time,condition,trend){
  if(!book||e.selectedBook&&book!==e.selectedBook||!Number.isFinite(price)||price<=1||samples.some(s=>s.values.length<4))return;
  const details=samples.map(s=>{const v=s.values.slice(0,10),n=v.length,h=v.filter(Boolean).length,last=v.slice(0,5);
   return {name:s.name,n,h,recent:last.filter(Boolean).length,rn:last.length,est:(h+1)/(n+2),lastEst:(last.filter(Boolean).length+1)/(last.length+2)}});
  const estimate=mean(details.map(d=>d.est)),stress=clamp(Math.min(...details.map(d=>Math.min(d.est,d.lastEst)))-.05);
  const edge=estimate*price-1,eligible=!archive&&price>=1.4&&price<=3&&Math.abs(estimate-1/price)<.25&&stress*price>=1.03&&details.every(d=>d.n>=8);
  const evidence=details.map(d=>d.name+' cumplió en '+d.h+' de '+d.n+' registros y en '+d.recent+' de los últimos '+d.rn).join('. ')+'.';
  const why=evidence+' '+condition+' A cuota '+priceText(price)+' se necesita superar '+pct(1/price)+'. La referencia histórica ajustada es '+pct(estimate)+' (se añade un acierto y un fallo a cada muestra). Al usar la ventana más débil y restar cinco puntos, baja a '+pct(stress)+'.';
  rows.push({family,label,book,price,archive,time,eligible,why,edge,stress,trend,decision:archive?'Referencia de archivo':price<1.4?'Precio bajo':eligible?'Valor estimado':'En observación'});
 }
 const seq=(g,test)=>g.slice(0,10).filter(x=>Number.isFinite(x.a)&&Number.isFinite(x.b)).map(test);
 const sides=(test)=>groups.map((g,i)=>({name:e.teams[i].name,values:seq(g,x=>test(x,i))}));
 const current=e.offers||[];
 for(const o of [...current,...(e.references||[])]){
  if(o.suspended||o.inPlay)continue;
  if(!o.archive&&!(now>=Date.parse(e.captureTime)&&now-Date.parse(o.seenAt||e.captureTime)<120000))continue;
  const time=o.quoteTime||e.captureTime;
  const hasCurrent=(fn)=>o.archive&&current.some(v=>v.book===o.book&&fn(v));
  const total=o.totalMarket;
  if(total?.line%1===.5&&!hasCurrent(v=>v.totalMarket?.line===total.line))total.prices.forEach((p,i)=>add('total',(i?'Menos':'Más')+' de '+total.line+(e.sport==='soccer'?' goles':' puntos'),o.book,p,sides(x=>i?x.a+x.b<total.line:x.a+x.b>total.line),o.archive,time,'Ambas muestras cuentan la anotación de todo el encuentro.',
    {category:'Partido',key:e.sport==='soccer'?'goals':'points',side:0,line:total.line,over:i===0}));
  const spread=o.handicap;
  if(spread&&Math.abs(spread.line%1)===.5&&!hasCurrent(v=>v.handicap?.line===spread.line))spread.prices.forEach((p,i)=>{const line=i?-spread.line:spread.line;add('handicap',e.teams[i].name+' '+(line>0?'+':'')+line,o.book,p,sides((x,j)=>(j===i?x.a-x.b:x.b-x.a)+line>0),o.archive,time,'Se compara el margen de victoria y derrota con el hándicap publicado.',
    {category:'Equipo',key:'margin',side:i,line:-line,over:true})});
  o.prices?.forEach((p,i)=>{if(hasCurrent(v=>v.prices?.[i]>1))return;const draw=e.sport==='soccer'&&i===1,side=i===0?0:1;
   add('ganador',draw?'Empate':'Gana '+e.teams[side].name,o.book,p,sides((x,j)=>draw?x.a===x.b:j===side?x.a>x.b:x.a<x.b),o.archive,time,draw?'Se cuentan los empates en ambos historiales.':'Se contrastan victorias propias con derrotas del adversario.',
    {category:draw?'Partido':'Equipo',key:draw?'draw':'win',side:draw?0:side,line:.5,over:true})});
 }
 for(const q of e.specials||[]){
  if(!(now>=Date.parse(q.quoteTime)&&now-Date.parse(q.quoteTime)<3600000&&q.line%1===.5))continue;
  const label={goals:'goles',points:'puntos',corners:'córners'}[q.key];if(!label)continue;
  q.prices.forEach((price,i)=>{
   const samples=groups.map((group,j)=>({name:e.teams[j].name,values:group.slice(0,10).map(x=>{
    if(q.key!=='corners')return q.side<0?x.a+x.b:j===q.side?x.a:x.b;
    const a=x.forTeam?.corners,b=x.totals?.corners;
    return q.side<0?b:j===q.side?a:Number.isFinite(a)&&Number.isFinite(b)?b-a:null;
   }).filter(Number.isFinite).map(v=>i?v<q.line:v>q.line)}));
   add(q.key+'|'+q.side,(q.side<0?'Partido':e.teams[q.side].name)+' · '+(i?'menos':'más')+' de '+q.line+' '+label,q.book,price,samples,false,q.quoteTime,q.side<0?'Se contrasta el total en partidos recientes de ambos rivales.':'Se compara la producción propia con lo permitido por el rival.',
    {category:q.side<0?'Partido':'Equipo',side:Math.max(q.side,0),line:q.line,key:q.key,over:i===0});
  });
 }
 for(const q of e.props||[]){
  const age=now-Date.parse(q.quoteTime);if(!(age>=0&&age<3600000)||q.line%1!==.5)continue;
  const p=players.find(p=>!p.flag&&p.name.toLowerCase()===q.player.toLowerCase());if(!p)continue;
  const logs=p.logs.filter(x=>Number.isFinite(x[q.stat]));const stat={pts:'puntos',ast:'asistencias',reb:'rebotes',three:'triples',pra:'puntos + rebotes + asistencias'}[q.stat];if(!stat)continue;
  q.prices.forEach((price,i)=>add('jugador:'+p.name,p.name+' · '+(i?'menos':'más')+' de '+q.line+' '+stat,q.book,price,[{name:p.name,values:logs.map(x=>i?x[q.stat]<q.line:x[q.stat]>q.line)}],false,q.quoteTime,'Solo se cuentan apariciones con estadística publicada. La proyección depende de sus minutos y disponibilidad.',
    {category:'Jugador',name:p.name,key:q.stat,line:q.line,over:i===0}));
 }
 rows.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||Number(a.archive||false)-Number(b.archive||false)||Number(b.price>=1.4)-Number(a.price>=1.4)||b.stress*b.price-a.stress*a.price);
 return rows.filter((x,i)=>rows.findIndex(y=>y.family===x.family)===i).slice(0,3);
}
