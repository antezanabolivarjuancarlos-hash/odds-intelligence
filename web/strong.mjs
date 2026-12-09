import {markets} from './totals.mjs';
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decimal=x=>String(x).replace('.',',');
const soccerTeam={corners:[3.5,4.5,5.5],yellow:[1.5,2.5],red:[.5],shots:[9.5,11.5,13.5],target:[2.5,3.5,4.5],offsides:[1.5,2.5],fouls:[9.5,11.5],half:[.5,1.5]};
const nbaProps=[['pts','Puntos',[14.5,19.5,24.5]],['reb','Rebotes',[4.5,6.5,8.5]],['ast','Asistencias',[3.5,5.5,7.5]],['three','Triples',[1.5,2.5]],['pra','Puntos + rebotes + asistencias',[24.5,29.5,34.5]]];
export function strongLines(e,series,players=[],inventory=false){
 const rows=[];
 function family(category,subject,label,games,read,lines,binary){
  const logs=games.slice(0,10).map(g=>({...g,value:read(g)}));
  if(logs.length!==10||logs.some(g=>!Number.isFinite(g.value)))return;
  if(inventory){rows.push({category,subject,label,logs,binary,line:lines[0]});return}
  const options=[];
  for(const line of lines)for(const over of [true,false]){
   const flags=logs.map(g=>over?g.value>line:g.value<line),hits=flags.filter(Boolean).length;
   if(hits<8)continue;
   const p=hits/10,z=1.645;
   const bound=(p+z*z/20-z*Math.sqrt(p*(1-p)/10+z*z/400))/(1+z*z/10);
   const title=label+' · '+(binary?(over?'sí':'no'):(over?'más de ':'menos de ')+decimal(line));
   options.push({category,subject,label,title,hits,floor:Math.ceil(100/bound)/100,logs,flags,line,over});
  }
  // Break ties with the more demanding line to avoid parallel cards for adjacent thresholds.
  options.sort((a,b)=>b.hits-a.hits||(a.over===b.over?(a.over?b.line-a.line:a.line-b.line):0));
  if(options.length)rows.push(options[0]);
 }
 for(const [i,g] of series.entries()){
  const team=e.teams[i].name,football=e.sport==='soccer';
  if(!football&&!['basketball','football'].includes(e.sport))continue;
  family('Equipo',team,'Victoria',g,x=>Number(x.a>x.b),[.5],true);
  if(football){
   family('Equipo',team,'Goles del equipo',g,x=>x.a,[.5,1.5,2.5]);
   for(const [key,label,lines] of markets){
    const value=x=>key==='goals'?x.a+x.b:key==='both'?Number(x.a>0&&x.b>0):key==='second'&&Number.isFinite(x.totals?.half)?x.a+x.b-x.totals.half:x.totals?.[key];
    family('Partido',team,label,g,value,lines,key==='both');
    if(soccerTeam[key])family('Equipo',team,label+' del equipo',g,x=>x.forTeam?.[key],soccerTeam[key]);
   }
  }else{
   const nba=e.sport==='basketball',published=e.offers?.map(o=>o.totalMarket?.line).filter(l=>Number.isFinite(l)&&l%1===.5)||[];
   family('Partido',team,'Puntos totales',g,x=>x.a+x.b,[...new Set([...published,...(nba?[209.5,219.5,229.5]:[37.5,43.5,49.5])])]);
   family('Equipo',team,'Puntos del equipo',g,x=>x.a,nba?[99.5,109.5,119.5]:[16.5,20.5,24.5]);
  }
 }
 for(const p of players){
  if(p.flag)continue;
  const props=e.sport==='basketball'?nbaProps:[['shots','Remates',[1.5,2.5]],['target','Remates a puerta',[.5,1.5]]];
  for(const [key,label,lines] of props)family('Jugador',p.name+' · '+p.team,label,p.logs,g=>g[key],lines);
 }
 return rows.sort((a,b)=>b.hits-a.hits||a.label.localeCompare(b.label,'es'));
}
export function strongPanel(node,e,series){
 let group='Todos',min=8,data=[];
 function draw(){
  const all=data.filter(x=>x.hits>=min&&(group==='Todos'||x.category===group));
  const matches=[];
  for(const h of [10,9,8]){
   const tier=all.filter(x=>x.hits===h),shown=new Set();
   for(const x of tier){if(!shown.has(x.label)){matches.push(x);shown.add(x.label)}}
   matches.push(...tier.filter(x=>!matches.includes(x)));
  }
  const card=x=>'<article class="trendcard"><div><strong>'+x.hits+'/10</strong><small>'+safe(x.category)+'</small></div><section><b>'+safe(x.title)+'</b><p>'+safe(x.subject)+' · '+(x.category==='Partido'?'total de sus encuentros':x.category==='Jugador'?'apariciones con minutos':'producción propia')+'</p><details><summary>Ver los diez registros y el precio orientativo</summary><p>Umbral histórico '+decimal(x.floor.toFixed(2))+'. Calculado con el límite inferior de Wilson al 90 %. Confirma la línea y la cuota de tu casa.</p>'+x.logs.map((g,i)=>'<div class="logrow"><time>'+safe(g.date.slice(0,10))+'</time><span>'+safe(g.rival)+'</span><b>'+g.value+' · '+(x.flags[i]?'Cumplió':'Falló')+'</b></div>').join('')+'</details></section></article>';
  node.innerHTML='<h3>Tendencias históricas de 8/10 o más</h3><p>Umbrales de estudio sin confirmación de casa. Últimos diez partidos o apariciones, del más reciente al más antiguo. La frecuencia histórica por sí sola no demuestra valor a la cuota actual.</p><div class="strongfilter"><label>Mercado <select data-cat>'+['Todos','Partido','Equipo','Jugador'].map(v=>'<option '+(v===group?'selected':'')+'>'+v+'</option>').join('')+'</select></label><label>Aciertos <select data-min>'+[8,9,10].map(v=>'<option value="'+v+'" '+(v===min?'selected':'')+'>'+v+'/10'+(v<10?' o más':'')+'</option>').join('')+'</select></label></div>'+(matches.length?matches.slice(0,3).map(card).join('')+(matches.length>3?'<details><summary>Ver las otras '+(matches.length-3)+' tendencias</summary>'+matches.slice(3).map(card).join('')+'</details>':''):'<p>Ninguna línea reúne el mínimo elegido con diez registros completos en los datos disponibles.</p>');
 }
 node.onchange=ev=>{if(ev.target.matches('[data-cat]'))group=ev.target.value;else if(ev.target.matches('[data-min]'))min=Number(ev.target.value);else return;draw()};
 function update(groups,players=[]){data=strongLines(e,groups,players);draw()}
 update(series);return update;
}
