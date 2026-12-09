// Both halves of the ten-game window must support the same selection.
export function vipEvidence(samples){
 if(!samples.length||samples.some(s=>s.length!==10))return null;
 const counts=samples.map(s=>({hits:s.filter(Boolean).length,last:s.slice(0,5).filter(Boolean).length}));
 if(counts.some(x=>x.hits<9||x.last<4))return null;
 const rate=Math.min(...counts.map(x=>x.hits))/10,z=1.96;
 const bound=(rate+z*z/20-z*Math.sqrt(rate*(1-rate)/10+z*z/400))/(1+z*z/10);
 return {counts,bound,floor:Math.ceil(100*1.08/bound)/100};
}

// Evaluate the exact threshold in each team's history, even if its best line differs.
export function vipTargets(event,groups,trends,inventory){
 const targets=[];
 for(const row of trends){
  const peers=vipHistory(event,groups,inventory,row);
  if(!peers.length||(row.category==='Partido'&&peers.length!==2))continue;
  const check=vipEvidence(peers.map(x=>x.logs.map(g=>row.over?g.value>row.line:g.value<row.line)));
  if(!check||check.floor>2.40)continue;
  targets.push({...row,check,subjects:peers.map(x=>x.subject)});
 }
 targets.sort((a,b)=>Number(['Goles','Victoria','Puntos totales'].includes(a.label))-Number(['Goles','Victoria','Puntos totales'].includes(b.label))||b.hits-a.hits||a.check.floor-b.check.floor);
 return targets.filter((r,i)=>targets.findIndex(x=>x.label===r.label)===i).slice(0,4);
}

export function vipHistory(event,groups,inventory,row){
 if(row.category==='Partido')return inventory.filter(x=>x.category==='Partido'&&x.label===row.label);
 const own=inventory.find(x=>x.category===row.category&&x.label===row.label&&x.subject===row.subject);
 if(!own)return [];
 if(row.category!=='Equipo')return [own];
 const side=event.teams.findIndex(t=>t.name===row.subject);
 if(side<0)return [];
 const key={'Córners del equipo':'corners','Amarillas del equipo':'yellow','Rojas del equipo':'red','Remates totales del equipo':'shots','Remates a puerta del equipo':'target','Fueras de juego del equipo':'offsides','Faltas del equipo':'fouls','Goles en la primera parte del equipo':'half'}[row.label];
 const logs=groups[1-side].slice(0,10).map(g=>{
  let value;
  if(row.label==='Victoria')value=Number(g.b>g.a);
  else if(['Goles del equipo','Puntos del equipo'].includes(row.label))value=g.b;
  else if(key&&Number.isFinite(g.totals?.[key])&&Number.isFinite(g.forTeam?.[key]))value=g.totals[key]-g.forTeam[key];
  return {value};
 });
 if(logs.length!==10||logs.some(v=>!Number.isFinite(v.value)||v.value<0))return [];
 return [own,{subject:'Rivales de '+event.teams[1-side].name,logs}];
}
