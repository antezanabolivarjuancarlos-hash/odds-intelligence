import {strongLines} from './strong.mjs';
const escape=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function shortlist(e,series,players=[]){
 if(e.state!=='pre'||!(Date.parse(e.date)>Date.now()))return [];
 const rows=strongLines(e,series,players);
 const ranked=rows.map(row=>{
  const peer=row.category==='Partido'&&rows.find(x=>x.subject!==row.subject&&x.title===row.title&&x.category==='Partido');
  return {...row,peer,recent:row.flags.slice(0,5).filter(Boolean).length};
 }).sort((a,b)=>Number(!!b.peer)-Number(!!a.peer)||b.hits-a.hits||b.recent-a.recent);
 const selected=[],used=new Set();
 for(const row of ranked){
  const family=row.label.replace(/ del equipo$/,'');
  if(used.has(family))continue;
  used.add(family);selected.push(row);
  if(selected.length===4)break;
 }
 return selected;
}
export function watchCards(rows){
 return rows.map(r=>{
 const mean=r.logs.reduce((sum,x)=>sum+x.value,0)/r.logs.length;
 const binary=['Victoria','Ambos marcan'].includes(r.label);
 return '<section class="offercard"><small>'+escape(r.category)+' · En seguimiento</small><h4>'+escape(r.title)+'</h4><p>'+escape(r.subject)+' cumplió la línea en <b>'+r.hits+'/10</b> '+(r.category==='Jugador'?'apariciones':'partidos')+' y en '+r.recent+' de los últimos cinco.'+(binary?'':' La media observada fue '+mean.toFixed(1)+'.')+'</p><p>'+(r.peer?'En los partidos de '+escape(r.peer.subject)+' también se cumplió '+r.peer.hits+'/10. ':'')+'Referencia de cuota '+Math.max(r.floor,r.peer?.floor||0).toFixed(2)+' según el límite inferior de la frecuencia histórica. Falta comparar una oferta vigente para esta selección.</p></section>';
 }).join('');
}
