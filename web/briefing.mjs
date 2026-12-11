const clean=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').trim();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const countries={england:'GB',wales:'GB',scotland:'GB','northern ireland':'GB','united states':'US',usa:'US',spain:'ES',italy:'IT',germany:'DE',france:'FR',portugal:'PT',netherlands:'NL',turkey:'TR',belgium:'BE',brazil:'BR',argentina:'AR',bolivia:'BO',chile:'CL',peru:'PE',colombia:'CO',ecuador:'EC',mexico:'MX',uruguay:'UY',paraguay:'PY',canada:'CA',australia:'AU',japan:'JP'};
const leagueCountry={'eng.1':'GB','eng.2':'GB','esp.1':'ES','ita.1':'IT','ger.1':'DE','fra.1':'FR','bol.1':'BO',nfl:'US'};
const status={out:'baja',doubtful:'duda',questionable:'en evaluación',suspended:'suspendido',i:'lesionado',s:'suspendido',u:'no disponible',d:'duda'};
const shortTime=t=>new Date(t).toLocaleString('es-BO',{timeZone:'America/La_Paz'});
export function facts(e,d){
 const competition=d.header?.competitions?.find(x=>String(x.id)===String(e.id))||d.header?.competitions?.[0]||{},info=d.gameInfo||{},venue=info.venue||{};
 const officials=[...(info.officials||[]),...(competition.officials||[]),...(d.officials||[])];
 const role=v=>String(v.position?.displayName||v.position?.name||v.type?.text||v.role||'');
 const lead=officials.filter(v=>/^(referee|head referee|árbitro principal|arbitro|main referee|center referee)$/i.test(role(v)));
 const relevant=e.sport==='soccer'?(lead.length?lead:officials.filter(v=>!role(v))):officials;
 const refs=[...new Set(relevant.map(v=>[v.displayName||v.fullName||v.official?.displayName||v.athlete?.displayName||[v.firstName,v.lastName].filter(Boolean).join(' '),role(v)].filter(Boolean).join(' · ')).filter(Boolean))];

 const teams=e.teams.map(t=>{
  const group=d.rosters?.find(g=>String(g.team?.id)===String(t.id));
  const starters=(group?.roster||[]).filter(x=>x.starter===true).map(x=>x.athlete?.displayName).filter(Boolean);
  const standing=d.standings?.groups?.map(g=>g.standings?.entries||[]).find(rows=>rows.some(row=>String(row.id||row.team?.id)===String(t.id)));
  const index=standing?.findIndex(row=>String(row.id||row.team?.id)===String(t.id));
  const entry=standing?.[index];const get=k=>entry?.stats?.find(s=>s.name===k)?.displayValue;
  return {name:t.name,formation:group?.formation,starters,rank:entry?Number(get('rank'))||index+1:null,points:get('points'),played:get('gamesPlayed')};
 });
 return {teams,refs,venue,stakes:competition.isFinal?'Final':competition.isThirdPlace?'Partido por el tercer puesto':competition.altGameNote||competition.notes?.map(n=>n.headline).filter(Boolean).join(' · ')||'',sourceTime:Date.now(),injuries:[],sky:null,indoor:e.sport==='basketball'||venue.indoor===true};
}
function injuryList(e,d){
 return e.teams.flatMap(t=>{
 const group=d?.injuries?.find(g=>String(g.id||g.team?.id)===String(t.id));
 return (group?.injuries||[]).filter(x=>x.athlete?.displayName&&x.status).map(x=>({team:t.name,name:x.athlete.displayName,status:status[clean(x.status)]||x.status,date:x.date,source:'ESPN'}));
 });
}
async function local(path){const r=await fetch('/api/source/'+path,{signal:AbortSignal.timeout(27000)});if(!r.ok)throw Error();return r.json()}
export async function enrich(e,d,b,api,update){
 if(e.state!=='pre')return;
 const publish=()=>update(b);
 const weather=async()=>{
  const address=b.venue.address||{},code=countries[clean(address.country)]||(!address.country?leagueCountry[e.slug]:null);
  if(b.indoor||!['football','soccer'].includes(e.sport)||!address.city||!code)return;
  const p=new URLSearchParams({city:address.city,country:code,kickoff:e.date});
  try{b.sky=await local('weather?'+p);publish()}catch{}
 };
 const absences=async()=>{
  try{const injuries=await api('sports/'+e.sport+'/'+e.slug+'/injuries',90000);
   b.injuries=injuryList(e,injuries);b.reported=injuries.timestamp;publish()}catch{}
  if(e.slug!=='eng.1')return;
  try{
   const feed=await local('premier-availability');const aliases={'manchester city':'man city','manchester united':'man utd','tottenham hotspur':'spurs','wolverhampton wanderers':'wolves','nottingham forest':"nott m forest",'brighton   hove albion':'brighton','afc bournemouth':'bournemouth','leeds united':'leeds','newcastle united':'newcastle','west ham united':'west ham','leicester city':'leicester','ipswich town':'ipswich','hull city':'hull'};
   for(const team of e.teams){let name=clean(team.name);const match=feed.teams.find(t=>clean(t.name)===name||clean(t.name)===aliases[name]||t.code===team.short);
    if(!match)continue;
    for(const x of match.players){if(!b.injuries.some(v=>v.team===team.name&&clean(v.name)===clean(x.name)))b.injuries.push({team:team.name,...x,status:status[x.status]||x.status,source:'Fantasy Premier League'})}
   }
   b.fplTime=feed.checked;publish();
  }catch{}
 };
 const officials=async()=>{
  if(e.sport!=='soccer'||b.refs.length)return;
  try{const feed=await local('appointments');const matches=feed.rows.filter(x=>clean(x.home)===clean(e.teams[0].name)&&clean(x.away)===clean(e.teams[1].name)&&Math.abs(Date.parse(x.date)-Date.parse(e.date))<=3*3600000);
   if(matches.length===1){b.refs=[matches[0].ref];b.refSource='Sport News UK';publish()}
  }catch{}
 };
 await Promise.all([weather(),absences(),officials()]);
}
export function contextView(b,e){
 if(!b)return '<p>Consultando la ficha previa del encuentro…</p>';
 const lines=b.teams.map(t=>'<p><b>'+esc(t.name)+'</b> · '+(t.starters.length?('Titulares publicados ('+t.starters.length+')'+(t.formation?' · '+esc(t.formation):'')+': '+t.starters.map(esc).join(', ')):'Titulares pendientes en la ficha.')+'</p>').join('');
 const stakes=b.teams.filter(t=>t.rank!=null).map(t=>t.name+' ocupa el puesto '+t.rank+(t.points!=null?' con '+t.points+' puntos':'')+(t.played?' en '+t.played+' partidos':'')).join('. ');
 const sky=b.sky;
 return '<section class="reading"><h3>Contexto del encuentro</h3><h4>Qué se juega</h4><p>'+esc([b.stakes,stakes].filter(Boolean).join('. ')||'Sin fase o clasificación verificable para este cruce.')+'</p><h4>Alineaciones y bajas</h4>'+lines+(b.injuries.length?b.teams.map(t=>{const list=b.injuries.filter(x=>x.team===t.name);return list.length?'<p><b>'+esc(t.name)+'</b> · '+list.map(x=>esc(x.name)+' ('+esc(x.status)+', '+esc(x.source)+(x.date?' · '+esc(shortTime(x.date)):'')+')').join(' · ')+'</p>':''}).join(''):'<p>Sin bajas identificadas en las fuentes consultadas. La disponibilidad del plantel queda por confirmar.</p>')+'<h4>Arbitraje y condiciones</h4><p>'+esc(e.assignment?.ref||b.refs.join(', ')||e.previewInfo?.ref||'Designación arbitral pendiente en la ficha.')+(b.refSource?' · <a href="https://sport-news.co.uk/referees/" target="_blank" rel="noopener">Sport News UK</a>':'')+'</p><p>'+esc(b.indoor?'Sede cubierta.':sky?sky.city+' al inicio: '+sky.temp+' °C, viento '+sky.wind+' km/h y '+sky.rain+' % de probabilidad de precipitación. Pronóstico de Open-Meteo para la ciudad sede.':'Sin pronóstico horario verificado para la sede.')+(sky?' · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>':'')+'</p><p class="hint">Ficha ESPN · Consulta '+esc(shortTime(b.sourceTime))+(b.fplTime?' · Disponibilidad consultada en Fantasy Premier League '+esc(shortTime(b.fplTime)):'')+'</p></section>';
}
export function reasoning(p,groups,n,b){
 const samples=groups.map(g=>g.slice(0,n)),event=p.e;
 const total=p.i>=1000,line=total?Math.floor((p.i-1000)/2)/2:null;
 const evidence=samples.map((g,i)=>{
  const hits=g.filter(m=>total?(p.i%2?m.a+m.b<line:m.a+m.b>line):event.sport==='soccer'&&p.i===1?m.a===m.b:i===(p.i===0?0:1)?m.a>m.b:m.a<m.b).length;
  const what=total?'partidos cumplieron el total':event.sport==='soccer'&&p.i===1?'empates':i===(p.i===0?0:1)?'victorias':'derrotas';
  const avg=k=>(g.reduce((sum,match)=>sum+match[k],0)/g.length).toFixed(1);
  return event.teams[i].name+': '+hits+' de '+g.length+' '+what+' (promedio a favor '+avg('a')+' y en contra '+avg('b')+')';
 }).join('. ');
 const factors=[];
 if(b?.injuries.length){const x=b.injuries[0];factors.push('Revisar el rol de '+x.name+' ('+x.team+', '+x.status+').')}
 if(b?.sky&&(b.sky.wind>=25||b.sky.rain>=65))factors.push('El pronóstico exige revisar el ritmo previsto: viento '+b.sky.wind+' km/h y precipitación '+b.sky.rain+' %.');
 if(b?.teams.some(t=>!t.starters.length))factors.push('Faltan titulares publicados; comprobar la formación antes del inicio.');
 return {evidence,condition:factors.join(' ')||'Revisar cambios de plantilla y de cuota antes del inicio.'};
}
