const safe=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const cached=new Map();
async function source(path){
 if(cached.has(path)&&Date.now()-cached.get(path).time<180000)return cached.get(path).data;
 const r=await fetch('/api/source/'+path,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();
 const data=await r.json();cached.set(path,{time:Date.now(),data});return data;
}
const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/muenchen|munchen|munich/g,'munchen').replace(/koeln|cologne/g,'koln').replace(/moenchengladbach/g,'monchengladbach').replace(/leipsic/g,'leipzig').replace(/[^a-z ]/g,' ').split(/\s+/).filter(t=>t.length>2&&!['borussia','eintracht','bayer','union','sport','verein','vfb','vfl','tsg','fsv','sv','fc'].includes(t));
function same(name,team){let words=normalize(name),other=normalize(team.teamName+' '+team.shortName);return words.some(w=>other.includes(w))}
const leagueMap={'ger.1':'bl1','ger.2':'bl2','ger.3':'bl3'};
export async function showSource(e,el,active){
 if(e.sport==='basketball'&&e.slug==='nba'){
  el.innerHTML='<p><a href="https://www.nba.com/players/injury-report" target="_blank" rel="noopener">Consultar el parte oficial NBA</a></p>';
  try{let d=await source('nba-report');if(active()&&d.url)el.innerHTML='<p><b>Parte oficial NBA</b> · '+safe(d.date)+' a las '+safe(d.clock)+' (hora del Este). <a href="'+safe(d.url)+'" target="_blank" rel="noopener">Abrir el PDF oficial</a></p>'}catch{}
  return;
 }
 const league=leagueMap[e.slug];if(!league||e.sport!=='soccer')return;
 const date=new Date(e.date),season=date.getUTCFullYear()-(date.getUTCMonth()<6?1:0);
 el.textContent='Consultando resultados de OpenLigaDB…';
 try{
 const d=await source('openliga/'+league+'/'+season);if(!active())return;
 const match=d.games.find(g=>Math.abs(Date.parse(g.date)-date)<12*3600000&&same(e.teams[0].name,g.home)&&same(e.teams[1].name,g.away));
 if(!match){el.textContent='OpenLigaDB no identificó este cruce de manera independiente.';return}
 const profiles=[match.home,match.away].map(team=>{
  const last=d.games.filter(g=>g.final&&g.date<match.date&&[g.home.teamId,g.away.teamId].includes(team.teamId)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
  const pairs=last.map(g=>g.home.teamId===team.teamId?g.final:[g.final[1],g.final[0]]);
  return '<p><b>'+safe(team.shortName||team.teamName)+'</b> · '+(pairs.length?pairs.map(([a,b])=>a>b?'G':a===b?'E':'P').join(' · ')+' (más reciente primero) · '+pairs.reduce((s,g)=>s+g[0],0)+' goles a favor y '+pairs.reduce((s,g)=>s+g[1],0)+' en contra en '+pairs.length+' partidos.':'Sin resultados previos.')+'</p>';
 }).join('');
 el.innerHTML='<section class="reading"><h3>Segunda fuente · OpenLigaDB</h3>'+profiles+'<p><a href="https://api.openligadb.de/getmatchdata/'+league+'/'+season+'" rel="noopener" target="_blank">Resultados de la temporada</a> · Consulta '+safe(new Date(d.checked).toLocaleString('es-BO',{timeZone:'America/La_Paz'}))+'</p></section>';
 }catch{if(active())el.textContent='OpenLigaDB no está disponible para esta consulta.'}
}

export function sourceLinks(e){
 const links=e.sport==='soccer'?[
  ['DashFut · Partidos y estadísticas','https://www.dashfut.com/stats'],
  ['DashFut · Rachas por mercado','https://www.dashfut.com/stats/rachas'],
  ['Footiqo · Goles, córners y tarjetas','https://footiqo.com/es/']
 ]:e.sport==='basketball'&&e.slug==='nba'?[['NBA Stats · Equipos y jugadores','https://www.nba.com/stats']]:
 e.sport==='football'&&e.slug==='nfl'?[['NFL · Estadísticas por equipo','https://www.nfl.com/stats/team-stats/']]:
 e.sport==='tennis'?[['ATP · Estadísticas de jugadores','https://www.atptour.com/en/stats'],['WTA · Estadísticas de jugadoras','https://www.wtatennis.com/stats'],['TennisExplorer · Resultados','https://www.tennisexplorer.com/results/']]:[];
 return links.length?'<section class="reading"><h3>Fuentes para contrastar el análisis</h3>'+links.map(([label,url])=>'<p><a href="'+url+'" target="_blank" rel="noopener">'+label+'</a></p>').join('')+'</section>':'';
}
