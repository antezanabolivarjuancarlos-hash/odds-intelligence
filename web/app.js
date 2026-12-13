import {analysisForDay,nbaHistory} from './vip-data.mjs';
import {vipController} from './vip-view.mjs';
import {recordPrices} from './quote-history.mjs';
import {mountOdds,priceGroups} from './odds-desk.mjs';
import {extraHistory,moreSoccerStats} from './past-games.mjs';
import {ticketLookup,tennisSeries} from './ticket-data.mjs';
import {attachTicket} from './ticket-view.mjs';
import {attachChat} from './chat.mjs';
import {matchMarkets} from './desk-analysis.mjs';
import {feedName,matchRow} from './pricefiles.mjs';
import {board} from './booklines.mjs';
import {backup,remember} from './boardbackup.mjs';
import {teamBoard,readFeed} from './multisport.mjs';
import {pulseController} from './pulse.mjs';
import {tennisDay,tennisResults} from './tennis.mjs';
import {worldwide,boardRange,timeBand} from './globalboard.mjs';
import {deskController} from './desks.mjs';
import {attachQuery,parseMarket} from './query.mjs';
import {houseBoard,publishedRows} from './house.mjs';
import {trendDesk,matchLive} from './trenddesk.mjs';
import {attachTrends} from './trend-view.mjs';
import {loadGameStats,nflPlayers} from './boxes.mjs';
import {feed,nflHistory,showRecords,formView} from './field.mjs';
import {official,fixtureOfficial} from './official.mjs';
import {leagueHistory,mergeGames} from './coverage.mjs';
import {marketView,localLineForm,compareLocal} from './totals.mjs';
import {file,showAdvance,boardReferences,earlyLines} from './advance.mjs';
import {facts,enrich,contextView,reasoning} from './briefing.mjs';
import {forecasts,pricedForm} from './forecasts.mjs';
import {showNBA,extractPlayers} from './basketball.mjs';
import {showSource,sourceLinks} from './sources.mjs';
import {compareMarkets,totalResult} from './markets.mjs';
import {loadScouting} from './scouting.mjs';
import {day,timezone,normalize,samples,stats,model,evaluate,nflProjection,addDays} from './model.mjs';
import {matchReport} from './report.mjs';
const $=id=>document.getElementById(id), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),base='https://site.api.espn.com/apis/site/v2/',clock=d=>new Date(d).toLocaleTimeString('es-BO',{timeZone:timezone,hour:'2-digit',minute:'2-digit'}),stampText=d=>new Date(d).toLocaleString('es-BO',{timeZone:timezone}),pc=x=>(x*100).toFixed(1)+'%',fmt=x=>x.toFixed(2);
const [catalog,archive]=await Promise.all(['catalog.json','jornada.json'].map(x=>fetch(x).then(r=>r.json())));
const sports={soccer:'Fútbol',basketball:'NBA · Baloncesto',tennis:'Tenis',football:'NFL · Fútbol americano'},other={football:[['nfl','NFL']],basketball:[['nba','NBA'],['wnba','WNBA'],['mens-college-basketball','NCAA masculina'],['womens-college-basketball','NCAA femenina']],tennis:[['all','Todos los circuitos'],['featured','Circuitos principales · ATP y WTA'],['atp','ATP'],['wta','WTA'],['otros','Challenger, ITF y otros']]};
let sport='soccer',events=[],selected=null,request=0,detailRequest=0,scan=0,span=10,captured='',fresh=false,pick=null,periodRows=[],store=[];
try{store=JSON.parse(localStorage.getItem('oi-picks')||'[]')}catch{}
const cache=new Map();
async function api(path,ttl=0,compact=false){const cacheKey=compact?'compact/'+path:path;if(ttl&&cache.has(cacheKey)&&Date.now()-cache.get(cacheKey).time<ttl)return cache.get(cacheKey).data;let r;try{r=await fetch('api/'+path+(compact?'&view=scout':''),{signal:AbortSignal.timeout(6500),cache:'no-store'});if(!r.ok||!r.headers.get('content-type')?.includes('json'))throw Error()}catch{r=await fetch(base+path,{signal:AbortSignal.timeout(14000),cache:'no-store'})}if(!r.ok)throw Error('Fuente no disponible');let d=await r.json();if(d.error||d.code>=400)throw Error();if(ttl){if(cache.size>300)cache.delete(cache.keys().next().value);cache.set(cacheKey,{time:Date.now(),data:d})};return d}
const discovered=new Map();
function leagues(){return sport==='soccer'?[['all','Todas las competiciones'],...catalog.map(x=>[x.slug,x.name]),...discovered]:other[sport]}
function slug(){let v=$('league').value.trim().toLowerCase();if(!v)return leagues()[0][0];return leagues().find(([s,n])=>[s,n.toLowerCase()].includes(v))?.[0]||(/^[a-z0-9._-]{1,70}$/.test(v)?v:null)}
function tabs(){ $('rangeLabel').hidden=sport!=='football'; $('sports').innerHTML=Object.entries(sports).map(([k,v])=>'<button data-s="'+k+'" class="'+(k===sport?'active':'')+'">'+v+'</button>').join('');$('leagues').innerHTML=leagues().map(([s,n])=>'<option value="'+esc(n)+'">'+esc(s)+'</option>').join('');$('league').placeholder=leagues()[0][1]}
function state(e){if(e.timePending)return 'Hora por confirmar';if(e.sport==='football'&&e.state==='pre')return new Date(e.date).toLocaleDateString('es-BO',{weekday:'short',day:'numeric',month:'short',timeZone:timezone})+' · '+clock(e.date);return e.state==='pre'?clock(e.date):e.state==='post'?'Finalizado':e.detail||(e.state==='in'?'En juego':'Estado pendiente')}
function club(t,e){return '<div class="club">'+(t.logo?.startsWith('https://')?'<img alt="" loading="lazy" src="'+esc(t.logo)+'">':'')+'<span>'+esc(t.name)+'</span><b>'+esc(e.state==='pre'?'':e.sport==='tennis'&&t.sets?.length?t.sets.join(' · '):typeof t.score==='object'?'—':t.score)+'</b></div>'}
function visible(){let q=$('search').value.trim().toLocaleLowerCase();return events.filter(e=>($('band').value===''||!e.timePending&&timeBand(e.date)===Number($('band').value))&&(!$('state').value||e.state===$('state').value)&&[e.league,...e.teams.map(t=>t.name)].join(' ').toLowerCase().includes(q))}
function clearRadar(){scan++;$('radar').disabled=false;$('radarResult').textContent='Compara el modelo con las cuotas disponibles en los partidos filtrados.'}
function refView(e){
 const assigned=e.assignment,refs=brief?.refs||[];
 const text=assigned?.ref||refs.join(', ')||e.previewInfo?.ref;
 const source=assigned?.source||(refs.length?(brief?.refSource||'ESPN'):'Football-Data / designaciones');
 return '<b>Arbitraje</b> · '+(text?esc(text)+' · '+(assigned?'<a target="_blank" rel="noopener" href="'+esc(assigned.url)+'">'+esc(source)+'</a>':esc(source)):'Pendiente de publicación en las fuentes consultadas.');
}
function refreshRef(e){if(e===selected&&$('ref-head'))$('ref-head').innerHTML=refView(e)}
function render(){let rows=visible();$('showAll').hidden=!($('band').value||$('state').value||$('league').value||$('search').value);$('shown').textContent=rows.length===events.length?'':rows.length+' de '+events.length+' encuentros visibles';$('count').textContent=rows.length;$('liveCount').textContent=rows.filter(e=>e.state==='in').length;$('oddsCount').textContent=rows.filter(e=>e.offers.length).length;$('list').innerHTML=rows.map(e=>'<button class="row '+(e.id===selected?.id?'selected':'')+'" data-id="'+esc(e.id)+'"><div class="meta"><span>'+esc(e.league)+'</span><span>'+esc(state(e))+'</span></div>'+e.teams.map(t=>club(t,e)).join('')+((e.previewInfo||e.assignment)?'<div class="hint">'+((e.assignment?.ref||e.previewInfo?.ref)?'Árbitro: '+esc(e.assignment?.ref||e.previewInfo?.ref)+' · ':'')+(e.previewInfo?.books==null?'Designación publicada':e.previewInfo.books+' casas en el archivo previo')+'</div>':'')+'<span class="analyze">Analizar partido</span></button>').join('')||'<div class="empty">Sin encuentros para estos filtros.</div>'}
async function fixtures(s,l,date,end,progress){
 if((s==='basketball'&&l==='nba')||(s==='football'&&l==='nfl'))return teamBoard(s,l,date,end,api,readFeed,progress);
 if(s==='tennis')return tennisDay(date,l,api,async d=>{const r=await fetch('/api/tennis-day/'+d,{signal:AbortSignal.timeout(9500)});if(!r.ok)throw Error();return r.json()},d=>readFeed('/api/tennis-db/'+d),d=>readFeed('/api/tennis-explorer/'+d),tennisResults,progress);
 if(s==='soccer'&&date===end&&(l==='all'||/^(sf|sportsdb|fm|ol)\./.test(l))){
  const select=d=>l==='all'?d:{...d,rows:d.rows.filter(e=>e.slug===l||e.leagueRefs?.some(r=>r.slug===l))};
  const d=await worldwide(date,catalog,api,progress?x=>progress(select(x)):undefined);
  let changed=false;for(const e of d.rows)if(e.external&&/^(sf|sportsdb|fm|ol)\./.test(e.slug)&&!discovered.has(e.slug)){discovered.set(e.slug,e.league);changed=true}
  for(const e of d.rows)for(const r of e.leagueRefs||[]){if(/^(sf|fm|ol|sportsdb)\./.test(r.slug)&&!discovered.has(r.slug)){discovered.set(r.slug,r.name);changed=true}}
  if(changed&&sport==='soccer')tabs();return select(d);
 }
 const dates=[];for(let d=date;d<=end;d=addDays(d,1))dates.push(d);
 const responses=await Promise.allSettled(dates.map(async d=>{
  const data=await api('sports/'+s+'/'+l+'/scoreboard?dates='+boardRange(d)+'&limit=1000');
  if(!Array.isArray(data.events))throw Error();
  return normalize(data,s,l,s==='soccer'?catalog:[],d);
 }));
 const good=responses.filter(r=>r.status==='fulfilled');
 if(!good.length)throw Error();
 const rows=[...new Map(good.flatMap(r=>r.value).map(e=>[e.id,e])).values()];
 return {rows:rows.sort((a,b)=>a.date.localeCompare(b.date)),missing:dates.filter((_,i)=>responses[i].status==='rejected')};
}
let boardPolling=false;
async function pollBoard(){
 if(boardPolling)return;
 const gen=request,s=sport,l=slug(),date=$('date').value,end=s==='football'&&$('range').value==='week'?addDays(date,6):date;
 boardPolling=true;
 try{
  const data=await fixtures(s,l,date,end);
  if(gen!==request||['pulse','vip'].includes(document.body.dataset.mode)||desks.mode!=='board')return;
  if(!data.rows.length&&events.length&&['basketball','tennis','football'].includes(s)){fresh=false;$('status').textContent='Última cartelera disponible · '+stampText(captured)+' · Sin actualización en directo.';return}
  events=data.rows;remember(s,l,date,end,events);captured=new Date().toISOString();fresh=true;
  const detail=$('detail'),top=detail.getBoundingClientRect().top;
  const reading=top<innerHeight&&detail.getBoundingClientRect().bottom>0;
  render();
  if(reading){const delta=detail.getBoundingClientRect().top-top;if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'})}
  $('status').textContent='Cartelera actualizada · '+stampText(captured)+(selected?' · Abre el partido para renovar su ficha.':'');
  settle();
  const latest=selected&&events.find(x=>x.id===selected.id&&x.sport===selected.sport);
  if(latest&&latest.state!==selected.state)choose(latest);
  else if(latest?.state==='in'&&$('picks')?.querySelector('[data-live-picks]'))matchLive($('picks').querySelector('[data-live-picks]'),latest,periodRows,api);
  else if(!selected&&visible()[0])choose(visible()[0]);
 }catch{}finally{boardPolling=false}
}
async function load(){const previous=selected?.id;const id=++request;detailRequest++;clearRadar();events=[];selected=null;fresh=false;pick=null;render();$('detail').textContent='Selecciona un encuentro de la cartelera.';let l=slug(),date=$('date').value;if(!l||!date){$('status').textContent='Elige una competición del catálogo o escribe su código ESPN.';return}let s=sport;const end=s==='football'&&$('range').value==='week'?addDays(date,6):date;const cached=backup(s,l,date,end)||(archive.date===date&&archive.brief[s+'/'+l]);if(cached){events=cached.rows;captured=cached.stamp;render();if(visible()[0])choose(visible()[0])}$('status').textContent=cached?'Captura del '+date+' disponible · Consultando la cartelera…':'Consultando la jornada en ESPN…';
 try{let d=await fixtures(s,l,date,end,d=>{if(id!==request)return;events=d.rows;render();$('status').textContent=d.coverage});if(id!==request)return;if(cached&&['basketball','tennis','football'].includes(s)&&!d.rows.length)throw Error();events=d.rows;remember(s,l,date,end,events);captured=new Date().toISOString();fresh=true;$('status').textContent=(end!==date?'Del '+date+' al '+end+' · ':'')+(d.coverage||'ESPN')+' · Consulta '+stampText(captured)+(d.missing.length?' · Fechas sin respuesta: '+d.missing.join(', '):'')}
 catch{if(id!==request)return;$('status').textContent=cached?'Solo encuentros archivados del '+date+' · Captura '+stampText(captured)+' · Sin actualización en directo.':'No se pudo consultar esta competición. Usa Actualizar para reintentar.'}
 const activeBoard=events;for(const e of activeBoard.filter(x=>x.sport==='soccer'&&x.state==='pre'))official(e,()=>{if(id===request){render();refreshRef(e)}});
 boardReferences(events,()=>{if(id===request){render();if(selected)refreshRef(selected)}});
 render();if(visible()[0])choose(visible().find(e=>e.id===(selected?.id||previous))||visible()[0]);settle()}
async function histories(e,onPrimary,active=null){
 const progressive=!!active;
 active??=()=>true;
 const show=groups=>{if(onPrimary&&active()&&groups.some(g=>g.length))onPrimary(groups)};
 const progress=progressive?show:undefined;
 if(e.sport==='tennis')return tennisSeries(e,api,progress);
 if(e.sport==='football'&&e.slug==='nfl'&&e.external)return nflHistory(e).catch(()=>[[],[]]);
 if(e.sport==='soccer'&&e.external){
  const report=p=>p.catch(()=>[[],[]]).then(rows=>{if(progressive)show(rows);return rows});
  const [league,alternate]=await Promise.all([report(leagueHistory(e.historySlug?{...e,slug:e.historySlug}:e,progress)),report(extraHistory(e))]);
  return league.map((rows,i)=>rows.length>=alternate[i].length?rows:alternate[i]);
 }
 if(e.external&&!(e.source==='NBA.com'&&e.teams.every(t=>Number(t.id)<=30)))return leagueHistory(e).catch(()=>[[],[]]);
 const cal=new Date(e.date);
 const year=e.year||(e.sport==='basketball'&&e.slug==='nba'&&cal.getUTCMonth()>=8?cal.getUTCFullYear()+1:cal.getUTCFullYear());
 const path=(league,t,y)=>'sports/'+e.sport+'/'+league+'/teams/'+encodeURIComponent(t.id)+'/schedule?season='+y;
 const primary=e.teams.map(async t=>{
  async function read(l,y){try{return samples(await api(path(l,t,y),180000),t.id,e.date)}catch{return []}}
  let rows=await read(e.slug,year);
  if(active()&&rows.length<15&&e.sport==='soccer'&&e.slug!=='all')rows=mergeGames(rows,await read('all',year));
  if(active()&&rows.length<10)rows=mergeGames(rows,await read(e.slug,year-1));
  return rows;
 });
 const backup=(e.sport==='soccer'?leagueHistory(e.historySlug?{...e,slug:e.historySlug}:e,progress):e.sport==='basketball'&&e.slug==='nba'?nbaHistory(e):e.sport==='football'&&e.slug==='nfl'?nflHistory(e):Promise.resolve([[],[]])).catch(()=>[[],[]]).then(rows=>{if(progressive)show(rows);return rows});
 const [a,b]=await Promise.all(primary);if((progressive||e.sport==='soccer')&&a.length&&b.length)show([a,b]);
 const extra=await backup;
 return [a,b].map((rows,i)=>e.sport==='basketball'&&extra[i].length?mergeGames(rows,extra[i].filter(g=>!rows.some(x=>x.date.slice(0,10)===g.date.slice(0,10)&&x.home===g.home))):mergeGames(rows,extra[i]));
}
const nflLabels={totalYards:'Yardas totales',netPassingYards:'Yardas netas de pase',rushingYards:'Yardas por carrera',firstDowns:'Primeros downs',thirdDownEff:'Eficiencia en tercer down',fourthDownEff:'Eficiencia en cuarto down',turnovers:'Pérdidas de balón',possessionTime:'Tiempo de posesión',yardsPerPlay:'Yardas por jugada',totalOffensivePlays:'Jugadas ofensivas',redZoneAttempts:'Eficiencia en zona roja',interceptions:'Intercepciones',fumblesLost:'Balones sueltos perdidos'};
function row(...cells){return '<tr>'+cells.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>'}
function choices(e){return [e.teams[0].name,...(e.sport==='soccer'?['Empate']:[]),e.teams[1].name]}
function valid(e){return fresh&&Date.now()-Date.parse(e.captureTime||captured)<120000&&e.state==='pre'&&Date.parse(e.date)>Date.now()}
let listedPicks=[],scoutRun=0,brief=null;
setInterval(()=>{if(selected&&listedPicks.length&&!valid(selected)&&$('picks'))for(const b of $('picks').querySelectorAll('[data-savepick]')){b.disabled=true;b.textContent='Cuota vencida'}},15000);
function candidates(e,series,n){return compareMarkets(e,series,n).map(p=>({...p,stamp:e.captureTime||captured}))}
function pickPanel(e,series){
 if(e.state==='in'){listedPicks=[];return '<h3>Picks del partido en vivo</h3><div data-live-picks></div>'}
 const all=candidates(e,series,span);
 const unique=all.filter((p,i)=>all.findIndex(x=>x.i===p.i)===i);
 listedPicks=valid(e)?unique.filter(p=>p.backed).filter((p,i,a)=>a.findIndex(x=>(x.i<1000)===(p.i<1000))===i).slice(0,3):[];
 const reason=e.state!=='pre'?'El encuentro ya comenzó. Los cálculos previos solo sirven como referencia.':!valid(e)?'Actualiza la cartelera para consultar precios recientes.':!e.offers.length?'Sin cuotas completas publicadas para este partido.':!all.length?'Faltan resultados previos o una línea compatible para valorar este mercado.':'Ningún mercado supera juntos los filtros de probabilidad, precio, muestra y estabilidad.';
 const cards=listedPicks.map((p,i)=>{
  const title=i===0?'Pick principal de valor':'Alternativa con respaldo';const why=reasoning(p,series,span,brief);
  return '<article class="offercard '+(i===0?'main':'')+'"><small>'+title+'</small><h4>'+esc(p.choice)+'</h4><b class="quoted">Cuota '+fmt(p.price)+'</b> · '+esc(p.book)+'<p>Modelo '+pc(p.p)+' · Mercado sin margen '+pc(p.market)+' · Cuota justa '+fmt(p.fair)+'</p><p>EV '+pc(p.ev)+' · Diferencia '+((p.p-p.market)*100).toFixed(1)+' puntos porcentuales.</p><p>'+esc(why.evidence)+'</p><p>Al tomar la menor estimación de las dos ventanas y aplicar un ajuste adverso de tres puntos, la probabilidad de contraste es '+pc(p.stress)+'. La cuota límite en ese escenario es '+fmt(1/p.stress)+'.</p><p>'+esc(why.condition)+'</p><button data-savepick="'+i+'">Guardar pick</button></article>';
 }).join('');
 const spreads=unique.map(v=>{const group=all.filter(x=>x.i===v.i);const low=group.reduce((a,b)=>a.price<b.price?a:b,v);const high=group.reduce((a,b)=>a.price>b.price?a:b,v);return {low,high,gap:high.price/low.price-1}}).filter(x=>x.gap>=.05&&x.high.book!==x.low.book);
 const discrepancy=spreads.length?'<h4>Diferencias entre casas</h4>'+spreads.map(({low,high,gap})=>'<p>'+esc(high.choice)+': '+fmt(high.price)+' en '+esc(high.book)+' frente a '+fmt(low.price)+' en '+esc(low.book)+' ('+pc(gap)+' de diferencia).</p>').join(''):'';
 const table=all.length?'<details><summary>Ver '+all.length+' precios evaluados</summary><div class="tableScroll"><table><tr><th>Selección</th><th>Casa</th><th>Cuota</th><th>Justa</th><th>EV</th></tr>'+all.map(p=>'<tr><td>'+esc(p.choice)+'</td><td>'+esc(p.book)+'</td><td>'+fmt(p.price)+'</td><td>'+fmt(p.fair)+'</td><td>'+pc(p.ev)+'</td></tr>').join('')+'</table></div></details>':'';
 return '<h3>Picks estadísticos del encuentro</h3>'+(cards||'<p>'+reason+'</p>')+discrepancy+table+'<details><summary>Criterios de valor y riesgo</summary><p>El distintivo de mayor respaldo exige cuota entre 1.45 y 2.40, probabilidad estimada de 60 %, EV de 5 %, ocho partidos por equipo y ventaja positiva también al restar tres puntos porcentuales a la menor estimación entre las dos ventanas. Son filtros exploratorios. Una discrepancia puede deberse al modelo o a un cambio de alineación o de precio.</p></details>';
}
function renderLab(e,series){e.refreshQuery?.(series);periodRows=series;let v=series.map(x=>x.slice(0,span)),s=v.map(a=>stats(a.map(r=>r.a))),p=model(e.sport,...v),best=candidates(e,series,span)[0];pick=valid(e)&&best?.ev>0?best:null;
 const keepContext=$('match-context');if(keepContext)$('lab').after(keepContext);
 $('lab').innerHTML='<div id="picks">'+pickPanel(e,series)+'</div><div data-booklines></div><div id="advance"></div><section class="reading"><h3>Lectura del partido</h3>'+matchReport(e,series,span).map(line=>'<p>'+esc(line)+'</p>').join('')+'</section><h3>Forma reciente</h3>'+[5,10,15].map(n=>'<button class="period '+(n===span?'active':'')+'" data-n="'+n+'">'+n+' partidos</button>').join('')+'<p>Muestra previa al encuentro · '+v.map(x=>x.length).join(' / ')+' partidos disponibles.</p>'+(s.every(Boolean)?'<table><tr><th>Indicador</th><th>'+esc(e.teams[0].short)+'</th><th>'+esc(e.teams[1].short)+'</th></tr>'+[['Promedio a favor','mean'],['Mediana','median'],['Desviación estándar','sd']].map(([l,k])=>row(l,...s.map(x=>fmt(x[k])))).join('')+row('Promedio en contra',...v.map(a=>fmt(stats(a.map(t=>t.b)).mean)))+'</table><details><summary>Ver resultados de la muestra</summary>'+v.map((arr,i)=>'<b>'+esc(e.teams[i].name)+'</b>'+arr.map(t=>'<p>'+esc(day(t.date)+' · '+(t.home?'Local':'Visitante')+' vs. '+t.rival+' · '+t.a+'–'+t.b+' · '+(t.source||'ESPN'))+'</p>').join('')).join('')+'</details>':'<p>Historial insuficiente para esta comparación.</p>')+(p?'<h3>Probabilidad estimada</h3><p>'+choices(e).map((l,i)=>esc(l)+' <b>'+pc(p[i])+'</b>').join(' · ')+'</p><p>'+ (e.sport==='soccer'?'Poisson independiente a partir de goles a favor y en contra.':e.sport==='football'?'NFL: distribución empírica de márgenes recientes. Probabilidades de ganador condicionadas a que no haya empate. El EV considera devolución en caso de empate.':'Aproximación logística a partir del margen de puntos y su dispersión.')+' Ponderación por recencia. Estimación exploratoria. Consulta la comparación histórica de la liga cuando esté disponible.</p>':'');
 if(e.sport==='soccer'){const totals=document.createElement('section');totals.id='total-markets';$('advance').before(totals);totals.oninput=ev=>{if(!ev.target.matches('[data-total-offer]'))return;const value=ev.target.valueAsNumber;totals.querySelector('[data-total-verdict]').textContent=value>1?(value>=Number(ev.target.dataset.floor)?'Tu cuota alcanza el precio orientativo de esta línea.':'Tu cuota queda por debajo del precio orientativo.'):'Introduce una cuota decimal mayor que 1.'};totals.innerHTML=marketView(e,series,span)}
 const forecastNode=document.createElement('section');forecastNode.id='market-analysis';$('picks').after(forecastNode);
 function drawForecast(groups,players=[]){const rated=pricedForm(e,groups);
 e.analysisPlayers=players;e.analysisMarkets=matchMarkets(e,groups,players);e.analysisSeries=groups;e.updateTrends(groups,players);
 const chartFor=target=>e.trendRows.find(v=>v.category===target.category&&v.key===target.key&&
   (target.name?v.player?.name===target.name:v.side===target.side));
 const analysis=e.analysisMarkets.map((r,i)=>{
  const row=chartFor(r.trend);
  const view=row?'<button type="button" data-chart="'+i+'">Ver evidencia en la gráfica</button>':'';
  return '<article class="offercard"><small>'+esc(r.decision)+'</small><h4>'+esc(r.label)+'</h4><b>'+esc(r.book)+' · '+fmt(r.price)+'</b><p>'+esc(r.why)+'</p>'+view+'</article>';
 }).join('');
 forecastNode.onclick=event=>{
  const button=event.target.closest('[data-chart]');
  if(!button)return;
  const target=e.analysisMarkets[Number(button.dataset.chart)].trend;
  const row=chartFor(target);
  if(row)e.showTrend({id:row.id,line:target.line,over:target.over,venue:'all',size:10});
 };
 if(analysis){
  const families=new Set(e.analysisMarkets.map(r=>r.family));
  const extra=forecasts(e,groups).filter(x=>!(x.key==='result'&&families.has('ganador')||x.key==='margin'&&families.has('handicap')||families.has(x.key))).slice(0,3-e.analysisMarkets.length);
  forecastNode.innerHTML='<h3>Mercados analizados</h3>'+analysis+extra.map(x=>'<article class="offercard"><small>Estadística · pendiente de cuota</small><h4>'+esc(x.title)+'</h4><p>'+esc(x.why)+'</p><p>Falta una oferta comparable para evaluar el precio.</p></article>').join('');return
 }
 const pricedCards=rated.map(r=>'<article class="offercard"><b>'+esc(r.title)+'</b><p>'+esc(r.book)+' · Cuota '+fmt(r.price)+' · '+(r.archive?'Archivo':'Consulta')+' '+esc(stampText(r.time||e.captureTime))+'</p><p>'+esc(r.why)+'. Rendimiento histórico positivo en ambas muestras a este precio.</p></article>').join('');
 const rows=forecasts(e,groups).filter(x=>!(x.key==='total'&&(rated.some(r=>r.key==='total')||listedPicks.some(p=>p.i>=1000))||x.key==='result'&&listedPicks.some(p=>p.i<1000)));forecastNode.innerHTML=(pricedCards?'<h4>Rendimiento en la línea publicada</h4>'+pricedCards:'')+(rows.length?'<h4>Selecciones por rendimiento reciente</h4><p>Líneas estadísticas orientativas. Cada comparación usa los últimos partidos disponibles de ambos rivales.</p>'+rows.slice(0,3).map(x=>'<article class="offercard"><b>'+esc(x.title)+'</b><p>'+esc(x.why)+'</p></article>').join(''):'')}
 drawForecast(series);
 let detailed=series;
 if(e.state==='in')matchLive($('picks').querySelector('[data-live-picks]'),e,series,api);
 if(e.sport==='soccer'&&e.state==='pre'&&Date.parse(e.date)>Date.now()){const form=document.createElement('div');form.id='local-stats-line';$('total-markets').before(form);form.innerHTML=localLineForm();form.oninput=()=>compareLocal(form,e,detailed,span)}
 const form=document.createElement('div');form.id='recent-form';form.innerHTML=formView(e,series);$('advance').after(form);
 const nav=document.createElement('nav');nav.className='matchnav';nav.setAttribute('aria-label','Secciones del partido');
 const links=[...($('match-odds').hidden?[]:[['match-odds','Cuotas']]),['strong-trends','Tendencias'],['match-chat','Chat'],['market-analysis','Análisis'],['picks','Picks'],...(form.textContent?[['recent-form','Racha']]:[]),...(e.sport==='soccer'?[['total-markets','Mercados']]:[]),['match-context','Contexto'],...(feed(e)?[['field-records','Otra fuente']]:[])];
 nav.innerHTML=links.map(([id,label])=>'<a href="#'+id+'">'+label+'</a>').join('');$('detail').querySelector('.matchnav')?.remove();$('match-odds').before(nav);$('lab').prepend(forecastNode);
 const dock=document.createElement('div');forecastNode.after(dock);
 const updateStrong=(groups,players=[])=>{drawForecast(groups,players);const viewed=!!dock.querySelector('[data-result]')?.textContent;trendDesk(dock,e,groups,Date.parse(e.captureTime||captured),players,api);if(viewed)dock.querySelector('button')?.click()};
 trendDesk(dock,e,series,Date.parse(e.captureTime||captured),[],api);
 const contextNode=$('match-context');if(contextNode)$('advance').after(contextNode);
 const run=++scoutRun,gen=detailRequest;
 showAdvance(e,series,span,$('advance'),()=>run===scoutRun&&gen===detailRequest);
 if(e.sport==='basketball'&&e.slug==='nba')showNBA(e,series,span,api,()=>run===scoutRun&&gen===detailRequest,$('scouting'),(players,enriched)=>updateStrong(enriched,players));
 if(e.sport==='football'||(e.sport==='basketball'&&e.slug!=='nba')){
  const active=()=>run===scoutRun&&gen===detailRequest;
  const extract=e.sport==='football'?nflPlayers:extractPlayers;
  loadGameStats(e,series,api,active,extract).then(({enriched,players})=>{
   if(active())updateStrong(enriched,players);
  }).catch(()=>{});
 }
 if(e.sport==='soccer'&&e.external&&series.some(g=>g.some(x=>x.sofaId))){
  const active=()=>run===scoutRun&&gen===detailRequest;
  moreSoccerStats(series,active).then(enriched=>{
   if(!active())return;
   updateStrong(enriched);
   detailed=enriched;
   e.refreshQuery?.(enriched);
   $('total-markets').innerHTML=marketView(e,enriched,span);
  });
 }
 if(e.sport==='soccer'&&!e.external)loadScouting(e,series,span,api,()=>run===scoutRun&&gen===detailRequest,$('scouting'),(enriched,players)=>{updateStrong(enriched,players);detailed=enriched;e.refreshQuery?.(enriched);const f=$('local-stats-line');if(f&&f.querySelector('[data-q]').value)f.oninput();$('total-markets').innerHTML=marketView(e,enriched,span)});
}
const ticketBoard=()=>({events,selected,fresh,captured,currentDate:$('date').value});
const addToTicket=attachTicket($('boleto'),ticketBoard,ticketLookup({api,fixtures,histories,board:ticketBoard}));
async function choose(e,book='',force=false){e={...e};e.captureTime=captured;selected=e;brief=null;let gen=++detailRequest;pick=null;render();
 if(e.state==='pre'&&Date.parse(e.date)>Date.now()){$('detail').textContent='Consultando líneas de las casas para este partido…';const key=e.sport==='soccer'&&feedName(e);
  const [priced,archive]=await Promise.all([houseBoard({...e,offers:!force&&fresh&&Date.now()-Date.parse(captured)<120000?(e.boardOffers||e.offers||[]).map(o=>({...o,seenAt:captured})):[]},[],force),key?file(key).catch(()=>null):null]);
  if(gen!==detailRequest)return;
  e.boardOffers??=e.offers||[];e.offers=priced.offers;e.props=priced.props;e.specials=priced.specials;e.regionalStatus=priced.regionalStatus;e.captureTime=new Date().toISOString();e.references=[];
  if(archive&&Number.isFinite(Date.parse(archive.modified))&&Date.parse(archive.modified)<=Date.now()&&Date.now()-Date.parse(archive.modified)<7*86400000&&Date.parse(e.date)>Date.now()){
   const match=matchRow(archive.rows,e);
   if(match)e.references=board(match).map(o=>({...o,archive:true,quoteTime:archive.modified}));
  }
 }
 const allLines=e.state==='pre'&&Date.parse(e.date)>Date.now()?publishedRows(e):[];
 recordPrices(e,priceGroups({...e,selectedBook:''}));
 const books=[...new Set(allLines.map(x=>x.book))];
 if(book&&books.includes(book)){e.offers=e.offers.filter(o=>o.book===book);e.props=e.props?.filter(o=>o.book===book)}else book='';e.selectedBook=book;if(book)e.specials=e.specials?.filter(o=>o.book===book);
 const selector=books.length?'<label>Casa de apuestas <select id="pick-house"><option value="">Todas las casas disponibles</option>'+books.map(b=>'<option value="'+esc(b)+'" '+(book===b?'selected':'')+'>'+esc(b)+'</option>').join('')+'</select></label>':'';

 $('detail').innerHTML='<div class="hero"><div class="meta">'+esc(e.week?e.league+' · Semana '+e.week:e.league)+' · '+esc(state(e))+'</div>'+e.teams.map(t=>club(t,e)).join('')+'<div class="meta">'+esc(e.venue)+'</div></div><section id="match-odds"></section><div id="external"></div><div id="lab">Consultando historial…</div><div id="scouting"></div><div id="box"></div>'+(e.link?'<p><a href="'+esc(e.link)+'" target="_blank" rel="noopener">Ficha original · '+(e.source||(e.external?'TheSportsDB':'ESPN'))+'</a></p>':'');
 mountOdds($('match-odds'),e,selector,()=>choose(e,e.selectedBook,true));
 if($('pick-house'))$('pick-house').onchange=ev=>choose({...e,offers:e.boardOffers||e.offers},ev.target.value);
 const trends=document.createElement('section'),chat=document.createElement('section');
 e.trendRows=undefined;e.trendSelection=null;e.analysisSeries=undefined;e.analysisPlayers=[];
 $('match-odds').after(trends,chat);
 e.addTicket=(row,choice)=>addToTicket(e,row,choice);
 e.updateTrends=attachTrends(trends,e);
 attachChat(chat,e);
 if(e.sport==='tennis'){
  const nav=document.createElement('nav');
  nav.className='matchnav';
  nav.setAttribute('aria-label','Secciones del partido');
  nav.innerHTML='<a href="#strong-trends">Tendencias</a><a href="#match-chat">Chat</a><a href="#lab">Resultados</a>';
  if(!$('match-odds').hidden)nav.insertAdjacentHTML('afterbegin','<a href="#match-odds">Cuotas</a>');
  $('match-odds').before(nav);
  const node=$('lab');
  const score=e.teams.every(t=>/^\d+$/.test(String(t.score)))&&e.state!=='pre'?'<h3>Marcador de sets</h3><p>'+e.teams.map(t=>esc(t.name)+' <b>'+esc(t.score)+'</b>').join(' · ')+'</p>':'';
  const sets=e.teams.map(t=>t.sets||[]);
  const breakdown=sets[0].length&&sets[0].length===sets[1].length?'<p>'+sets[0].map((v,i)=>'Set '+(i+1)+' · '+esc(v)+'–'+esc(sets[1][i])).join(' | ')+'</p>':'';
  const head='<p>'+esc(e.league)+' · '+esc(state(e))+' · '+esc(e.source||'ESPN')+'</p>'+score+breakdown;
  node.innerHTML=head+'<p>Consultando los últimos partidos de cada tenista…</p>';
  const history=await tennisSeries(e,api);
  if(gen!==detailRequest)return;
  e.tennisHistory=history;e.updateTrends(history);node.innerHTML=head+'<h3>Resultados anteriores</h3>'+history.map((g,i)=>'<h4>'+esc(e.teams[i].name)+'</h4>'+(g.length?'<p>'+g.filter(x=>x.won).length+' victorias en '+g.length+' partidos. Media de '+(g.reduce((n,x)=>n+x.sets,0)/g.length).toFixed(1)+' sets.</p>'+g.slice(0,5).map(x=>'<p>'+esc(x.week?'Semana del '+x.week:day(x.date))+' · '+esc(x.rival)+' · '+(x.won?'Victoria':'Derrota')+' '+esc(x.score)+' · '+esc(x.source)+'</p>').join(''):'<p>Sin resultados anteriores identificados para este tenista en las fuentes consultadas.</p>')).join('');

  return;
 }
 $('external').before($('lab'));
 if(['soccer','football','basketball'].includes(e.sport)){const q=document.createElement('section');q.className='marketquery';$('lab').before(q);e.refreshQuery=attachQuery(e,q,()=>brief)}
 if(e.sport==='soccer'){const h=document.createElement('p');h.id='ref-head';$('detail').querySelector('.hero').append(h);refreshRef(e);fixtureOfficial(e,()=>refreshRef(e));official(e,()=>{refreshRef(e);if(e===selected&&brief&&$('match-context'))$('match-context').innerHTML=contextView(brief,e)})}
 const context=document.createElement('div');context.id='match-context';$('lab').after(context);context.setAttribute('aria-live','polite');context.innerHTML=contextView(null,e);
 const archiveNode=document.createElement('div');archiveNode.id='field-records';$('external').before(archiveNode);showRecords(e,archiveNode,()=>gen===detailRequest);
 $('external').insertAdjacentHTML('beforebegin',sourceLinks(e));
 showSource(e,$('external'),()=>gen===detailRequest);
 function updateContext(b){if(gen!==detailRequest)return;brief=b;e.analysisBrief=b;e.refreshQuery?.();refreshRef(e);context.innerHTML=contextView(b,e);if(e.state!=='in'&&$('picks'))$('picks').innerHTML=pickPanel(e,periodRows)}
 async function box(){if(e.sport==='tennis'){context.textContent='Cobertura adicional de contexto no disponible para este torneo.';return}try{let d=await api('sports/'+e.sport+'/'+e.slug+'/summary?event='+encodeURIComponent(e.event),45000);if(gen!==detailRequest)return;const b=facts(e,d);updateContext(b);enrich(e,d,b,api,updateContext).catch(()=>{});let teams=d.boxscore?.teams||[],mapped=e.teams.map(t=>teams.find(a=>a.team?.id===t.id)?.statistics||[]);e.queryBox=mapped;e.refreshQuery?.();let keys=[...new Set(mapped.flat().map(x=>x.name))];let html=keys.length?'<h3>'+(e.state==='pre'?'Estadísticas previas':'Estadísticas del partido')+'</h3><table><tr><th>Indicador</th>'+e.teams.map(t=>'<th>'+esc(t.short)+'</th>').join('')+'</tr>'+keys.map(k=>{let pair=mapped.map(a=>a.find(x=>x.name===k));return row((e.sport==='football'?nflLabels[k]:null)||pair.find(Boolean)?.label||k,...pair.map(t=>t?.displayValue??'—'))}).join('')+'</table>':'';for(let team of d.boxscore?.players||[]){for(let g of team.statistics||[]){if(!g.athletes?.length)continue;html+='<details><summary>'+esc(team.team?.displayName)+' · Jugadores</summary>'+g.athletes.map(a=>'<p><b>'+esc(a.athlete?.displayName)+'</b> '+esc((a.stats||[]).map((v,i)=>(g.labels?.[i]||'')+' '+v).join(' · '))+'</p>').join('')+'</details>'}}$('box').innerHTML=html}catch{if(gen===detailRequest)context.textContent='La ficha de contexto no está disponible para este encuentro.'}}
 if((e.source==='Sofascore'||e.sofaEvent)&&e.sport==='soccer'&&e.state!=='pre'){
  const supplemental=document.createElement('section');$('box').after(supplemental);
  fetch('/api/sofa-stats/'+encodeURIComponent(e.sofaEvent||e.event),{signal:AbortSignal.timeout(8500)}).then(async r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{if(gen!==detailRequest||!d.stats?.length)return;supplemental.innerHTML='<h3>Estadísticas del partido · Sofascore</h3><table><tr><th>Indicador</th>'+e.teams.map(t=>'<th>'+esc(t.name)+'</th>').join('')+'</tr>'+d.stats.map(x=>row(x.name,x.home,x.away)).join('')+'</table>'}).catch(()=>{});
 }
 if(!e.external)box();else context.textContent='Calendario y marcador de '+(e.source||'TheSportsDB')+'. Cobertura estadística según la competición.';try{let series=await histories(e,g=>{if(gen===detailRequest)renderLab(e,g)});if(gen===detailRequest)renderLab(e,series)}catch{if(gen===detailRequest)renderLab(e,[[],[]])}}
function saveSelection(p){if(!store.some(t=>t.id===p.e.id&&t.sport===p.e.sport&&t.choice===p.choice))store.push({deviceRecord:true,id:p.e.id,sport:p.e.sport,match:p.e.teams.map(t=>t.name).join(' vs. '),choice:p.choice,index:p.i,book:p.book,price:p.price,p:p.p,stamp:p.stamp,result:null});saved();syncLedger();}
function saved(){try{localStorage.setItem('oi-picks',JSON.stringify(store))}catch{}showHistory()}
function settle(){let changed=false;for(let p of store){let e=events.find(t=>t.sport===p.sport&&t.id===p.id);if(!e||e.state!=='post'||p.result!=null||!/final|full time|ft/i.test(e.detail))continue;let [a,b]=e.teams.map(t=>/^\d+$/.test(String(t.score))?Number(t.score):NaN);if(![a,b].every(Number.isFinite))continue;if(p.index>=1000){if(e.sport==='soccer'&&/pen|extra|aet/i.test(e.detail))continue;p.result=totalResult(p.index,a+b)?p.price-1:-1;changed=true;continue}if(e.sport==='football'&&a===b){p.result=0;changed=true;continue}let idx=a>b?0:a===b?1:e.sport==='soccer'?2:1;if(e.sport==='soccer'&&/pen|extra|aet/i.test(e.detail))continue;p.result=idx===p.index?p.price-1:-1;changed=true}if(changed){saved();syncLedger()}}
function historyState(p){if(p.result==null)return '<span class="hist-state pending">Pendiente</span>';const label=p.result>0?'Acertado':p.result<0?'Fallado':'Devuelto';return '<span class="hist-state '+(p.result>0?'win':p.result<0?'loss':'')+'">'+label+' · '+fmt(p.result)+' u</span>'}
function showHistory(){let closed=store.filter(x=>x.result!=null),net=closed.reduce((s,p)=>s+p.result,0);$('history').innerHTML=store.length?'<p>'+store.length+' registros en este navegador · '+closed.length+' resueltos · Balance '+fmt(net)+' u · Yield '+(closed.length?pc(net/closed.length):'—')+'</p>'+store.slice().reverse().map(p=>'<div class="pick"><b>'+esc(p.choice)+'</b> · '+fmt(p.price)+' · '+esc(p.book)+'<p>'+esc(p.match)+' · '+esc(stampText(p.stamp))+(p.deviceRecord?'':' · Registro anterior al historial por navegador')+' · '+historyState(p)+'</p></div>').join(''):'Los análisis que guardes aparecerán aquí. Se conservan con la cuota y la fecha de consulta.'}
$('detail').onclick=e=>{let n=e.target.dataset.n;if(n){span=Number(n);renderLab(selected,periodRows)}if(e.target.dataset.savepick!==undefined){let p=listedPicks[Number(e.target.dataset.savepick)];if(!p||!valid(p.e)){e.target.textContent='Actualiza la cartelera';return}saveSelection(p);e.target.textContent='Guardado';e.target.disabled=true}};
$('radar').onclick=async()=>{
 const gen=++scan,targets=visible().filter(e=>e.state==='pre'&&Date.parse(e.date)>Date.now()&&e.sport!=='tennis'),found=[];
 $('radar').disabled=true;
 for(let i=0;i<targets.length;i+=3){
  $('radarResult').textContent='Revisando antecedentes de '+(i+1)+' a '+Math.min(i+3,targets.length)+' de '+targets.length+' encuentros…';
  await Promise.all(targets.slice(i,i+3).map(async e=>{
   try{const g=await histories(e),p=candidates(e,g,10).find(p=>p.backed);
    if(p&&valid(e)){found.push({e,p,live:true});return}
    const lead=earlyLines(e,g,10).find(l=>l.enough);
    if(lead)found.push({e,p:lead,live:false});
   }catch{}
  }));
  if(gen!==scan)return;
 }
 found.sort((a,b)=>Number(b.live)-Number(a.live)||b.p.stress-a.p.stress);
 $('radarResult').innerHTML=found.slice(0,5).map(({e,p,live})=>'<button class="row" data-go="'+esc(e.id)+'"><b>'+esc(live?p.choice:p.label)+'</b> · '+(live?'Cuota '+fmt(p.price)+' · EV '+pc(p.ev):'Condicionada a cuota ≥ '+fmt(p.floor))+'<div class="hint">'+esc(e.teams.map(t=>t.name).join(' vs. '))+(live?' · '+esc(p.book):' · '+p.hits.map((h,i)=>h+'/'+p.counts[i]).join(' y ')+' antecedentes compatibles')+'</div></button>').join('')||'Sin selección con muestra y estabilidad suficientes para esta cartelera.';
 $('radar').disabled=false;
};
$('radarResult').onclick=e=>{let id=e.target.closest('[data-go]')?.dataset.go;if(id){span=10;choose(events.find(x=>x.id===id));$('detail').scrollIntoView({behavior:'smooth'})}};
$('export').onclick=()=>{let keys=['stamp','match','sport','choice','price','book','p','result'];let blob=new Blob(['\uFEFF'+[keys,...store.map(p=>keys.map(k=>p[k]??''))].map(a=>a.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='historial-odds.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('list').onclick=e=>{let id=e.target.closest('[data-id]')?.dataset.id;if(id){choose(events.find(x=>x.id===id));$('detail').focus({preventScroll:true});$('detail').scrollIntoView({behavior:'smooth',block:'start'})}};
const boardQuery=$('board-query'),queryForm=boardQuery.querySelector('form'),queryStatus=boardQuery.querySelector('[role=status]');
queryForm.onsubmit=ev=>{
 ev.preventDefault();const value=queryForm.querySelector('input').value.trim();
 const eligible=events.filter(e=>['soccer','basketball','football'].includes(e.sport));
 const matches=eligible.filter(e=>{try{return parseMarket(value,e).side>=0}catch{return false}});
 queryStatus.replaceChildren();
 async function openLine(e){if(selected?.id!==e.id||!selected.refreshQuery)await choose(e);if(selected?.id===e.id)selected.refreshQuery?.search(value)}
 if(matches.length===1){openLine(matches[0]);return}
 if(!matches.length){
  if(selected){try{if(parseMarket(value,selected).side<0){openLine(selected);return}}catch(error){queryStatus.textContent=error.message+' Comprueba la fecha, el deporte y la competición de la cartelera.';return}}
  queryStatus.textContent='No se encontró un equipo para esa línea. Comprueba la fecha, el deporte y la competición.';return;
 }
 queryStatus.textContent='Elige el encuentro: ';
 for(const e of matches){const button=document.createElement('button');button.type='button';button.textContent=e.teams.map(t=>t.name).join(' vs. ')+' · '+stampText(e.date);button.onclick=()=>openLine(e);queryStatus.append(button)}
};
const paceHistories=new Map();
function paceHistory(e){
 const key=[e.sport,e.slug,e.event,e.id].join('/');
 if(!paceHistories.has(key)){
  if(paceHistories.size>=60)paceHistories.delete(paceHistories.keys().next().value);
  const pending=histories(e).then(groups=>Promise.all(groups.map(async(g,i)=>{
   const rows=g.filter(x=>e.neutral||!x.neutral&&x.home===(i===0)).slice(0,5);
   return Promise.all(rows.map(async x=>{
    const values={score:x.a};
    if(!x.id||e.external)return values;
    try{const box=await api('sports/'+e.sport+'/'+(x.slug||e.slug)+'/summary?event='+encodeURIComponent(x.id),3600000);
     const team=box.boxscore?.teams?.find(t=>String(t.team?.id)===String(e.teams[i].id));
     for(const stat of team?.statistics||[]){const raw=stat.value??stat.displayValue;if(/^\d+$/.test(String(raw)))values[stat.name]=Number(raw)}
    }catch{}
    return values;
   }));
  })));
  paceHistories.set(key,pending);
 }
 return paceHistories.get(key);
}
const desks=deskController($('special'),fixtures,histories,()=>({s:sport,l:slug(),today:day(Date.now())}),
 e=>api('sports/'+e.sport+'/'+e.slug+'/summary?event='+encodeURIComponent(e.event)),paceHistory);
const vip=vipController($('special'),{
 fixtures,makeAnalysis:()=>analysisForDay(api,histories),save:saveSelection,ticket:addToTicket,
 setDate(date){$('date').value=date;vip.open(date,true)},
 async context(e,show){
  const d=await api('sports/'+e.sport+'/'+e.slug+'/summary?event='+encodeURIComponent(e.event),45000);
  const b=facts(e,d);show(contextView(b,e),b);
  await enrich(e,d,b,api,updated=>show(contextView(updated,e),updated));
 }
});
const pulse=pulseController($('special'),api,fixtures,paceHistory);
function switchView(mode){
 pulse.close();vip.close();
 if(mode!=='board'){request++;detailRequest++;clearRadar()}
 document.querySelector('.heading h1').textContent=({board:'Análisis de partidos',live:'En vivo',pulse:'Ritmo en vivo',vip:'Picks VIP'})[mode];
 document.body.dataset.mode=mode;$('special').hidden=mode==='board';
 for(const b of $('workspace-tabs').querySelectorAll('button')){b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode))}
 if(mode==='vip'){desks.switchTo('board');vip.open($('date').value||day(Date.now()));return}
 if(mode==='pulse'){desks.switchTo('board');pulse.open();return}
 desks.switchTo(mode);if(mode==='board')load();
}
$('workspace-tabs').onclick=ev=>{if(ev.target.dataset.mode)switchView(ev.target.dataset.mode)};
function refreshView(){if(document.body.dataset.mode==='vip'){vip.open($('date').value||day(Date.now()),true);return}if(document.body.dataset.mode==='pulse'){pulse.refresh();return}if(desks.mode==='board')load();else desks.refresh()}
setInterval(()=>{if(!document.hidden&&desks.mode==='live')desks.auto()},45000);
$('sports').onclick=e=>{if(e.target.dataset.s){sport=e.target.dataset.s;for(const id of ['league','search','state','band'])$(id).value='';tabs();refreshView()}};
$('quickDates').onclick=event=>{const button=event.target.closest('[data-offset]');if(button){$('date').value=addDays(day(Date.now()),Number(button.dataset.offset));refreshView()}};
$('date').value=day(Date.now());$('range').onchange=$('league').onchange=$('date').onchange=$('refresh').onclick=refreshView;function filter(){clearRadar();render();if(!visible().some(x=>x.id===selected?.id)){if(visible()[0])choose(visible()[0]);else{detailRequest++;selected=null;$('detail').textContent='Selecciona otro filtro para ver encuentros.'}}}
$('showAll').onclick=()=>{const reload=!!$('league').value;for(const id of ['search','state','league','band'])$(id).value='';if(reload)refreshView();else filter()};
$('search').oninput=$('state').onchange=$('band').onchange=filter;tabs();showHistory();load();$('clock').textContent=clock(Date.now())+' BOT';setInterval(()=>{$('clock').textContent=clock(Date.now())+' BOT';if(!['pulse','vip'].includes(document.body.dataset.mode)&&!document.hidden&&desks.mode==='board'&&!document.activeElement?.closest('form')&&(sport==='tennis'||events.some(e=>e.state==='in'))&&day(Date.now())===$('date').value)pollBoard()},60000);

function deviceHeaders(){
 let key=localStorage.getItem('oi-device-key');
 if(!key||!/^[0-9a-f]{64}$/.test(key)){key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem('oi-device-key',key)}
 return {'X-Pick-Device':key};
}
async function syncLedger(){let failure=false;for(const p of store){if(!p.deviceRecord||p.synced===String(p.result))continue;try{let r=await fetch('api/ledger',{method:'POST',headers:{...deviceHeaders(),'Content-Type':'application/json'},body:JSON.stringify(p)});if(!r.ok)throw Error();p.synced=String(p.result)}catch{failure=true}}saved();if(failure)$('history').insertAdjacentHTML('beforeend','<p>Guardado en este dispositivo. Sincronización pendiente.</p>')}
async function restoreLedger(){try{let r=await fetch('api/ledger',{headers:deviceHeaders()});if(!r.ok)return;let items=await r.json();if(!Array.isArray(items))return;for(const p of items){let old=store.find(t=>t.id===p.id&&t.sport===p.sport&&t.index===p.index);if(!old)store.push({...p,deviceRecord:true,synced:String(p.result)});else if(old.result==null&&p.result!=null)Object.assign(old,p,{synced:String(p.result)})}saved();await syncLedger()}catch{}}
restoreLedger();

fetch('/api/access',{cache:'no-store'}).then(r=>r.json()).then(a=>{
 if(a.state==='owner'){
  const link=document.querySelector('.accesslink');
  if(link){link.textContent='Creador';link.title='Acceso permanente';link.setAttribute('aria-label','Creador · Acceso permanente')}
 }else if(a.state==='active')setTimeout(()=>location.replace('/acceso'),Math.max(0,a.until-Date.now()));
 else if(a.state!=='paid')location.replace('/acceso');
}).catch(()=>{});
