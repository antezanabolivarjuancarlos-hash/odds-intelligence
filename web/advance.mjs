import {validateLeague,validationView} from './validation.mjs';
import {board,priceReport} from './booklines.mjs';
import {model,nflProjection} from './model.mjs';
import {totalProbability} from './markets.mjs';
import {codes,csvRows,matchRow,quotes,consensus,historical,feedName} from './pricefiles.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=d=>d?new Date(d).toLocaleString('es-BO',{timeZone:'America/La_Paz'}):'fecha sin publicar';
const pct=v=>(100*v).toFixed(1)+' %';
const memory=new Map();
export async function file(k){
 const old=memory.get(k);if(old&&Date.now()-old.time<300000)return old.promise;
 const promise=fetch('/api/source/prices/'+k,{signal:AbortSignal.timeout(19000)}).then(async r=>{if(!r.ok)throw Error();const d=await r.json();return {...d,rows:csvRows(d.csv)}}).catch(err=>{memory.delete(k);throw err});
 memory.set(k,{time:Date.now(),promise});return promise;
}
export function earlyLines(e,groups,n){
 const long=groups.map(g=>g.slice(0,n)),short=groups.map(g=>g.slice(0,5));
 const a=model(e.sport,...long),b=model(e.sport,...short);
 if(!a||!b)return [];
 const soccer=e.sport==='soccer',names=e.teams.map(t=>t.name);
 const options=[];
 function add(label,p,s,won,i,tie=0){
  const stress=Math.min(p,s)-.03;if(stress<=0)return;
  const floor=Math.ceil(100*Math.max(1.45,(1+.05/(1-tie))/p,1/stress+.00001))/100;
  options.push({label,p,s,stress,floor,i,hits:long.map((g,side)=>g.filter(x=>won(side,x)).length),counts:long.map(g=>g.length),enough:long.every(g=>g.length>=8)&&p>=.6&&floor<=2.4});
 }
 const tie=e.sport==='football'?nflProjection(...long)?.tie||0:0;
 add(names[0]+' gana',a[0],b[0],(s,g)=>s===0?g.a>g.b:g.a<g.b,0,tie);
 add(names[1]+' gana',a.at(-1),b.at(-1),(s,g)=>s===1?g.a>g.b:g.a<g.b,soccer?2:1,tie);
 if(soccer){
  add('Empate',a[1],b[1],(_,g)=>g.a===g.b,1);
  for(const side of [0,1])add(names[side]+' o empate',a[side*2]+a[1],b[side*2]+b[1],(s,g)=>s===side?g.a>=g.b:g.a<=g.b,side===0?'1X':'X2');
  const probs=totalProbability('soccer',long,2.5),small=totalProbability('soccer',short,2.5);
  for(const i of [0,1])add((i?'Menos':'Más')+' de 2,5 goles',probs[i],small[i],(_,g)=>i?g.a+g.b<2.5:g.a+g.b>2.5,i?'under':'over');
 }
 return options.sort((a,b)=>Number(b.enough)-Number(a.enough)||b.stress-a.stress);
}
function evidence(e,p){
 return e.teams.map((t,i)=>{
  let meaning;
  if(p.i==='1X'||p.i==='X2'){const chosen=p.i==='1X'?0:1;meaning=i===chosen?'sin perder':'sin ganar'}
  else if(p.i==='over'||p.i==='under')meaning='con ese total';
  else if(e.sport==='soccer'&&p.i===1)meaning='empatados';
  else meaning=i===(p.i===0?0:1)?'ganados':'perdidos';
  return esc(t.name)+': '+p.hits[i]+' de '+p.counts[i]+' partidos '+meaning;
 }).join('. ');
}
function intro(e,p){
 return '<article class="offercard main"><small>Recomendación anticipada · condicionada al precio</small><h4>'+esc(p.label)+'</h4><b>Considerar desde '+p.floor.toFixed(2)+'</b><p>'+evidence(e,p)+'.</p><p>Modelo '+pct(p.p)+' en la muestra elegida y '+pct(p.s)+' en cinco partidos. El umbral exige al menos 5 % de EV y margen positivo al descontar tres puntos de la estimación más baja. Revisa bajas y titularidades cuando se publiquen.</p><p data-conflict></p></article>';
}
export function impliedMarket(offers,index){
 if(!offers.length||index==='over'||index==='under')return null;
 const values=offers.map(o=>{const inv=o.prices.map(q=>1/q),sum=inv.reduce((a,b)=>a+b);return (index==='1X'?inv[0]+inv[1]:index==='X2'?inv[1]+inv[2]:inv[index])/sum}).filter(Number.isFinite).sort((a,b)=>a-b);
 const m=values.length>>1;return values.length%2?values[m]:(values[m-1]+values[m])/2;
}
function matrix(o,e){
 if(!o.length)return '';
 const alerts=[];
 for(const [i,label] of [e.teams[0].name,'Empate',e.teams[1].name].entries()){
  const top=[...o].sort((a,b)=>b.prices[i]-a.prices[i])[0],ref=consensus(o,i,top.book);
  if(ref&&top.prices[i]/ref>=1.05)alerts.push(esc(label)+' · '+esc(top.book)+' '+top.prices[i].toFixed(2)+' frente a mediana '+ref.toFixed(2)+' ('+pct(top.prices[i]/ref-1)+' por encima)');
 }
 return '<p>'+(alerts.length?'Posible desajuste en el archivo: '+alerts.join(' / '):'Sin diferencia de al menos 5 % sobre la mediana de otras dos casas en este archivo.')+'</p><details><summary>Comparar '+o.length+' casas · resultado a 90 minutos</summary><table><tr><th>Casa</th><th>Local</th><th>Empate</th><th>Visita</th></tr>'+o.map(x=>'<tr><td>'+esc(x.book)+'</td>'+x.prices.map(p=>'<td>'+p.toFixed(2)+'</td>').join('')+'</tr>').join('')+'</table></details>';
}
export function showAdvance(e,groups,n,el,active){
 if(e.state!=='pre'||Date.parse(e.date)<=Date.now()){el.replaceChildren();return}
 const lines=earlyLines(e,groups,n),best=lines.find(l=>l.enough),f=feedName(e);
 el.innerHTML=(best?intro(e,best):'<p>Sin una selección anticipada que reúna muestra, probabilidad y precio razonable.</p>')+'<div data-local></div><div data-archive></div><div data-history></div>';
 let offers=[],snapshotTime;const panel=el.querySelector('[data-local]');
 if(lines.length){
 panel.innerHTML='<h4>Contrastar la cuota que ves en Bolivia</h4><label>Casa <input data-house list="oi-books" placeholder="Nombre de la casa"><datalist id="oi-books"><option>bet365</option><option>1xBet</option></datalist></label> <label>Selección <select data-selection>'+lines.map((l,i)=>'<option value="'+i+'">'+esc(l.label)+'</option>').join('')+'</select></label> <label>Cuota decimal <input data-price type="number" min="1.01" step=".01" placeholder="Ej. 1,85"></label><p data-result></p>';
 function calc(){let l=lines[Number(panel.querySelector('select').value)],price=panel.querySelector('[data-price]').valueAsNumber,book=panel.querySelector('[data-house]').value.trim();
 const ref=Number.isInteger(l.i)?consensus(offers,l.i,book):null;
 const val=price>1?(l.enough&&price>=l.floor&&price<=2.4?'Cumple el filtro de valor a la cuota introducida.':'La cuota o la muestra queda fuera del filtro de respaldo.'):'Introduce el precio de tu casa para contrastarlo.';
 panel.querySelector('[data-result]').textContent=val+' Umbral del modelo: '+l.floor.toFixed(2)+'.'+(ref&&price>1?' Diferencia respecto a la mediana archivada ('+ref.toFixed(2)+', archivo '+clock(snapshotTime)+'): '+pct(price/ref-1)+'. Confirma la vigencia de ambos precios.':'');}
 panel.oninput=calc;calc();panel.recheck=calc;
 }
 if(!f){el.querySelector('[data-archive]').textContent='Sin archivo multicasa para esta competición.';return}
 const section=el.querySelector('[data-archive]');section.textContent='Consultando designación y precios anticipados…';
 file(f).then(d=>{if(!active())return;const row=matchRow(d.rows,e);if(!row){section.textContent='Football-Data aún no incluye este cruce en su archivo de próximas jornadas.';return}
 offers=quotes(row);snapshotTime=d.modified;
 const bookPanel=el.parentElement.querySelector('[data-booklines]');if(bookPanel)bookPanel.innerHTML=priceReport(e,groups,n,board(row),clock(d.modified));
 const benchmark=best?impliedMarket(offers,best.i):null;
 if(best&&benchmark!=null){const mark=el.querySelector('[data-conflict]');if(mark){
  mark.textContent='Mercado sin margen en el archivo: '+pct(benchmark)+'. '+(Math.abs(best.p-benchmark)>=.15?'Discrepancia amplia entre modelo y casas. Revisa bajas, localía y precio vigente antes de considerar la selección.':'Reconfirma que la cuota de hoy alcance el umbral.');
  if(best.p-benchmark>=.15)el.querySelector('article small').textContent='Selección en revisión · el mercado discrepa';
 }}
 section.innerHTML='<h4>Precios de apertura y previa · Football-Data</h4><p>Archivo actualizado '+esc(clock(d.modified))+' (Bolivia). Son referencias anteriores al partido; confirma el precio actual.</p>'+(row.Referee?'<p><b>Designación publicada: '+esc(row.Referee)+'</b></p>':'')+matrix(offers,e)+'<p><a href="'+esc(d.url)+'" target="_blank" rel="noopener">Archivo de origen</a></p>';panel.recheck?.();
 }).catch(()=>{if(active())section.textContent='El archivo de cuotas anticipadas no respondió.'});
 if(!codes[e.slug])return;
 const date=new Date(e.date),year=date.getUTCFullYear()-(date.getUTCMonth()<6?1:0),season=String(year).slice(-2)+String(year+1).slice(-2);
 file('season/'+season+'/'+codes[e.slug]).then(d=>{if(!active())return;
 const validation=validationView(validateLeague(d.rows,codes[e.slug],e.date.slice(0,10),n),n);
 const g=historical(d.rows,e);if(!g.some(a=>a.length)){el.querySelector('[data-history]').innerHTML=validation;return}
 el.querySelector('[data-history]').innerHTML=validation+'<h4>Contraste estadístico · Football-Data</h4>'+g.map((arr,i)=>{const values=[['shots','remates'],['corners','córners'],['xg','xG a favor'],['against','xG en contra']].flatMap(([key,label])=>{const vs=arr.map(r=>r[key]).filter(Number.isFinite);return vs.length?[label+' '+(vs.reduce((a,b)=>a+b)/vs.length).toFixed(2)+' (n='+vs.length+')']:[]});return '<p>'+esc(e.teams[i].name)+' · '+(values.join(' · ')||'Sin registros comparables.')+'</p>'}).join('');
 }).catch(()=>{if(active())el.querySelector('[data-history]').textContent='Historial secundario sin respuesta.'});
}

export async function boardReferences(events,onReady){
 const wanted=[...new Set(events.filter(e=>e.sport==='soccer'&&e.state==='pre').map(feedName).filter(Boolean))];
 const files=wanted.map(async kind=>{
  try{const d=await file(kind);
   for(const e of events.filter(e=>e.state==='pre'&&feedName(e)===kind)){
    const row=matchRow(d.rows,e);if(row)e.previewInfo={ref:e.previewInfo?.ref||row.Referee||'',books:quotes(row).length};
   }
   onReady();
  }catch{}
 });
 const official=async()=>{if(!events.some(e=>e.sport==='soccer'&&e.state==='pre'))return;
  try{
   const res=await fetch('/api/source/appointments',{signal:AbortSignal.timeout(12000)});if(!res.ok)return;const d=await res.json();
   const key=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
   for(const e of events.filter(e=>e.sport==='soccer'&&e.state==='pre')){
    const m=d.rows.filter(r=>key(r.home)===key(e.teams[0].name)&&key(r.away)===key(e.teams[1].name)&&Math.abs(Date.parse(r.date)-Date.parse(e.date))<=3*3600000);
    if(m.length===1)e.previewInfo={...e.previewInfo,ref:m[0].ref};
   }
   onReady();
  }catch{}
 };
 await Promise.all([...files,official()]);
}
