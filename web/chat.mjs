import {parseMarket,queryReport,describe} from './query.mjs';
import {publishedRows} from './house.mjs';
import {matchMarkets} from './desk-analysis.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function respond(text,e,last){
 const t=norm(text),g=e.analysisSeries||[[],[]],brief=e.analysisBrief;
 if(e.sport==='tennis'&&/racha|forma|jugador|historial|ultim|favorit/.test(t)){
  return {html:(e.tennisHistory||[[],[]]).map((v,i)=>'<p>'+esc(e.teams[i].name)+' · '+(v.length?v.filter(x=>x.won).length+' victorias en '+v.length+' partidos; último rival registrado: '+esc(v[0].rival):'historial pendiente')+'.</p>').join('')};
 }
 const player=(e.analysisPlayers||[]).find(p=>norm(p.name).split(' ').filter(w=>w.length>3).some(w=>t.split(/[^a-z]+/).includes(w)));
 if(player&&/rebotes|asistencias|triples|puntos/.test(t)){
  const key=/rebotes/.test(t)?'reb':/asistencias/.test(t)?'ast':/triples/.test(t)?'three':'pts',unit={pts:'puntos',reb:'rebotes',ast:'asistencias',three:'triples'}[key];
  const games=player.logs.filter(x=>Number.isFinite(x[key])).slice(0,10);
  const lines=(e.props||[]).filter(o=>o.stat===key&&o.player.toLowerCase()===player.name.toLowerCase()&&Date.now()-Date.parse(o.quoteTime)<3600000&&(!e.selectedBook||e.selectedBook===o.book));
  return {html:'<p>'+esc(player.name)+' · '+(games.length?(games.reduce((s,g)=>s+g[key],0)/games.length).toFixed(1)+' '+unit+' por aparición en '+games.length+' planillas. Últimos registros: '+games.slice(0,5).map(g=>g[key]).join(', '):'Sin planillas disponibles')+'.</p>'+lines.slice(0,4).map(o=>'<p>'+esc(o.book)+' · '+o.line+' '+unit+'. Más a '+o.prices[0].toFixed(2)+' y menos a '+o.prices[1].toFixed(2)+'.</p>').join('')+(!lines.length?'<p>Falta una línea publicada para valorar ese mercado.</p>':'')};
 }
 const qmarket=()=>matchMarkets(e,g,e.analysisPlayers||[]);
 if(/mejor|recomendacion|alto valor|picks?|pronostico/.test(t)&&!/[0-9]|corner|goles|puntos|remates/.test(t)){
  const markets=qmarket(), rows=markets.filter(r=>r.eligible), first=markets[0];
  return {html:rows.length?rows.map(r=>'<h4>'+esc(r.label)+'</h4><p>'+esc(r.book)+' · '+r.price.toFixed(2)+'</p><p>'+esc(r.why)+'</p>').join(''):'<p>Por ahora ninguna de las líneas verificadas cumple el criterio de valor del partido. '+(first?esc(first.label)+' está en observación en '+esc(first.book)+' a cuota '+first.price.toFixed(2)+'. '+esc(first.why):'Falta una combinación de cuota publicada e historial comparable.')+'</p>'};
 }
 if(/arbitr|referi|juez/.test(t))return {html:'<p>'+esc(e.assignment?.ref||brief?.refs?.join(', ')||e.previewInfo?.ref||'La designación todavía no aparece en las fuentes de este partido.')+' '+esc(e.assignment?.source||brief?.refSource||'')+'</p>'};
 if(/lesion|bajas|alineaci|titular/.test(t))return {html:'<p>'+esc((brief?.injuries||[]).map(x=>x.name+' · '+x.status).join('. ')||'Sin parte de lesiones confirmado en esta ficha.')+'</p><p>'+esc((brief?.teams||[]).map(x=>x.starters?.length?x.name+' · '+x.starters.join(', '):'').filter(Boolean).join('. '))+'</p>'};
 if(/racha|forma|ultimos partidos/.test(t)&&!/[0-9]|corner|goles|puntos/.test(t))return {html:g.map((v,i)=>'<p><b>'+esc(e.teams[i].name)+'</b> · '+(v.length?v.slice(0,5).map(x=>esc(x.rival)+' '+x.a+'–'+x.b).join(' · '):'Historial pendiente')+'</p>').join('')};
 if(/cuotas|casas|lineas disponibles/.test(t)&&!/[0-9]/.test(t))return {html:'<p>'+ (publishedRows(e).filter(r=>!e.selectedBook||r.book===e.selectedBook).slice(0,10).map(r=>esc(r.label)+' · '+esc(r.book)+' '+r.price.toFixed(2)+(r.archive?' (archivo)':'')).join('<br>')||'Sin precios publicados.')+'</p>'};
 let q;
 if(last&&/^(y |entonces |por que|tiene valor|vale la pena)/.test(t)&&!/[0-9]|corner|puntos|goles|remates/.test(t))q=last;
 else {try{q=parseMarket(text,e)}catch(err){return {html:'<p>'+esc(err.message)+'</p><p>Puedes preguntar por el árbitro, las bajas, la forma reciente, las cuotas o la recomendación final del encuentro.</p>'}}}
 const refreshed=Date.now()-Date.parse(e.captureTime)<120000&&e.state==='pre'&&Date.parse(e.date)>Date.now();
 const specials=(e.specials||[]).filter(x=>x.key===q.key&&x.side===q.side&&x.line===q.line&&Date.now()-Date.parse(x.quoteTime)<3600000);
 const totals=q.side===-1&&q.key===(e.sport==='soccer'?'goals':'points')?(e.offers||[]).filter(x=>x.totalMarket?.line===q.line).map(x=>({...x,prices:x.totalMarket.prices})):[];
 const offer=(refreshed?[...specials,...totals]:[]).filter(o=>!o.archive&&!o.inPlay&&(!e.selectedBook||e.selectedBook===o.book)&&o.prices[+!q.over]>1).sort((a,b)=>b.prices[+!q.over]-a.prices[+!q.over])[0];
 const price=offer?.prices[+!q.over]||q.price;
 const data=describe(q,g);
 const bound=Math.min(...data.map(d=>(d.h+1)/(d.n+2)))-.05;
 const judgement=!price?'Valor pendiente: falta la cuota de esa selección exacta.':!refreshed?'Precio sin vigencia confirmada.':data.some(d=>d.n<8)?'Muestra insuficiente para afirmar valor.':price<1.4?'Cuota inferior a 1,40.':bound*price>1?'La estimación conservadora supera el punto de equilibrio.':'La cuota no compensa el riesgo bajo la estimación conservadora.';
 return {q,html:'<p><b>'+esc(judgement)+'</b> '+(offer?esc(offer.book)+' · '+price.toFixed(2):price?'Precio escrito en la pregunta.':'')+'</p>'+queryReport(e,{...q,price:null},g,brief)+(price?'<p>Cuota de equilibrio con el ajuste conservador: '+(bound>0?(1/bound).toFixed(2):'sin estimación')+'.</p>':'')};
}
export function attachChat(node,e){
 node.className='chat';node.innerHTML='<h3>Chat del partido</h3><p>'+e.teams.map(x=>esc(x.name)).join(' vs. ')+'</p><div class="chatlog" role="log" aria-live="polite"></div><form><input required maxlength="400" aria-label="Pregunta sobre el partido" placeholder="Pregunta por una línea, el árbitro o la recomendación final"><button>Preguntar</button></form>';
 let last=null;const log=node.querySelector('.chatlog'),input=node.querySelector('input');
 node.querySelector('form').onsubmit=ev=>{ev.preventDefault();const question=input.value.trim();if(!question)return;
 const result=respond(question,e,last);last=result.q||last;const item=document.createElement('article');item.innerHTML='<b>'+esc(question)+'</b>'+result.html;log.append(item);while(log.children.length>12)log.firstChild.remove();input.value='';log.scrollTop=log.scrollHeight};
}
