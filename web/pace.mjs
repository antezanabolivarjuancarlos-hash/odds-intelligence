import {playing} from './live.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const specs={
 soccer:[['Córners','wonCorners'],['Remates','totalShots'],['Remates a puerta','shotsOnTarget'],['Amarillas','yellowCards'],['Faltas','foulsCommitted'],['Fueras de juego','offsides'],['Goles','score']],
 basketball:[['Rebotes','totalRebounds'],['Asistencias','assists'],['Robos','steals'],['Bloqueos','blocks'],['Pérdidas','turnovers'],['Puntos','score']],
 football:[['Primeros downs','firstDowns'],['Jugadas ofensivas','totalOffensivePlays'],['Pérdidas','turnovers'],['Puntos','score']]
};
const memory=new Map();
function count(x){return /^\d+$/.test(String(x))?Number(x):null}
export function snapshot(e,d,now=Date.now()){
 const c=d?.header?.competitions?.find(x=>String(x.id)===String(e.id)),st=c?.status;
 if(!st||!specs[e.sport]||!playing({state:st.type?.state,detail:st.type?.name+' '+st.type?.detail}))return null;
 const period=Number(st.period),clock=String(st.displayClock||''),soccer=e.sport==='soccer',length=soccer?90:e.sport==='football'?60:e.slug==='wnba'?40:e.slug==='nba'?48:null;
 if(!length||!Number.isInteger(period)||period<1||period>(soccer?2:4))return null;
 let elapsed;
 if(soccer){const m=clock.match(/^(\d{1,2})(?::([0-5]\d))?['′]?$/);if(!m)return null;elapsed=Number(m[1])+Number(m[2]||0)/60;if((period===1&&elapsed>45)||(period===2&&elapsed<45))return null}
 else{const m=clock.match(/^(\d{1,2}):([0-5]\d)$/);if(!m)return null;const left=Number(m[1])+Number(m[2])/60;if(left>length/4)return null;elapsed=period*length/4-left}
 if(elapsed<length/6||elapsed>=length)return null;
 const sides=e.teams.map(t=>c.competitors?.find(x=>String(x.id??x.team?.id)===String(t.id)));
 if(sides.length!==2||!sides.every(Boolean))return null;
 const rows=[];
 for(const [label,key] of specs[e.sport]){
  const values=sides.map((t,i)=>{if(key==='score')return count(t.score?.displayValue??t.score);const team=d.boxscore?.teams?.find(v=>String(v.team?.id)===String(e.teams[i].id)),stat=team?.statistics?.find(v=>v.name===key);return count(stat?.value??stat?.displayValue)});
  if(values.every(Number.isFinite))rows.push({label,key,values,total:values[0]+values[1]});
 }
 if(!rows.length)return null;
 const id=e.sport+'|'+e.id,previous=memory.get(id)||[];
 const sample={elapsed,length,rows,now};
 const last=previous.at(-1);
 if(last&&last.elapsed>elapsed)return null;
 if(last?.elapsed===elapsed&&JSON.stringify(last.rows)===JSON.stringify(rows))sample.now=last.now;
 const tail=previous.filter(x=>elapsed-x.elapsed<=12&&x.elapsed<elapsed);
 const recent=tail.find(x=>elapsed-x.elapsed>=3);
 if(memory.size>=500&&!memory.has(id))memory.delete(memory.keys().next().value);
 memory.set(id,[...tail.slice(-100),sample]);
 return {...sample,recent};
}
export function paceRead(s,row,line,under=false){
 if(!s||!row||!(line>=row.total&&line%1===.5&&line<2000))return null;
 const remaining=s.length-s.elapsed,need=Math.floor(line)-row.total+1,rate=row.total/s.elapsed;
 const prior=s.recent?.rows.find(r=>r.key===row.key);
 const delta=prior?row.total-prior.total:null,window=prior?s.elapsed-s.recent.elapsed:null;
 const recent=delta!=null&&delta>=0&&window>0?delta/window:null;
 const blended=recent==null?rate:.65*rate+.35*recent;
 const expected=blended*remaining;
 const read={need,remaining,expected,projection:row.total+expected,delta:recent==null?null:delta,window,rate,required:need/remaining};
 if(row.key==='score'&&s.length!==90||row.total===0)return read;
 // Poisson count scenario with the remaining rate stressed against the selection.
 const lambda=expected*(under?1.25:.75);let term=Math.exp(-lambda),cdf=term;
 for(let i=1;i<need;i++){term*=lambda/i;cdf+=term}
 read.scenario=Math.min(1,Math.max(0,under?cdf:1-cdf));
 if(row.total>=3)read.p=read.scenario;
 return read;
}
const fmt=n=>n.toLocaleString('es-BO',{maximumFractionDigits:1});
export function paceArgument(e,s,row,read,under,price,history){
 const parts=[],label=row.label.toLowerCase(),names=e.teams.map(t=>t.name);
 if(row.values?.length===2)parts.push(names.map((n,i)=>n+(e.neutral?'':i===0?' (local)':' (visitante)')+' registra '+row.values[i]).join(' y ')+'. Total de '+label+' en juego: '+row.total+'.');
 if(history)for(const [i,games] of history.entries()){
  const counts=games.map(g=>g[row.key]).filter(Number.isFinite);
  if(counts.length)parts.push(names[i]+' promedió '+fmt(counts.reduce((a,b)=>a+b,0)/counts.length)+' de '+label+' en '+counts.length+' partidos previos con dato'+(e.neutral?'':i===0?' como local':' como visitante')+'.');
 }
 parts.push((under?'Para quedar por debajo caben hasta '+(read.need-1)+' más':'Para superar la línea hacen falta '+read.need+' más')+' en '+fmt(read.remaining)+' minutos reglamentarios. En el partido se registran '+fmt(read.rate*10)+' por cada diez minutos. Para superar la línea se necesitan '+fmt(read.required*10)+' por cada diez.');
 if(read.delta!=null)parts.push('El tramo más reciente aportó '+read.delta+' en '+fmt(read.window)+' minutos. Su ritmo está '+(read.delta/read.window>=read.required?'a la altura del':'por debajo del')+' necesario para superar la línea.');
 parts.push('Si continúa el ritmo ponderado, la proyección final es '+fmt(read.projection)+'.');
 if(Number.isFinite(read.scenario)){
  const pct=read.scenario*100,shown=pct<0.1?'menos de 0,1':pct>99.9?'más de 99,9':fmt(pct);
  parts.push('Escenario de '+(under?'menos':'más')+' con un ritmo restante '+(under?'25 % mayor':'25 % menor')+': '+shown+' % según el modelo de conteo.'+(row.total<3?' Lectura preliminar por el bajo conteo.':''));
 }else parts.push(row.key==='score'&&s.length!==90?'Las anotaciones pueden sumar varios puntos por jugada. Para este mercado se muestra la proyección de ritmo.':'Todavía faltan eventos para estimar una probabilidad por ritmo.');
 if(price>1&&Number.isFinite(price))parts.push('La cuota '+fmtPrice(price)+' exige '+fmt(100/price)+' % de acierto para cubrir su precio.'+(Number.isFinite(read.p)?(read.p*price>=1.05?' El escenario supera el margen de valor del 5 %.':' El escenario queda debajo del margen de valor del 5 %.'):' El valor sigue en observación.'));
 return parts;
}
const fmtPrice=n=>n.toLocaleString('es-BO',{minimumFractionDigits:2,maximumFractionDigits:3});
export function pacePanel(node,e,s,loadHistory){
 if(!s||Date.now()-s.now>=90000)return false;
 const eligible=[...s.rows.filter(r=>r.total>=3),...s.rows.filter(r=>r.total<3)];
 if(!eligible.length)return false;
 const now=Date.now();
 const offers=(e.offers||[]).filter(o=>o.inPlay&&o.totalMarket&&now-Date.parse(o.quoteTime)>=0&&now-Date.parse(o.quoteTime)<90000);
 const priced=new Map();
 for(const o of offers)for(const [idx,price] of o.totalMarket.prices.entries()){
  const line=o.totalMarket.line,key=line+'|'+idx;
  if(price>1&&(!priced.has(key)||price>priced.get(key).price))priced.set(key,{line,idx,price,book:o.book,time:o.quoteTime});
 }
 const score=s.rows.find(r=>r.key==='score');
 const report=document.createElement('section');
 const live=[...priced.values()].filter(x=>score&&x.line>score.total);
 report.innerHTML='<h4>Líneas de casas en vivo</h4>';
 if(live.length)for(const o of live){
  const read=paceRead(s,score,o.line,!!o.idx);if(!read)continue;
  const p=document.createElement('p'),unit=e.sport==='soccer'?'goles':'puntos';
  p.textContent=(o.idx?'Menos':'Más')+' de '+o.line+' '+unit+' · '+o.book+' '+fmtPrice(o.price)+' · '+new Date(o.time).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'})+' (Bolivia). '+paceArgument(e,s,score,read,!!o.idx,o.price).join(' ');
  report.append(p);
 }else report.insertAdjacentHTML('beforeend','<p>La fuente aún no publica una línea de totales vigente para este partido.</p>');
 node.append(report);
 const expires=Math.min(s.now+90000,...live.map(o=>Date.parse(o.time)+90000));
 if(live.length)setTimeout(()=>{report.textContent='Cuotas vencidas. Esperando la siguiente actualización.'},Math.max(0,expires-now));
 const form=document.createElement('form');form.className='reading';
 const changes=eligible.map(r=>{
  const prev=s.recent?.rows.find(x=>x.key===r.key);if(!prev||prev.total<=0)return null;
  const delta=r.total-prev.total,minutes=s.elapsed-s.recent.elapsed,ratio=(delta/minutes)/(prev.total/s.recent.elapsed);
  return delta>=2&&ratio>=1.25?{r,delta,minutes,ratio}:null;
 }).filter(Boolean).sort((a,b)=>b.ratio-a.ratio);
 const highlight=changes[0];if(highlight)eligible.unshift(...eligible.splice(eligible.indexOf(highlight.r),1));
 const row=eligible[0],suggest=r=>r.total+Math.max(.5,Math.floor(.65*r.total/s.elapsed*(s.length-s.elapsed))-.5);
 form.innerHTML='<h4>Mercados por ritmo de juego</h4>'+(highlight?'<p><b>Ritmo en aumento · '+esc(highlight.r.label)+'</b> · '+highlight.delta+' en los últimos '+highlight.minutes.toFixed(1)+' minutos observados. La frecuencia fue '+highlight.ratio.toFixed(1)+' veces la del tramo anterior.</p>':'')+'<p>'+esc(e.teams.map(t=>t.name).join(' / '))+' · '+s.elapsed.toFixed(0)+' de '+s.length+' minutos reglamentarios. Datos consultados a las '+esc(new Date(s.now).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'}))+'.</p><p>'+eligible.map(r=>esc(r.label)+' '+r.values.join('–')).join(' · ')+'</p><label>Mercado <select data-market>'+eligible.map((r,i)=>'<option value="'+i+'">'+esc(r.label)+'</option>').join('')+'</select></label> <label>Sentido <select data-side><option>Más de</option><option>Menos de</option></select></label> <label>Línea total (editable) <input data-line inputmode="decimal" value="'+suggest(row)+'"></label> <label>Cuota de tu casa <input data-price inputmode="decimal" placeholder="Ej. 1,85"></label><p data-out aria-live="polite"></p>';
 let history;
 const q=k=>form.querySelector('[data-'+k+']'),parse=k=>Number(q(k).value.trim().replace(',','.'));
 function draw(){const out=q('out');if(Date.now()-s.now>=90000){out.textContent='Lectura vencida. Actualiza el partido para revisar la cuota.';return}
  const r=eligible[Number(q('market').value)],under=!!q('side').selectedIndex,read=paceRead(s,r,parse('line'),under);
  if(!read){out.textContent='Usa una línea de medio punto todavía abierta para el total del partido.';return}
  out.replaceChildren(...paceArgument(e,s,r,read,under,parse('price'),history).map(text=>{const p=document.createElement('span');p.style.display='block';p.style.marginBlock='.55em';p.textContent=text;return p}));
 }
 form.onsubmit=ev=>ev.preventDefault();q('market').onchange=()=>{q('line').value=suggest(eligible[Number(q('market').value)]);q('price').value='';draw()};form.oninput=draw;const details=document.createElement('details');details.innerHTML='<summary>Explorar otras líneas por ritmo</summary>';if(loadHistory)details.addEventListener('toggle',async()=>{if(details.open&&!history){history=await loadHistory(e).catch(()=>[]);draw()}});
 details.append(form);node.append(details);draw();setTimeout(draw,Math.max(0,90000-(Date.now()-s.now)));return true;
}
