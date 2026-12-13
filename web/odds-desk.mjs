import {changes,priceHistory} from './quote-history.mjs';
import {publishedRows,bookKey} from './house.mjs';
import {escapeText as esc,cleanName} from './trend-data.mjs';
const stamp=time=>new Date(time).toLocaleString('es-BO',{timeZone:'America/La_Paz',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const pc=n=>(n*100).toFixed(1)+' %';
export function priceGroups(e,now=Date.now()){
 if(e.state!=='pre'||!(Date.parse(e.date)>now)||e.timePending)return [];
 const capture=Date.parse(e.captureTime),groups=new Map();
 for(const p of publishedRows(e,now)){
  if(e.selectedBook&&p.book!==e.selectedBook)continue;
  const captured=Date.parse(p.seenAt||e.captureTime);
  if(!p.archive&&(!(captured<=now&&now-captured<120000)||!(capture<=now&&now-capture<120000)))continue;
  const key=JSON.stringify(p.target)+'|'+p.archive;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({...p,time:Date.parse(p.quoteTime)||captured});
 }
 const out=[];
 for(const values of groups.values()){
  const sorted=values.sort((a,b)=>b.price-a.price);
  const best=sorted[0],rest=sorted.slice(1).filter(x=>bookKey(best.book)!==bookKey(x.book)&&now-x.time<600000&&Math.abs(x.time-best.time)<300000);
  let median,gap;
  if(!best.archive&&now-best.time<600000&&rest.length>=2){
   median=(rest[Math.floor((rest.length-1)/2)].price+rest[Math.floor(rest.length/2)].price)/2;
   gap=best.price/median-1;
  }
  out.push({...best,other:sorted.slice(1),count:rest.length,median,gap,alert:gap>=.05});
 }
 return out.sort((a,b)=>Number(a.archive)-Number(b.archive)||Number(b.alert)-Number(a.alert)||(b.gap||0)-(a.gap||0)||b.other.length-a.other.length);
}
export function rowForTarget(rows,target){
 const matches=rows?.filter(r=>r.key===target.key&&(target.player?cleanName(r.player?.name)===cleanName(target.player):
  target.side===-1?r.category==='Partido':!r.player&&r.category!=='Partido'&&r.side===target.side))||[];
 return matches.length===1||target.side===-1?matches[0]:undefined;
}
export const discrepancy=g=>g.alert?'Posible desajuste de +'+pc(g.gap)+' frente a la mediana de '+g.count+' casas ('+g.median.toFixed(2)+'). Confirma el precio y las reglas.':'';
export const labelPrice=g=>(g.archive?'Archivo · ':'')+g.label+' · '+g.book+' '+g.price.toFixed(2);
export const priceTime=g=>g.source+' · '+(g.archive?'archivo':g.quoteTime?'actualizada':'consultada')+' '+stamp(g.time)+' en Bolivia';
export function mountOdds(node,e,selector,refresh){
 if(e.state!=='pre'||e.timePending||!(Date.parse(e.date)>Date.now())){node.hidden=true;return}
 node.className='jc-lines';
 node.innerHTML='<div class="jc-linehead"><h3>Líneas y cuotas</h3><button type="button" data-refresh>Actualizar cuotas</button></div>'+selector+
  '<div class="jc-prices"></div><p role="status"></p>';
 const body=node.querySelector('.jc-prices'),status=node.querySelector('[role=status]');
 let list=[],fingerprint;
 function render(){
  const next=priceGroups(e),signature=JSON.stringify(next);
  if(signature===fingerprint)return;
  fingerprint=signature;
  list=next;
  const active=list.filter(g=>!g.archive),archive=list.filter(g=>g.archive);
  const books=new Set(active.flatMap(g=>[g,...g.other].map(o=>bookKey(o.book))));
  const visible=[],more=[];
  for(const [index,g] of list.entries()){
   const family=g.target.player||g.target.key;
   const already=visible.filter(x=>x.family===family).length;
   const line='<article'+(g.alert?' class="jc-gap"':'')+'><div><strong>'+esc(g.label)+'</strong><small>'+esc(g.book)+' · '+esc(priceTime(g))+'</small></div>'+
    '<div class="jc-num"><b>'+g.price.toFixed(2)+'</b><small>Exige '+pc(1/g.price)+'</small></div>'+
    (g.alert?'<p>'+esc(discrepancy(g))+'</p>':'')+
    (g.other.length?'<details><summary>Otras casas ('+g.other.length+')</summary>'+g.other.map(x=>'<small>'+esc(x.book)+' · '+x.price.toFixed(2)+' · '+esc(priceTime(x))+'</small>').join('')+'</details>':'')+
    (!g.archive&&Number.isInteger(2*g.target.line)?'<button type="button" data-line="'+index+'">Analizar en el chat</button>':'')+'</article>';
   const target=visible.length<3&&(!already||list.length<=3)&&(!active.length||!g.archive)?visible:more;
   target.push({family,line});
  }
  const summary=active.length?active.length+' selecciones · '+books.size+(books.size===1?' casa':' casas')+' · Se muestra el mejor precio de cada línea.':
    'Sin cuotas recientes para este partido.'+(archive.length?' El archivo sirve como referencia.':' Vuelve a consultar cerca del inicio.');
  const moves=changes(e);
  const history=active.length?'<details class="jc-ticker"><summary>Movimiento de cuotas'+(moves.items.length?' · '+moves.items.length+(moves.items.length===1?' cambio':' cambios'):'')+'</summary>'+priceHistory(e)+'</details>':'';
  body.innerHTML=history+'<p>'+summary+'</p>'+visible.map(x=>x.line).join('')+(more.length?'<details class="jc-more"><summary>Ver '+more.length+' selecciones más</summary>'+more.map(x=>x.line).join('')+'</details>':'')+
   (list.length?'<details><summary>Cómo se comparan los precios</summary><p>«Exige» es 1 dividido por la cuota, antes de comisiones o devoluciones. Se contrasta la misma selección y línea. Un aviso requiere un precio al menos 5 % por encima de la mediana de otras dos casas o más, con horas próximas. La consulta puede diferir de la actualización de la casa. Un desajuste puede deberse a un cambio de precio o de reglas.</p></details>':'');
  if(Number.isFinite(Date.parse(e.captureTime))&&Date.now()-Date.parse(e.captureTime)>=120000)status.textContent='La consulta venció. Actualiza las cuotas para comprobarlas.';
 }
 render();
 node.onclick=ev=>{
  const b=ev.target.closest('button');
  if(!b)return;
  if(b.hasAttribute('data-refresh')){b.disabled=true;refresh();return}
  const g=list[Number(b.dataset.line)];
  if(!g)return;
  const current=priceGroups(e).find(x=>x.book===g.book&&x.price===g.price&&x.label===g.label&&!x.archive);
  if(!current){render();status.textContent='Actualiza las cuotas antes de seguir.';return}
  const row=rowForTarget(e.trendRows,g.target);
  if(!row){status.textContent=e.trendRows?'Faltan antecedentes medidos para esta línea.':'Cargando estadísticas. Vuelve a pulsar en unos segundos.';return}
  status.textContent='';
  e.askTrend({id:row.id,over:g.target.over,line:g.target.line,size:10,venue:'all'},'Analiza '+g.label+' en '+g.book);
 };
 const update=()=>{
  if(!node.isConnected)return;
  render();
  if(Date.now()-Date.parse(e.captureTime)<120000)setTimeout(update,Math.max(1000,Math.min(15000,Date.parse(e.captureTime)+120000-Date.now())));
 };
 setTimeout(update,15000);
}
