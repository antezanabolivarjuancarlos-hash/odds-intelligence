import {escapeText as esc,dateOf,decimal} from './trend-data.mjs';
import {sports,formatPrice as price,percent,signed,labels} from './vip-engine.mjs';
import {discrepancy,priceTime} from './odds-desk.mjs';
export const localTime=d=>new Date(d).toLocaleTimeString('es-BO',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/La_Paz'});
const number=x=>decimal(Number(x.toFixed(1)));
const record=s=>s.hits+'/'+s.n;
const text=t=>'<p>'+esc(t)+'</p>';
const metric=(label,value)=>'<div><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';
const recentText=(data,r)=>!data?.n?'sin datos':record(data)+(r.binary?'':', media '+number(data.mean));
function summary(x){
 const {v,ev,row,tier,minimum}=x;
 const good=v.eligible&&tier==='value';
 if(row.player&&!row.player.vipAvailable)return 'Revisa la disponibilidad de '+row.player.name+' y su rol antes de interpretar el historial.';
 if(!v.p)return ev.ready?'Falta confirmar cómo se liquida el empate. Solo se muestra el historial.':'La muestra aún es corta. Hay frecuencias observadas, sin una probabilidad estimada fiable.';
 if(tier==='watch')return 'Esta línea es una referencia estadística. Con la estimación actual, buscaría una cuota desde '+price(minimum)+'.';
 if(v.gap)return 'La estimación se aleja al menos 25 puntos de lo que exige la cuota. Comprueba el mercado y sus reglas.';
 if(tier==='review')return 'La cuota disponible no cubre el riesgo estimado. El umbral de interés es '+price(minimum)+'.';
 const diff=number(100*(v.p-1/v.price));
 return 'La cuota exige '+percent(1/v.price)+'. La estimación la supera por '+diff+' puntos porcentuales.'+
  (good?' Mantiene margen en el escenario prudente.':!ev.good?' La muestra es reducida.':v.stress*v.price<=1?' Con el cálculo prudente se pierde el margen.':' Conviene confirmar la cuota antes del inicio.');
}
function narrative(x){
 const {e,row,ev,v,book,archive}=x;
 const {own,rival,direct}=ev.stats;
 const a=e.teams[row.side]?.name,b=e.teams[1-row.side]?.name;
 const reference=row.category==='Partido'?'En los partidos de '+a:row.player?.name||a;
 const compare=row.category==='Partido'?'En los partidos de '+b:row.key==='win'?'Derrotas de '+b:
  row.key==='unbeaten'?'Partidos sin victoria de '+b:['conceded','clean','setsLost','gamesLost'].includes(row.key)?'Producción de '+b:'Lo que permitió '+b;
 const last=ev.recents[0],against=ev.recents[1];
 let out=text(reference+' · '+recentText(own,row)+'. En los últimos cinco, '+recentText(last,row)+'.'+
  (own.missing?' Se excluyeron '+own.missing+' registros sin dato.':''));
 if(rival.n){
  out+=text(compare+' · '+recentText(rival,row)+'. En los últimos cinco, '+recentText(against,row)+'.');
  const diff=Math.abs(own.hits/own.n-rival.hits/rival.n);
  if(diff>.2)out+=text('Las dos muestras se separan por '+number(100*diff)+' puntos. El rival puede cambiar la lectura de la tendencia.');
 }
 if(last.n&&own.n>last.n&&last.hits/last.n<own.hits/own.n)out+=text('La frecuencia de acierto bajó en la ventana más reciente. Esta señal debilita el argumento a favor.');
 const miss=own.known.find(x=>x.result==='miss');
 if(miss)out+=text('Último fallo · '+dateOf(miss)+' ante '+(miss.rival||'rival sin identificar')+(row.binary?'':', con '+number(miss.value))+'.');
 if(direct)out+=text('Último cruce de la muestra · '+dateOf(direct)+'. '+(row.binary?direct.result==='hit'?'Se cumplió.':'No se cumplió.':'Registro de '+number(direct.value)+'.'));
 if(row.player){
  const minutes=own.known.filter(m=>Number.isFinite(m.min));
  if(minutes.length)out+=text('Promedió '+number(minutes.reduce((n,g)=>n+g.min,0)/minutes.length)+' minutos en '+minutes.length+' apariciones con datos.');
  out+=text('Solo cuentan apariciones registradas. Un cambio de minutos o de función puede alterar el resultado.');
 }
 if(v.p){
  out+=text('Cuota justa estimada de '+price(1/v.p)+'. Al usar la serie ajustada más débil y restar cinco puntos porcentuales, la estimación baja a '+percent(v.stress)+'.'+(v.price?' El valor esperado en ese escenario es '+signed(v.stress*v.price-1)+'.':''));
 }
 if(book?.alert)out+=text(discrepancy(book));
 if(archive)out+=text('Archivo de Football-Data · '+archive.book+' '+price(archive.price)+' del '+new Date(archive.time).toLocaleDateString('es-BO',{timeZone:'America/La_Paz'})+'. Falta una cuota reciente para estimar el valor.');
 const sources=new Set(ev.sides.flatMap(s=>s.known.map(g=>g.statsSource||g.source||e.source||'ESPN')));
 out+='<small>Historial · '+esc([...sources].join(' · '))+'</small>';
 return out;
}
function ticks(own,r){
 const values=own.rows.slice().reverse();
 return '<div class="vp-series"><div><b>'+esc(r.category==='Partido'?'Partidos de '+r.subject:r.player?.name||r.subject)+'</b><span>'+record(own)+' aciertos</span></div>'+
 '<div class="vp-strip" aria-label="Historial desde el más antiguo al más reciente">'+values.map(g=>{
  const title=(g.rival||'Rival')+' · '+dateOf(g)+' · '+({hit:'Cumplió',miss:'Falló',missing:'Sin dato',push:'Igualó'}[g.result]);
  return '<span class="vp-'+g.result+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+(g.result==='missing'?'–':r.binary?g.result==='hit'?'✓':'×':number(g.value))+'</span>';
 }).join('')+'</div></div>';
}
export function cardText(x){
 const {e,tier,choice,v,ev,row,book,minimum}=x;
 const badge=tier==='watch'?'En seguimiento':labels[tier];
 const top=book?'<strong>'+price(book.price)+'</strong><small>'+esc(book.book)+'</small>':
  '<strong>'+(minimum?price(minimum):'—')+'</strong><small>'+(minimum?'Cuota objetivo':'Sin cuota')+'</small>';
 const league=/^(?:all|nba|nfl)$/i.test(e.league)?'':/^(?:atp|wta)$/i.test(e.league)?e.league.toUpperCase():e.league;
 const comp=[sports[e.sport],league,localTime(e.date)+' BOT'].filter(Boolean).join(' · ');
 const estimations=metric('Estimación',v.p?percent(v.p):'—')+metric('Cuota justa',v.p?price(1/v.p):'—')+
  metric(book?'Valor esperado':'Últimos 5',book?v.expected!=null?signed(v.expected):'—':record(ev.last));
 return '<div class="vp-kicker"><span>'+esc(comp)+'</span><b>'+badge+'</b></div>'+
  '<h3>'+esc(e.teams.map(t=>t.name).join(' vs. '))+'</h3>'+
  '<div class="vp-choice"><b>'+esc(choice)+'</b><div>'+top+'</div></div>'+
  (book?'<small class="vp-stamp">'+esc(priceTime(book))+'</small>':'<small class="vp-stamp">Sin precio reciente para esta selección</small>')+
  '<div class="vp-metrics">'+estimations+'</div>'+
  ticks(ev.stats.own,row)+text(summary(x))+
  '<details class="vp-argument"><summary>Ver argumento y riesgos</summary>'+narrative(x)+'</details>'+
  (!e.external&&e.sport!=='tennis'?'<details class="vp-context"><summary>Contexto del partido</summary><div></div></details>':'')+
  '<div class="vp-actions"><button type="button" data-ask>Gráfica y chat</button>'+
  (tier==='value'&&x.index!=null?'<button type="button" data-save>Guardar VIP</button>':'')+
  (tier==='value'?'<button type="button" data-slip>Mi boleto</button>':'')+'</div><small data-note role="status"></small>';
}
