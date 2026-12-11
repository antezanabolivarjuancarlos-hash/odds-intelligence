import {addDetails} from './totals.mjs';
import {historyRows,matchupTrends} from './matchup.mjs';
import {extractGame, summarize} from './football.mjs';
const saved=new Map(),pending=new Map();
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format=x=>x==null?'—':x.toFixed(1);
async function summary(game,fallback,api){
 const path='sports/soccer/'+(game.slug||fallback)+'/summary?event='+game.id;
 if(saved.has(path))return saved.get(path);
 if(!pending.has(path))pending.set(path,api(path,0,true).then(extractGame).then(data=>{
  if(data){saved.set(path,data);if(saved.size>300)saved.delete(saved.keys().next().value)}
  return data;
 }).finally(()=>pending.delete(path)));
 return pending.get(path);
}
export async function loadScouting(e,series,n,api,active,element,onTotals){
 if(e.sport!=='soccer')return;
 element.oninput=null;
 const jobs=series.flatMap((group,i)=>group.slice(0,Math.max(10,n)).map(game=>({game,i}))).filter(x=>x.game.id);
 const loaded=[[],[]];let next=0,done=0;
 element.innerHTML='<h3>Estadísticas avanzadas de fútbol</h3><p role="status">Leyendo las fichas de los partidos anteriores…</p>';
 async function work(){
  while(active()&&next<jobs.length){
   const {game,i}=jobs[next++];
   try{loaded[i].push({game,data:await summary(game,e.slug,api)})}catch{}
   done++;if(active())element.querySelector('p').textContent='Partidos revisados: '+done+' de '+jobs.length;
  }
 }
 await Promise.all(Array.from({length:4},work));
 if(!active())return;
 const histories=loaded.map((records,i)=>historyRows(records,e.teams[i].id,e.date));
 const players=[];
 for(const [i,games] of histories.entries()){
  const byId=new Map();
  for(const g of games.filter(x=>series[i].slice(0,10).some(y=>y.id===x.id))){
   for(const p of g.data[e.teams[i].id].players||[]){if(!p.id||!p.name)continue;if(!byId.has(p.id))byId.set(p.id,{id:p.id,name:p.name,side:i,team:e.teams[i].name,logs:[]});byId.get(p.id).logs.push({...p,date:g.date,rival:g.rival,home:g.home,neutral:g.neutral,source:"ESPN"})}
  }players.push(...byId.values());
 }
 onTotals?.(addDetails(series,histories),players);
 for(let i=0;i<histories.length;i++)histories[i]=histories[i].filter(x=>series[i].slice(0,n).some(y=>y.id===x.id));
 const sides=histories.map((games,i)=>summarize(games.map(g=>g.data),e.teams[i].id));
 const names=e.teams.map(t=>escape(t.name)),trends=matchupTrends(histories,e.neutral);
 const desc=t=>names[t.side]+' · '+escape(t.label.toLowerCase())+' más de '+t.line;
 const mean=rows=>format(rows.reduce((a,g)=>a+g.value,0)/rows.length);
 function log(heading,rows){return '<p><b>'+heading+'</b></p><div class="tableScroll"><table><tr><th>Fecha</th><th>Rival</th><th>Sede</th><th>Registro</th></tr>'+rows.map(g=>'<tr><td>'+escape(new Date(g.date).toLocaleDateString('es-BO',{timeZone:'America/La_Paz'}))+'</td><td>'+escape(g.rival)+'</td><td>'+(g.home?'Local':'Visitante')+'</td><td>'+g.value+'</td></tr>').join('')+'</table></div>'}
 const venueNote=(rows,home)=>{const split=rows.filter(g=>g.home===home);return split.length>=2?mean(split)+' en '+split.length+(home?' de local':' de visitante'):'muestra de sede insuficiente'};
 const card=t=>'<article class="signal"><b>'+desc(t)+'</b><p>'+names[t.side]+' superó la línea en '+t.h+'/'+t.own.length+' partidos (media '+mean(t.own)+'). '+names[1-t.side]+' la permitió en '+t.r+'/'+t.opp.length+' (media '+mean(t.opp)+').</p><p>Por sede: '+names[t.side]+', '+venueNote(t.own,t.side===0)+' a favor; '+names[1-t.side]+', '+venueNote(t.opp,t.side===1)+' concedidos.</p><details><summary>Ver los partidos del cálculo</summary>'+log(names[t.side]+' · producción propia',t.own)+log(names[1-t.side]+' · concedido al adversario',t.opp)+'</details></article>';
 const signal=names.map((name,i)=>'<h4>'+name+(e.neutral?' · Sede neutral':i===0?' · Local':' · Visitante')+'</h4>'+(trends.filter(t=>t.side===i).slice(0,3).map(card).join('')||'<p>Sin tendencia que cumpla los criterios para este equipo y rival.</p>')).join('');

 const comparator=e.state==='pre'&&trends.length?'<div class="signal"><h4>Comparar una cuota de tu casa</h4><select aria-label="Tendencia a comparar" data-market>'+trends.map((t,i)=>'<option value="'+i+'">'+desc(t)+'</option>').join('')+'</select> <input type="number" aria-label="Cuota decimal" min="1.01" step="0.01" placeholder="Cuota decimal" data-price><p data-verdict></p></div>':'';
 const rows=sides[0].figures.map((v,i)=>{const cells=sides.map(s=>{const a=s.figures[i];return '<td>'+format(a.avg)+' <small>(n='+a.n+')</small></td><td>'+format(a.allowed)+' <small>(n='+a.allowedN+')</small></td>'});return '<tr><td>'+v.label+'</td>'+cells.join('')+'</tr>'}).join('');
 const playerTables=sides.map((s,i)=>'<h4>'+names[i]+'</h4>'+(s.players.filter(p=>p.n>=5&&p.hits/p.n>=.65).slice(0,3).map(p=>'<p>'+escape(p.name)+' alcanzó dos remates en '+p.hits+' de '+p.n+' apariciones; '+p.starts+' de titular.</p>').join(''))+(s.players.length?'<div class="tableScroll"><table><tr><th>Jugador</th><th>Apar.</th><th>Tit.</th><th>Remates / apar.</th><th>A puerta / apar. con dato</th><th>2+ remates</th></tr>'+s.players.slice(0,12).map(p=>'<tr><td>'+escape(p.name)+'</td><td>'+p.n+'</td><td>'+p.starts+'</td><td>'+format(p.shots)+'</td><td>'+format(p.target)+'</td><td>'+p.hits+'/'+p.n+'</td></tr>').join('')+'</table></div>':'<p>Sin registros individuales de remates para esta muestra.</p>')).join('');
 element.innerHTML='<h3>Contraste entre equipo y rival · '+names.join(' vs. ')+'</h3>'+(signal||'<p>Sin tendencia con respaldo suficiente en las dos muestras para esta ventana.</p>')+comparator+'<p class="hint">Líneas teóricas calculadas con el historial anterior, ponderando recencia y localía. Se reservan los dos partidos más recientes de cada lado para contrastar la línea. El precio orientativo usa la menor de las dos frecuencias ajustadas con Wilson al 90 %. Las muestras pueden compartir partidos.</p><h3>Promedios por equipo</h3><div class="tableScroll"><table><tr><th>Indicador</th><th colspan="2">'+names[0]+'</th><th colspan="2">'+names[1]+'</th></tr><tr><th></th><th>A favor</th><th>Del rival</th><th>A favor</th><th>Del rival</th></tr>'+rows+'</table></div><h3>Jugadores · volumen de remates</h3>'+playerTables;
 if(comparator){
  function compare(){const t=trends[Number(element.querySelector('[data-market]').value)],price=element.querySelector('[data-price]').valueAsNumber;
   element.querySelector('[data-verdict]').textContent='Precio orientativo desde '+t.floor.toFixed(2)+(Number.isFinite(price)&&price>1?(price>=t.floor?' · Tu cuota alcanza el umbral.':' · Tu cuota queda por debajo.'):'');}
  element.oninput=compare;compare();
 }
}
