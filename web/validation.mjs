import {model} from './model.mjs';
import {day,quotes} from './pricefiles.mjs';

// Evaluate both forecasts on identical games. Freeze all team records until the day is complete.
export function validateLeague(rows,division,cutoff,n){
 const days=new Map(),seen=new Set(),past=new Map();
 for(const r of rows){
  const d=day(r),key=[d,r.HomeTeam,r.AwayTeam].join('|');
  if(r.Div!==division||!r.HomeTeam||!r.AwayTeam||d>=cutoff||seen.has(key)||![r.FTHG,r.FTAG].every(v=>/^\d+$/.test(v)))continue;
  seen.add(key);if(!days.has(d))days.set(d,[]);days.get(d).push(r);
 }
 let count=0,modelLoss=0,marketLoss=0;
 for(const d of [...days.keys()].sort()){
  const batch=days.get(d);
  for(const r of batch){
   const series=[r.HomeTeam,r.AwayTeam].map(t=>(past.get(t)||[]).slice(0,n)),offers=quotes(r);
   if(series.some(g=>g.length<Math.max(5,n))||!offers.length)continue;
   const prediction=model('soccer',...series);
   const market=[0,0,0];
   for(const o of offers){const inv=o.prices.map(v=>1/v),sum=inv.reduce((a,b)=>a+b);inv.forEach((p,i)=>market[i]+=p/sum/offers.length)}
   const h=Number(r.FTHG),a=Number(r.FTAG),winner=h>a?0:h===a?1:2;
   const loss=p=>p.reduce((s,v,i)=>s+(v-Number(i===winner))**2,0);
   modelLoss+=loss(prediction);marketLoss+=loss(market);count++;
  }
  for(const r of batch){
   for(const [team,a,b] of [[r.HomeTeam,+r.FTHG,+r.FTAG],[r.AwayTeam,+r.FTAG,+r.FTHG]]){
    if(!past.has(team))past.set(team,[]);past.get(team).unshift({a,b});
   }
  }
 }
 return {count,model:count?modelLoss/count:null,market:count?marketLoss/count:null};
}
export function validationView(result,n){
 const head='<details><summary>¿Cómo rindió el modelo en esta liga?</summary>';
 if(!result.count)return head+'<p>Faltan encuentros anteriores con '+n+' resultados por equipo y cuotas completas de ganador y empate.</p></details>';
 const format=x=>x.toFixed(3).replace('.',',');
 return head+'<p>Prueba retrospectiva sobre '+result.count+' partidos de la temporada con cuotas completas. Para cada partido se usaron los '+n+' resultados anteriores de liga por equipo.</p><p><b>Puntuación de Brier</b> · Modelo '+format(result.model)+' · Casas sin margen '+format(result.market)+'. Una puntuación menor indica mejor pronóstico de victoria, empate o derrota. Se comparan los mismos partidos y se promedian las probabilidades de las casas tras retirar su margen.</p><p>Esta prueba evalúa el modelo de resultados con historial de liga. Los picks de jugadores, las tarjetas y la rentabilidad requieren evaluaciones propias.</p></details>';
}
