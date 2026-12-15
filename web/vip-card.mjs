import {escapeText as esc,dateOf,decimal} from './trend-data.mjs';
import {caution} from './line-evidence.mjs';
import {sports,formatPrice as price,percent,signed,labels} from './vip-engine.mjs';
import {discrepancy,priceTime} from './odds-desk.mjs';
export const localTime=d=>new Date(d).toLocaleTimeString('es-BO',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/La_Paz'});
const number=x=>decimal(Number(x.toFixed(1)));
const record=s=>s.hits+'/'+s.n;
const text=t=>'<p>'+esc(t)+'</p>';
const metric=(label,value)=>'<div><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';
const recentText=(data,r)=>!data?.n?'sin datos':record(data)+(r.binary?'':', media '+number(data.mean));
function summary(x){
 const {v,tier,minimum}=x;
 const target=minimum&&minimum<=3?' Se necesitaría una cuota de al menos '+price(minimum)+' para el margen prudente.':'';
 if(tier==='watch')return 'Solo historial. Falta una cuota vigente para la línea exacta.'+(v.reason==='missing'?target:' '+caution(v));
 if(tier==='review')return caution(v)+(['fragile','negative','projection'].includes(v.reason)?target:'');
 return 'La cuota exige '+percent(1/v.price)+'. La estimación supera ese umbral por '+number(100*(v.p-1/v.price))+' puntos. Si la cuota baja de '+price(minimum)+', deja de cumplir el filtro.';
}
function audit(x){
 const {v,book,ev}=x;
 if(!book||!v.p)return '';
 const legs=ev.recents.map((s,i)=>'<b>'+esc((ev.recents.length>1?(x.e.teams[i?1-x.row.side:x.row.side]?.short||x.e.teams[i?1-x.row.side:x.row.side]?.name)+' · ':'')+record(s))+'</b>').join('');
 const margin=v.downside;
 return '<div class="vp-check"><div><span>Últimos 5</span>'+legs+'</div>'+
 '<div><span>Retorno prudente</span><b class="'+(margin>=.03?'vp-pass':'vp-warn')+'">'+signed(margin)+'</b></div></div>';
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
  for(const vloc of v.venues)out+=text(e.teams[vloc.side].name+(vloc.side?' como visitante':' como local')+' · '+record(vloc)+' para la misma condición.'+(vloc.conflict?' El cambio de sede pesa en contra.':''));
  if(Number.isFinite(book?.fairShare))out+=text('En '+book.book+', al quitar el margen proporcional de todas las opciones de esta línea, la referencia de mercado es '+percent(book.fairShare)+'.');
  if(v.projection!=null)out+=text('Contraste por marcadores · '+percent(v.projection)+' para este mismo lado. Se usan los mismos antecedentes con otro cálculo.');
  out+=text('Con un acierto menos en la serie más sensible, la estimación sería '+percent(v.less)+'. La serie más débil con el ajuste de cinco puntos da '+percent(ev.stress)+'.');
  out+=text('Cuota justa estimada de '+price(1/v.p)+'. El escenario prudente usa la menor de las estimaciones de contraste, '+percent(v.stress)+'.'+(v.price?' Su retorno esperado es '+signed(v.downside)+'.':''));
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
 const badge=labels[tier];
 const top=book?'<strong>'+price(book.price)+'</strong><small>'+esc(book.book)+'</small>':
  '<small>Solo historial</small>';
 const league=/^(?:all|nba|nfl)$/i.test(e.league)?'':/^(?:atp|wta)$/i.test(e.league)?e.league.toUpperCase():e.league;
 const comp=[sports[e.sport],league,localTime(e.date)+' BOT'].filter(Boolean).join(' · ');
 const estimations=metric('Prob. estimada',v.p?percent(v.p):'—')+metric(tier==='value'?'Mínimo VIP':'Cuota justa',tier==='value'?price(minimum):v.p?price(1/v.p):'—')+
  metric(book?'Valor esperado':'Últimos 5',book?v.expected!=null?signed(v.expected):'—':record(ev.last));
 return '<div class="vp-kicker"><span>'+esc(comp)+'</span><b>'+badge+'</b></div>'+
  '<h3>'+esc(e.teams.map(t=>t.name).join(' vs. '))+'</h3>'+
  '<div class="vp-choice"><b>'+esc(choice)+'</b><div>'+top+'</div></div>'+
  (book?'<small class="vp-stamp">'+esc(priceTime(book))+'</small>':'<small class="vp-stamp">Sin precio reciente para esta selección</small>')+
  (tier==='value'?'':text(summary(x)))+
  '<div class="vp-metrics">'+estimations+'</div>'+
  audit(x)+ticks(ev.stats.own,row)+(tier==='value'?text(summary(x)):'')+
  '<details class="vp-argument"><summary>Ver argumento y riesgos</summary>'+narrative(x)+'</details>'+
  (!e.external&&e.sport!=='tennis'?'<details class="vp-context"><summary>Contexto del partido</summary><div></div></details>':'')+
  '<div class="vp-actions"><button type="button" data-ask>Gráfica y chat</button>'+
  (tier==='value'&&x.index!=null?'<button type="button" data-save>Guardar VIP</button>':'')+
  (tier==='value'?'<button type="button" data-slip>Mi boleto</button>':'')+'</div><small data-note role="status"></small>';
}
