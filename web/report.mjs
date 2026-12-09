import {nflProjection,stats} from './model.mjs';
const average = values => stats(values).mean;
const fixed = n => n.toLocaleString('es-BO',{maximumFractionDigits:1});
export function matchReport(event, groups, span) {
 const lines = [], [home,away] = event.teams;
 if (event.sport==='tennis') {
  const sets=event.teams.map(t=>t.sets||[]);
  if(sets.every(a=>a.length))lines.push('Juegos por set según '+(event.source||'ESPN')+': '+home.name+' ('+sets[0].join(', ')+') y '+away.name+' ('+sets[1].join(', ')+').');
  else lines.push('La fuente todavía no publica el desglose por sets de este encuentro.');
  lines.push('Sin historial individual de servicio y devolución para estimar una ventaja.');
  return lines;
 }
 const windows=groups.map(g=>g.slice(0,span));
 if(windows.some(g=>!g.length))return ['Faltan resultados previos de al menos un equipo. Solo se muestran los datos disponibles del encuentro.'];
 const unit=event.sport==='soccer'?'goles':'puntos';
 for(const [i,team] of event.teams.entries()){
  const recent=windows[i], margin=average(recent.map(g=>g.a-g.b));
  const wins=recent.filter(g=>g.a>g.b).length,draws=recent.filter(g=>g.a===g.b).length;
  lines.push(team.name+' ganó '+wins+' de '+recent.length+' partidos'+(draws?' y empató '+draws:'')+'. Su diferencial medio fue de '+(margin>0?'+':'')+fixed(margin)+' '+unit+' por encuentro.');
  const split=recent.filter(g=>g.home===(i===0));
  if(split.length>=2)lines.push(team.name+' como '+(i===0?'local':'visitante')+': '+fixed(average(split.map(g=>g.a)))+' '+unit+' a favor y '+fixed(average(split.map(g=>g.b)))+' en contra en '+split.length+' partidos.');
  if(recent.length>=6){
   const last=average(recent.slice(0,3).map(g=>g.a-g.b));
   const prev=average(recent.slice(3).map(g=>g.a-g.b));
   lines.push('Diferencial de '+team.name+': '+fixed(last)+' en los tres más recientes frente a '+fixed(prev)+' en los '+(recent.length-3)+' anteriores.');
  }
  const hours=(Date.parse(event.date)-Date.parse(recent[0].date))/3600000;
  if(hours>0&&hours<336)lines.push(team.name+' llega con '+Math.round(hours)+' horas entre el inicio de su último partido registrado y este encuentro.');

 }
 if(event.sport==='football'){
  const projection=nflProjection(...windows);
  if(projection){
   lines.push('Proyección de puntos: '+home.name+' '+fixed(projection.points[0])+', '+away.name+' '+fixed(projection.points[1])+'. Total estimado: '+fixed(projection.total)+'.');
   for(const o of event.offers){
    if(o.total!=null)lines.push(o.book+' publica un total de '+fixed(o.total)+'. El modelo queda '+fixed(Math.abs(projection.total-o.total))+' puntos '+(projection.total>=o.total?'por encima':'por debajo')+'.');
    if(o.spread!=null)lines.push('Hándicap de '+home.name+' en '+o.book+': '+(o.spread>0?'+':'')+fixed(o.spread)+'. Margen local proyectado: '+(projection.margin>0?'+':'')+fixed(projection.margin)+'.');
   }
  }
 } else {
  const rates=windows.map(g=>average(g.map(t=>t.a)));
  const diff=Math.abs(rates[0]-rates[1]);
  lines.push(diff<.001?'Ambos equipos tienen el mismo promedio anotador en la muestra.':event.teams[rates[0]>rates[1]?0:1].name+' promedia '+fixed(diff)+' '+unit+' más a favor por partido en la muestra.');
 }
 return lines;
}
