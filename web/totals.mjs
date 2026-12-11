export const markets=[
 ['yellow','Amarillas',[3.5,4.5,5.5]],['corners','Córners',[8.5,9.5,10.5]],
 ['goals','Goles',[1.5,2.5,3.5]],['both','Ambos marcan',[.5]],['second','Goles en la segunda parte',[.5,1.5,2.5]],['offsides','Fueras de juego',[2.5,3.5,4.5]],
 ['half','Goles en la primera parte',[.5,1.5]],['red','Rojas',[.5]],
 ['target','Remates a puerta',[7.5,8.5,9.5]],['shots','Remates totales',[21.5,23.5,25.5]],['fouls','Faltas',[20.5,23.5,26.5]]
];
const esp={half:'firstHalfGoals',offsides:'offsides',yellow:'yellowCards',red:'redCards',corners:'wonCorners',target:'shotsOnTarget',shots:'totalShots',fouls:'foulsCommitted'};
export function addDetails(series,histories){
 return series.map((group,i)=>group.map(g=>{
  const h=histories[i].find(x=>x.id&&g.id===x.id);if(!h)return g;
  const totals={...g.totals};
  for(const [key,stat] of Object.entries(esp))if(totals[key]==null&&[h.own[stat],h.allowed[stat]].every(Number.isFinite))totals[key]=h.own[stat]+h.allowed[stat];
  const forTeam={...g.forTeam};for(const [key,stat] of Object.entries(esp))if(Number.isFinite(h.own[stat]))forTeam[key]=h.own[stat];
  for(const key of ['saves','possessionPct','totalPasses','accuratePasses','totalCrosses','totalTackles','interceptions']){
   if(Number.isFinite(h.own[key]))forTeam[key]=h.own[key];
   if([h.own[key],h.allowed[key]].every(Number.isFinite))totals[key]=h.own[key]+h.allowed[key];
  }
  return {...g,totals,forTeam,statsSource:g.statsSource?'ESPN · '+g.statsSource:'ESPN'};
 }));
}
export function matchMarkets(series,n,custom=null){
 const options=custom?markets.filter(m=>m[0]===custom.key).map(([k,l])=>[k,l,[custom.line]]):markets;
 return options.map(([key,label,lines])=>{
  const groups=series.map(g=>g.slice(0,n).map(x=>key==='goals'?x.a+x.b:key==='both'?Number(x.a>0&&x.b>0):key==='second'&&Number.isFinite(x.totals?.half)?x.a+x.b-x.totals.half:x.totals?.[key]).filter(Number.isFinite));
  const counts=groups.map(g=>g.length);
  if(Math.min(...counts)<3)return {key,label,counts};
  const choices=[];
  for(const line of lines)for(const over of (custom?[custom.over]:[true,false])){
   const check=v=>over?v>line:v<line;
   const hits=groups.map(g=>g.filter(check).length);
   const support=Math.min(...hits.map((h,i)=>(h+1)/(counts[i]+2)),...groups.map(g=>(g.slice(0,5).filter(check).length+1)/(Math.min(5,g.length)+2)));
   const floor=Math.max(1.45,Math.ceil(105/support)/100);
   const eligible=Math.min(...counts)>=8&&support>=.6&&floor<=2.4;
   choices.push({key,label,counts,hits,support,floor,eligible,title:key==='both'?'Ambos marcan · '+(over?'sí':'no'):label+' · '+(over?'más':'menos')+' de '+String(line).replace('.',',')});
  }
  return choices.sort((a,b)=>b.support-a.support)[0];
 });
}
const safe=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function marketView(e,series,n){
 const all=matchMarkets(series,n),teams=e.teams.map(t=>safe(t.name));
 const evidence=p=>teams.map((t,i)=>t+' en '+p.hits[i]+' de '+p.counts[i]).join(' · ');
 const pick=all.filter(p=>p.eligible&&p.key!=='red').sort((a,b)=>b.support-a.support)[0];
 const pre=e.state==='pre'&&Date.parse(e.date)>Date.now();
 return (pre&&pick?'<article class="offercard main"><small>Recomendación por tendencia · sujeta a cuota</small><h4>'+pick.title+'</h4><b>Considerar desde '+pick.floor.toFixed(2)+'</b><p>'+evidence(pick)+'. Se cuenta el total de ambos equipos en cada encuentro anterior. La selección conserva respaldo en los cinco más recientes de cada lado.</p><label>Cuota disponible <input type="number" data-total-offer min="1.01" step="0.01" placeholder="Ej. 1,85" data-floor="'+pick.floor+'"></label><p data-total-verdict aria-live="polite"></p></article>':'')+
 '<details><summary>Ver once mercados del partido completo</summary><div class="tableScroll"><table><tr><th>Mercado y línea</th><th>'+teams[0]+'</th><th>'+teams[1]+'</th></tr>'+
 all.map(p=>'<tr><td>'+(p.title||p.label)+'</td>'+p.counts.map((c,i)=>'<td>'+(p.hits?p.hits[i]+'/'+c:c+' con dato')+'</td>').join('')+'</tr>').join('')+'</table></div><p class="hint">Cada columna indica en cuántos partidos del equipo se cumplió la línea. Con menos de tres registros en algún lado se muestra solo la cobertura. El precio orientativo usa la menor frecuencia suavizada de ambos equipos y ambas ventanas, con un margen del 5 %. Explorar varias líneas puede sobreestimar el respaldo histórico.</p></details>';
}

export function localLineForm(){
 return '<details><summary>Analizar la línea exacta de mi casa</summary><p>Introduce el total publicado para ambos equipos y una línea terminada en ,5.</p><label>Mercado <select data-k>'+markets.filter(m=>m[0]!=='both').map(([k,l])=>'<option value="'+k+'">'+l+'</option>').join('')+'</select></label> <label>Selección <select data-side><option value="over">Más de</option><option value="under">Menos de</option></select></label> <label>Línea <input type="number" min=".5" step="1" data-line placeholder="4,5"></label> <label>Cuota decimal <input type="number" min="1.01" step=".01" data-q placeholder="1,85"></label><p data-answer aria-live="polite"></p></details>';
}
export function compareLocal(el,e,g,n){
 const line=el.querySelector('[data-line]').valueAsNumber,q=el.querySelector('[data-q]').valueAsNumber;
 const out=el.querySelector('[data-answer]');
 if(!(line>=.5&&line%1===.5&&q>1)){out.textContent='Introduce la línea de medio punto y su cuota decimal.';return}
 const [p]=matchMarkets(g,n,{key:el.querySelector('[data-k]').value,line,over:el.querySelector('[data-side]').value==='over'});
 if(!p.hits){out.textContent='Muestra insuficiente para esa línea. Registros por equipo: '+p.counts.join(' / ');return}
 out.textContent=p.title+'. '+e.teams.map((t,i)=>t.name+' '+p.hits[i]+'/'+p.counts[i]).join(' · ')+'. '+(p.eligible&&q>=p.floor&&q<=2.4?'Pick con respaldo a tu cuota de '+q.toFixed(2)+'.':'Esta línea a tu precio queda fuera del filtro de respaldo.')+' Cuota orientativa desde '+p.floor.toFixed(2)+'.';
}
