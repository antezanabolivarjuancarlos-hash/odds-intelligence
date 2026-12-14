// The public preview is self-contained. It does not start trials or load account data.
const examples=[
 ['Córners del equipo',5,[6,4,8,5,7,3,6,8,4,7],'El equipo llegó a cinco córners en {n} de diez partidos. Revisa quién era el rival antes de comparar.'],
 ['Rebotes del jugador',8,[10,9,6,8,7,12,9,5,7,11],'El jugador sumó ocho rebotes o más en {n} encuentros. Los minutos en cancha ayudan a explicar la diferencia.'],
 ['Aces por partido',6,[7,6,8,10,5,6,8,4,9,6],'El tenista logró seis aces o más en {n} partidos. La superficie y el número de sets pueden cambiar el resultado.'],
 ['Pases completos',20,[18,23,16,24,22,17,19,21,25,16],'El pasador completó al menos veinte pases en {n} partidos. Conviene comparar también sus intentos.']
];
const $=id=>document.getElementById(id);
const sample=document.querySelector('.sample');
if(sample){
 const tabs=sample.querySelectorAll('[data-example]');
 function draw(i){
  const [name,limit,values,reading]=examples[i];
  const hits=values.filter(x=>x>=limit).length,maximum=Math.max(...values)*1.28;
  tabs.forEach((tab,j)=>tab.setAttribute('aria-pressed',String(j===i)));
  $('metric').textContent=name+' ≥ '+limit;
  $('hits').textContent=hits+'/10';
  const plot=sample.querySelector('.plot');
  plot.setAttribute('aria-label',name+' de más antiguo a más reciente, '+values.join(', '));
  plot.style.setProperty('--line',100*limit/maximum+'%');
  plot.replaceChildren(...values.map(value=>{
   const bar=document.createElement('span');
   const label=document.createElement('b');
   bar.style.height=(100*value/maximum)+'%';
   if(value<limit)bar.classList.add('low');
   label.textContent=value;
   bar.append(label);
   return bar;
  }));
  $('reading').textContent=reading.replace('{n}',hits);
 }
 tabs.forEach((tab,i)=>tab.addEventListener('click',()=>draw(i)));
 draw(0);
 sample.hidden=false;
}
const share=document.querySelector('[data-share]');
if(share){
 const output=$('share-status');
 share.addEventListener('click',async()=>{
  const url=new URL('/',location.origin).href;
  output.replaceChildren();
  if(navigator.share){
   try{
    await navigator.share({title:'Analista J.C.',text:'Explora las estadísticas de fútbol, NBA, tenis y NFL con una muestra interactiva. Para mayores de 18 años.',url});
    return;
   }catch(err){if(err.name==='AbortError')return}
  }
  try{
   await navigator.clipboard.writeText(url);
   output.textContent='Enlace público copiado. Puedes pegarlo en tu mensaje.';
  }catch{
   const field=document.createElement('input');
   field.readOnly=true;
   field.value=url;
   field.setAttribute('aria-label','Enlace público para copiar');
   output.append('Copia el enlace público de la app.',field);
   field.select();
  }
 });
}
// A restored tab must not display account information after sign-out.
window.addEventListener('pagehide',event=>{if(event.persisted)document.body.hidden=true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
// A public URL never includes the current path, query string or fragment.
for(const button of document.querySelectorAll('[data-copy]')){
 button.addEventListener('click',async()=>{
  const article=button.closest('article');
  const output=article.querySelector('[role="status"]');
  const draft=article.querySelector('[data-draft]').textContent+'\n\n'+new URL('/',location.origin).href;
  output.replaceChildren();
  try{
   await navigator.clipboard.writeText(draft);
   output.textContent='Mensaje y enlace copiados. Revisa el texto antes de enviarlo.';
  }catch{
   const field=document.createElement('textarea');
   field.readOnly=true;
   field.value=draft;
   field.setAttribute('aria-label','Mensaje para copiar');
   output.append(field);
   field.select();
  }
 });
}
if(location.hash==='#clientes'&&$('clientes')){
 $('clientes').open=true;
 $('clientes').scrollIntoView();
}
