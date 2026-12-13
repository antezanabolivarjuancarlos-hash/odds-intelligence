import {selectionText,initialSelection,quotesFor,decimal} from './trend-data.mjs';

const subject=r=>r.category==='Partido'?'Partido':r.player?.name||r.subject;
export const topic=(row,q)=>subject(row)+' · '+selectionText(row,q);
export const promptMarkup=
 '<div class="jc-focus" hidden><span></span><button type="button" data-reset>Nuevo tema</button></div>'+
 '<details class="jc-askmenu"><summary>Elegir un mercado</summary>'+
 '<div><label>Partido, equipo o jugador<select data-person></select></label><label>Estadística<select data-stat></select></label>'+
 '<button type="button" data-ask>Analizar</button></div><small data-hint></small></details>';

export function marketPicker(node,e,ask){
 const menu=node.querySelector('.jc-askmenu'),people=menu.querySelector('[data-person]'),markets=menu.querySelector('[data-stat]');
 const hint=menu.querySelector('[data-hint]'),button=menu.querySelector('[data-ask]');
 let groups=new Map(),rows=[],choice=null;
 const pick=()=>{
  const row=rows.find(r=>r.id===markets.value);
  button.disabled=!row;
  if(!row){
   hint.textContent=e.trendRows?'Esta ficha todavía no tiene series individuales. Puedes preguntar por el partido.':'Buscando antecedentes del partido…';
   return;
  }
  choice=e.trendSelection?.id===row.id?{...e.trendSelection}:initialSelection(e,row);
  delete choice.price;
  const p=quotesFor(e,row).find(o=>!o.archive&&o.line===choice.line&&o.over===choice.over);
  hint.textContent=selectionText(row,choice)+' · '+(p?p.book+' '+decimal(p.price.toFixed(2)):'Referencia estadística sin precio reciente');
 };
 const fill=()=>{
  rows=groups.get(people.value)||[];
  const current=markets.value;
  markets.replaceChildren(...rows.map(r=>new Option(r.label,r.id)));
  if(rows.some(r=>r.id===current))markets.value=current;
  else if(rows.some(r=>r.id===e.trendSelection?.id))markets.value=e.trendSelection.id;
  pick();
 };
 people.onchange=fill;markets.onchange=pick;
 menu.ontoggle=()=>{if(menu.open)pick()};
 button.onclick=()=>{
  const row=rows.find(r=>r.id===markets.value);
  if(!row||!choice)return;
  menu.open=false;
  ask(topic(row,choice),choice);
 };
 return ()=>{
  const current=people.value;
  groups=new Map();
  for(const r of e.trendRows||[]){
   const label=r.category==='Partido'?'Partido completo':r.subject;
   if(!groups.has(label))groups.set(label,[]);
   const list=groups.get(label);
   if(!list.some(x=>x.key===r.key))list.push(r);
  }
  people.replaceChildren(...[...groups.keys()].map(s=>new Option(s,s)));
  if(groups.has(current))people.value=current;
  else if(groups.has('Partido completo'))people.value='Partido completo';
  people.disabled=markets.disabled=!groups.size;
  fill();
 };
}

export async function copyAnalysis(item,names,notice){
 const tmp=item.cloneNode(true);
 for(const b of tmp.querySelectorAll('button,textarea,details:not([open])'))b.remove();
 for(const tag of tmp.querySelectorAll('small,section,p,b,h4,div,summary,span'))tag.append(' \n');
 const content='Analista J.C. · '+names.join(' vs ')+'\n'+tmp.textContent.replace(/[ \t]*\n[\s\n]*/g,'\n').trim()+'\nEstimación histórica sujeta a incertidumbre.';
 try{
  await navigator.clipboard.writeText(content);
  notice.textContent='Análisis copiado.';
 }catch{
  let field=item.querySelector('textarea');
  if(!field){
   field=document.createElement('textarea');field.rows=4;field.readOnly=true;
   field.setAttribute('aria-label','Texto para copiar');item.append(field);
  }
  field.value=content;field.focus();field.select();
  notice.textContent='El texto está seleccionado para copiarlo.';
 }
}
