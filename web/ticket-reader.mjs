import {fullPage,spatialRows} from './ticket-layout.mjs';
// The client sends no image or extracted text. Only the OCR runtime and vocabulary are downloaded.
const base=new URL('/ocr/',location.origin).href;
const error=()=>new Error('No se pudo iniciar el lector de imágenes. Revisa tu conexión o pega el texto del boleto.');
const deadline=(job,ms,signal)=>new Promise((ok,fail)=>{
 const abort=()=>fail(new DOMException('Cancelado','AbortError'));
 const id=setTimeout(()=>fail(error()),ms);
 if(signal.aborted)abort();
 signal.addEventListener('abort',abort,{once:true});
 job.then(ok,fail).finally(()=>{clearTimeout(id);signal.removeEventListener('abort',abort)});
});
let library;
async function engine(signal){
 if(window.Tesseract)return window.Tesseract;
 library??=new Promise((ok,fail)=>{
  const el=document.createElement('script');
  el.src=base+'tesseract.min.js';
  el.onload=()=>window.Tesseract?ok(window.Tesseract):fail(error());
  el.onerror=()=>fail(error());
  document.head.append(el);
 });
 try{return await deadline(library,26000,signal)}catch(err){library=null;throw err}
}
async function imageCanvas(file,region){
 const url=URL.createObjectURL(file);
 const image=new Image();
 try{
  image.src=url;await image.decode();
  const [w,h]=[image.naturalWidth,image.naturalHeight];
  if(w<60||h<40||w*h>52000000)throw Error('Recorta la captura a la zona de las selecciones y vuelve a cargarla.');
  const sw=(region.x1-region.x0)*w,sh=(region.y1-region.y0)*h;
  if(sw<30||sh<12)throw Error('Recorta un área un poco más grande e incluye el nombre del partido.');
  const scale=Math.min(4,Math.max(1,1400/sw),3100/sw,7800/sh,Math.sqrt(5600000/(sw*sh)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(sw*scale);canvas.height=Math.round(sh*scale);
  const cx=canvas.getContext('2d',{willReadFrequently:true});
  cx.fillStyle='white';cx.fillRect(0,0,canvas.width,canvas.height);
  cx.imageSmoothingQuality='high';
  cx.drawImage(image,region.x0*w,region.y0*h,sw,sh,0,0,canvas.width,canvas.height);
  return canvas;
 }finally{URL.revokeObjectURL(url)}
}
// Estimate the background per scan line. A dark app header can sit above a white receipt.
function prepare(canvas){
 const {width:w,height:h}=canvas,ctx=canvas.getContext('2d',{willReadFrequently:true});
 const original=ctx.getImageData(0,0,w,h),v=original.data,bg=new Uint8Array(h),hist=new Uint32Array(32);
 let dark=0;
 for(let y=0;y<h;y++){
  hist.fill(0);
  for(let j=y*w*4;j<(y+1)*w*4;j+=20)hist[(v[j]+2*v[j+1]+v[j+2])>>5]++;
  bg[y]=hist.indexOf(Math.max(...hist))*8+4;
  if(bg[y]<122)dark++;
 }
 return adaptive=>{
  const data=ctx.createImageData(w,h),p=data.data;
  for(let y=0;y<h;y++){
   const inverse=adaptive?bg[y]<122:dark>h/2;
   for(let i=y*w*4;i<(y+1)*w*4;i+=4){
    const tone=v[i]*.27+v[i+1]*.58+v[i+2]*.15;
    const contrast=adaptive?(inverse?tone-bg[y]:bg[y]-tone):0;
    const shade=adaptive?264-contrast*1.85:((inverse?255-tone:tone)-128)*1.2+128;
    p[i]=p[i+1]=p[i+2]=shade;p[i+3]=255;
   }
  }
  ctx.putImageData(data,0,0);
 };
}
export async function scanTicket(file,signal,onProgress,region=fullPage){
 if(!/^image\/(png|jpe?g|webp|bmp|avif|heic|heif)$/i.test(file.type)||file.size>15*1024*1024)
  throw Error('Usa una captura de imagen de hasta 15 MB. PNG y JPG suelen funcionar mejor.');
 let worker,canvas,done=false,pass=0;
 const passes=[];
 try{
  onProgress('Preparando la captura…',3);
  try{canvas=await imageCanvas(file,region)}catch(err){throw Error(err.name==='EncodingError'?'No pude abrir la imagen. Prueba con una captura PNG o JPG.':err.message)}
  signal.throwIfAborted();
  onProgress('Cargando el lector en este dispositivo…',8);
  const t=await engine(signal);
  const init=t.createWorker('spa',1,{
   workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',
   langPath:base,cachePath:'analista-jc-ocr-v1',errorHandler:()=>{},
   logger:m=>{
    if(signal.aborted||done)return;
    if(m.status==='recognizing text')onProgress(pass?'2 de 2 · Comprobando cifras y mercados…':'1 de 2 · Separando partidos y cuotas…',20+pass*39+Math.round(39*m.progress));
    if(m.status==='loading language traineddata')onProgress('Preparando el reconocimiento en español…',10+Math.round(8*m.progress));
   }
  });
  init.then(w=>{if(done||signal.aborted)w.terminate()},()=>{});
  worker=await deadline(init,65000,signal);
  const draw=prepare(canvas);
  for(pass=0;pass<2;pass++){
   signal.throwIfAborted();
   try{
    draw(pass===0);
    // Sparse text retains isolated odds. Single-block reading catches connected captions.
    await deadline(worker.setParameters({tessedit_pageseg_mode:pass?'6':'11',preserve_interword_spaces:'1',user_defined_dpi:'240'}),9000,signal);
    const {data}=await deadline(worker.recognize(canvas,{},{text:true,tsv:true}),60000,signal);
    const rows=spatialRows(data.tsv,canvas.width,canvas.height,region);
    if(!rows.length)for(const line of String(data.text||'').split('\n'))if(line.trim())rows.push({text:line.trim()});
    if(rows.length)passes.push({rows,text:rows.map(r=>r.text).join('\n').slice(0,12000),confidence:data.confidence,pass});
   }catch(err){if(!passes.length||signal.aborted)throw err}
  }
  if(!passes.length)throw Error('No encontré texto. Usa «Recortar y leer» para aislar una selección.');
  onProgress('Lectura terminada',100);
  return passes;
 }finally{
  done=true;
  if(canvas){canvas.width=0;canvas.height=0}
  if(worker)await worker.terminate().catch(()=>{});
 }
}
