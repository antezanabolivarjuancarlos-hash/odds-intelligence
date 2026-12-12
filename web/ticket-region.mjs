import {fullPage} from './ticket-layout.mjs';

const limit=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const cloneBox=box=>({...(box||fullPage)});

// The coordinates are fractions of the original image. Re-reading a crop always
// uses original pixels, even when the on-screen preview is only a small strip.
export function originStrip(box,ratio){
 if(!box||!ratio)return '';
 const w=box.x1-box.x0,h=box.y1-box.y0;
 if(!(w>0&&h>0))return '';
 const style='width:'+100/w+'%;left:'+(-100*box.x0/w)+'%;top:'+(-100*box.y0/h)+'%';
 return '<button type="button" data-do="region-row" class="bt-source" aria-label="Ampliar y releer esta selección"><span class="bt-snippet" style="aspect-ratio:'+ratio*w/h+'"><img alt="Zona original de la selección" draggable="false" style="'+style+'"></span><span class="bt-zoomtip">Ajustar recorte</span></button>';
}
export function mountRegion(node,run){
 const panel=document.createElement('dialog');
 panel.className='bt-crop';panel.setAttribute('aria-label','Lectura por zona');
 const sliders=[['y0','Arriba'],['y1','Abajo'],['x0','Izquierda'],['x1','Derecha']];
 panel.innerHTML='<div class="bt-section"><h3>Lectura por zona</h3><button type="button" data-crop="close">Cancelar</button></div>'+
 '<p>Arrastra sobre la imagen para marcar un rectángulo. Incluye los rivales, la selección y su cuota. Usa los controles para ajustar los bordes.</p>'+
 '<div class="bt-canvas"><img alt="Captura para seleccionar una zona" draggable="false"><div class="bt-area"><i></i><i></i><i></i><i></i></div></div>'+
 '<div class="bt-sliders">'+sliders.map(([k,v])=>'<label>'+v+'<input type="range" data-edge="'+k+'" min="0" max="1000" step="1"></label>').join('')+'</div>'+
 '<div class="bt-flex"><button type="button" data-crop="reset">Imagen completa</button><button type="button" data-crop="read" class="bt-primary"></button></div>';
 node.append(panel);
 const field=panel.querySelector('.bt-canvas'),outline=panel.querySelector('.bt-area'),image=panel.querySelector('img'),ranges=[...panel.querySelectorAll('input')];
 const submit=panel.querySelector('[data-crop="read"]');
 let box=cloneBox(),drag=null,target=null;
 function draw(){
  Object.assign(outline.style,{left:box.x0*100+'%',top:box.y0*100+'%',width:(box.x1-box.x0)*100+'%',height:(box.y1-box.y0)*100+'%'});
  for(const r of ranges)r.value=Math.round(box[r.dataset.edge]*1000);
 }
 function point(ev){
  const b=field.getBoundingClientRect();
  return {x:limit((ev.clientX-b.left)/b.width),y:limit((ev.clientY-b.top)/b.height)};
 }
 function move(ev){
  if(!drag||drag.id!==ev.pointerId)return;
  const at=point(ev);
  if(Math.abs(at.x-drag.x)<.02||Math.abs(at.y-drag.y)<.012)return;
  box={x0:Math.min(drag.x,at.x),x1:Math.max(drag.x,at.x),y0:Math.min(drag.y,at.y),y1:Math.max(drag.y,at.y)};
  draw();
 }
 field.onpointerdown=ev=>{
  if(!ev.isPrimary||ev.button!==0)return;
  drag={...point(ev),id:ev.pointerId};
  field.setPointerCapture(ev.pointerId);
 };
 field.onpointermove=move;
 field.onpointerup=ev=>{move(ev);drag=null};
 field.onpointercancel=()=>{drag=null};
 panel.oninput=ev=>{
  const k=ev.target.dataset.edge;if(!k)return;
  const val=Number(ev.target.value)/1000,axis=k[0];
  box[k]=k[1]==='0'?limit(val,0,box[axis+'1']-.01):limit(val,box[axis+'0']+.01,1);
  draw();
 };
 panel.onclick=ev=>{
  const key=ev.target.dataset.crop;
  if(key==='reset'){box=cloneBox();draw()}
  if(key==='close')panel.close();
  if(key==='read'){panel.close();run(cloneBox(box),target)}
 };
 panel.onclose=()=>{drag=null;image.removeAttribute('src')};
 return {
  open(url,idx,initial){
   target=idx;box=cloneBox(initial);
   submit.textContent=idx===-2?'Añadir esta selección':idx===-1?'Leer este recorte':'Releer fila '+String(idx+1).padStart(2,'0');
   image.src=url;image.onload=draw;draw();panel.showModal();panel.scrollTop=0;
  },
  reset(){if(panel.open)panel.close();image.removeAttribute('src')}
 };
}
