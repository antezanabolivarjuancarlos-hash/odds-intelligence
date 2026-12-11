import {boxTeams,withTeamStats} from './boxes.mjs';
const metrics={pts:'Puntos',reb:'Rebotes',ast:'Asistencias',three:'Triples',pra:'Puntos + rebotes + asistencias'};
const labels={pts:'PTS',reb:'REB',ast:'AST',three:'3PT',min:'MIN',stl:'STL',blk:'BLK',to:'TO',ft:'FT',fg:'FG',oreb:'OREB',dreb:'DREB',pf:'PF'};
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const mean=(a,key)=>avg(a.map(x=>x[key]).filter(Number.isFinite));
const fmt=x=>Number.isFinite(x)?x.toFixed(1):'—';
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const time=d=>new Date(d).toLocaleString('es-BO',{timeZone:'America/La_Paz'});
export function extractPlayers(d){
 if(!d.header?.competitions?.[0]?.status?.type?.completed)return {};
 const teams={};
 for(const side of d.boxscore?.players||[]){
  const rows=new Map();
  for(const group of side.statistics||[]){
   for(const p of group.athletes||[]){
    if(!p.athlete?.id||p.didNotPlay||!p.stats?.length)continue;
    const result={id:p.athlete.id,name:p.athlete.displayName,photo:p.athlete.headshot?.href||p.athlete.headshot,starter:p.starter};
    for(const [key,label] of Object.entries(labels)){
     const raw=p.stats[group.labels?.indexOf(label)];
     if(raw==null||String(raw).trim()==='')continue;
     let s=String(raw);
     if(['three','fg','ft'].includes(key))s=s.split('-')[0];
     let value=key==='min'&&/^\d+:\d{2}$/.test(s)?Number(s.split(':')[0])+Number(s.split(':')[1])/60:Number(s);
     if(Number.isFinite(value)&&value>=0)result[key]=value;
    }
    if(result.min>0){if([result.pts,result.ast,result.reb].every(Number.isFinite))result.pra=result.pts+result.ast+result.reb;rows.set(result.id,result)}
   }
  }
  teams[side.team.id]=[...rows.values()];
 }
 return teams;
}
export function evaluateLine(logs,key,line){
 const values=logs.map(g=>g[key]).filter(Number.isFinite);
 const n=values.length;if(!n)return null;
 const k=values.filter(x=>x>line).length,p=k/n,z=1.645;
 const lower=(p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/(1+z*z/n);
 return {n,k,rate:p,floor:lower>0?Math.ceil(100/lower)/100:null};
}
const cached=new Map(),pending=new Map();
function fetchBox(id,api){
 if(cached.has(id))return Promise.resolve(cached.get(id));
 if(!pending.has(id))pending.set(id,api('sports/basketball/nba/summary?event='+id,0,true).then(payload=>({
  players:extractPlayers(payload),teams:boxTeams(payload,'basketball','nba')
 })).then(data=>{
  if(Object.keys(data.players).length||data.teams.length){cached.set(id,data);if(cached.size>250)cached.delete(cached.keys().next().value)}return data;
 }).finally(()=>pending.delete(id)));
 return pending.get(id);
}
function collect(e,records,rosters,injuries){
 return e.teams.flatMap((team,i)=>{
  const players=new Map();
  for(const r of records[i].sort((a,b)=>b.date.localeCompare(a.date))){
   for(const player of r.data[team.id]||[]){
    if(!players.has(player.id))players.set(player.id,{team:team.short,side:i,id:player.id,name:player.name,photo:player.photo,logs:[]});
    players.get(player.id).logs.push({...player,date:r.date,rival:r.rival,home:r.home,neutral:r.neutral,source:"ESPN"});
   }
  }
  const roster=rosters[i]?.athletes;
  const issues=injuries?.injuries?.find(group=>String(group.id)===String(team.id))?.injuries||[];
  return [...players.values()].map(p=>{
   const member=roster?.find(x=>x.id===p.id);
   const flag=issues.find(x=>x.athlete?.id===p.id||x.athlete?.displayName===p.name)||member?.injuries?.[0];
   return {...p,photo:p.photo||member?.headshot?.href,member:!!member,flag:flag?.status||flag?.type?.description||'',issueDate:flag?.date,minutes:mean(p.logs,'min')};
  });
 }).sort((a,b)=>b.minutes-a.minutes);
}
export async function showNBA(e,series,span,api,active,el,onStrong){
 el.innerHTML='<h3>Jugadores NBA</h3><p role="status">Consultando planillas, plantillas y reporte de lesiones…</p>';
 const prefix='sports/basketball/nba/';
 const context=Promise.all([...e.teams.map(t=>api(prefix+'teams/'+t.id+'/roster',180000)),api(prefix+'injuries',90000)].map(x=>x.catch(()=>null)));
 const jobs=series.flatMap((g,i)=>g.slice(0,Math.max(10,span)).map(game=>({game,i}))).filter(x=>x.game.id);
 let next=0,done=0;const records=[[],[]],enriched=series.map(g=>[...g]);
 async function work(){while(active()&&next<jobs.length){const {game,i}=jobs[next++];try{const {players:data,teams}=await fetchBox(game.id,api);enriched[i][series[i].indexOf(game)]=withTeamStats(game,teams,e.teams[i]);if(data[e.teams[i].id]?.length)records[i].push({...game,data})}catch{}done++;if(active())el.querySelector('p').textContent='Planillas revisadas: '+done+' de '+jobs.length}}
 await Promise.all(Array.from({length:4},work));
 const [r0,r1,inj]=await context;if(!active())return;
 const allPlayers=collect(e,records,[r0,r1],inj);onStrong?.(allPlayers.map(p=>({...p,vipAvailable:!!inj?.timestamp&&Math.abs(Date.now()-Date.parse(inj.timestamp))<86400000&&p.member&&!p.flag&&mean(p.logs.slice(0,5),'min')>=20,logs:p.logs.filter(g=>series[e.teams.findIndex(t=>t.short===p.team)]?.slice(0,10).some(x=>x.date===g.date))})),enriched);
 const players=allPlayers.map(p=>({...p,vipAvailable:!!inj?.timestamp&&Math.abs(Date.now()-Date.parse(inj.timestamp))<86400000&&p.member&&!p.flag&&mean(p.logs.slice(0,5),'min')>=20,logs:p.logs.filter(g=>series[e.teams.findIndex(t=>t.short===p.team)]?.slice(0,span).some(x=>x.date===g.date))})).filter(p=>p.logs.length).map(p=>({...p,minutes:mean(p.logs,'min')}));
 const pre=e.state==='pre'&&Date.parse(e.date)>Date.now();
 const recentReport=inj?.timestamp&&Math.abs(Date.now()-Date.parse(inj.timestamp))<86400000;
 const leads=[];
 for(const p of players){
  if(!pre||p.flag||(!p.member&&[r0,r1].every(r=>r?.athletes?.length))||p.logs.length<5||p.minutes<20||Date.parse(e.date)-Date.parse(p.logs[0].date)>7*86400000||mean(p.logs.slice(0,3),'min')<.8*p.minutes)continue;
  for(const [key,lines] of Object.entries({pts:[14.5,19.5,24.5,29.5],reb:[4.5,6.5,8.5],ast:[3.5,5.5,7.5],three:[1.5,2.5,3.5],pra:[24.5,29.5,34.5]})){
   const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
   const matched=(e.props||[]).filter(q=>q.stat===key&&normal(q.player)===normal(p.name)&&Date.now()-Date.parse(q.quoteTime)<3600000);
   if(matched.length){
    for(const q of matched)for(const [i,price] of q.prices.entries()){
     const v=evaluateLine(i?p.logs.map(g=>({...g,[key]:Number.isFinite(g[key])?-g[key]:null})):p.logs,key,i?-q.line:q.line);
     if(v?.n>=5&&v.rate>=.6&&v.floor)leads.push({p,key,...v,line:q.line,under:i,price,book:q.book});
    }
   }else{
    const options=lines.map(line=>({line,...evaluateLine(p.logs,key,line)})).filter(v=>v.n>=5&&v.rate>=.70&&v.floor);
    if(options.length)leads.push({p,key,...options.at(-1)});
   }
  }
 }
 leads.sort((a,b)=>Number(!!b.price)-Number(!!a.price)||a.floor-b.floor||b.n-a.n);
 const top=leads.filter((x,i)=>leads.findIndex(y=>y.p.id===x.p.id)===i).slice(0,3);
 const cards=top.map(x=>'<article class="offercard"><b>'+esc(x.p.name)+' · '+(x.under?'Menos':'Más')+' de '+x.line+' '+metrics[x.key].toLowerCase()+'</b><p>'+x.k+'/'+x.n+' apariciones cumplieron la selección · '+fmt(x.p.minutes)+' min por aparición · Precio mínimo orientativo '+x.floor.toFixed(2)+'. '+(x.price?esc(x.book)+' · cuota publicada '+x.price.toFixed(2)+'.':'Sin precio publicado para esta línea.')+' '+(recentReport&&x.p.member?'En plantilla, sin incidencia listada.':'Disponibilidad por confirmar.')+'</p></article>').join('');
 const count=records.map(g=>g.length).join(' / ');
 el.innerHTML='<h3>Jugadores NBA · líneas para vigilar</h3><p>Planillas con datos por equipo: '+count+'. ESPN · Consulta '+time(Date.now())+' (Bolivia).</p>'+(cards||'<p>'+(!pre?'Partido iniciado o finalizado. Análisis histórico disponible.':!recentReport?'Sin reporte de lesiones actualizado para recomendar jugadores.':'Ningún jugador reunió los criterios de minutos, disponibilidad y frecuencia.')+'</p>')+'<p>Las líneas son de seguimiento. Contrasta el precio con tu casa. El mínimo usa el límite inferior de Wilson al 90 % para la frecuencia histórica. Un cambio de minutos o de quinteto puede invalidar la lectura.</p><p>Lesiones ESPN: '+(inj?.timestamp?time(inj.timestamp):'sin fecha confirmada')+' · <a href="https://www.nba.com/players/injury-report" target="_blank" rel="noopener">Parte oficial NBA</a></p><h3>Comparar jugadores</h3>';
 if(!players.length){el.insertAdjacentHTML('beforeend','<p>Sin apariciones con minutos y estadísticas verificables en esta ventana.</p>');return}
 el.insertAdjacentHTML('beforeend','<label>Jugador <select class="athlete">'+players.map((p,i)=>'<option value="'+i+'">'+esc(p.team+' · '+p.name)+'</option>').join('')+'</select></label><div class="athleteReport"></div>');
 const select=el.querySelector('.athlete'),panel=el.querySelector('.athleteReport');
 function render(){
  const p=players[Number(select.value)];
  panel.innerHTML='<p>'+p.logs.length+' apariciones · '+p.logs.filter(g=>g.starter).length+' titularidades · '+fmt(p.minutes)+' min de media · Últimas tres: '+fmt(mean(p.logs.slice(0,3),'min'))+' min.</p><p>Estado actual: '+(p.flag?esc(p.flag)+(p.issueDate?' · '+time(p.issueDate):''):recentReport&&p.member?'En plantilla, sin incidencia listada':'Disponibilidad sin confirmar')+'</p><div class="tableScroll"><table><tr><th>Media</th>'+Object.keys(metrics).map(k=>'<th>'+metrics[k]+'</th>').join('')+'</tr><tr><td>Por aparición</td>'+Object.keys(metrics).map(k=>'<td>'+fmt(mean(p.logs,k))+'</td>').join('')+'</tr></table></div><details><summary>Ver partidos y minutos</summary><div class="tableScroll"><table><tr><th>Fecha / rival</th><th>Min.</th><th>Pts.</th><th>Reb.</th><th>Ast.</th><th>3PM</th></tr>'+p.logs.map(g=>'<tr><td>'+esc(time(g.date).split(',')[0]+' · '+g.rival)+'</td>'+['min','pts','reb','ast','three'].map(k=>'<td>'+fmt(g[k])+'</td>').join('')+'</tr>').join('')+'</table></div></details><label>Mercado <select class="market">'+Object.entries(metrics).map(([k,l])=>'<option value="'+k+'">'+l+'</option>').join('')+'</select></label> <label>Más de <input type="number" class="line" min="0.5" step="1" value="19.5"></label> <label>Cuota decimal <input type="number" min="1.01" step="0.01" class="price" placeholder="Ej. 1.85"></label><p class="estimate"></p>';
  function assess(){const line=panel.querySelector('.line').valueAsNumber,key=panel.querySelector('.market').value,price=panel.querySelector('.price').valueAsNumber;
   const v=line>=0&&line%1===.5&&evaluateLine(p.logs,key,line);
   panel.querySelector('.estimate').textContent=v?v.k+' de '+v.n+' superaron la línea.'+(v.floor?' Precio orientativo desde '+v.floor.toFixed(2)+'.':'')+(Number.isFinite(price)&&price>1&&v.floor?(price>=v.floor?' La cuota introducida supera o iguala el umbral.':' La cuota introducida queda por debajo del umbral.'):''):'Usa una línea con medio punto y datos disponibles.'}
  panel.oninput=assess;assess();
 }
 select.onchange=render;render();
}
