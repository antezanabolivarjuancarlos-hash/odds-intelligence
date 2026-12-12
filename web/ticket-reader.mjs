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
async function imageCanvas(file){
 const url=URL.createObjectURL(file);
 const image=new Image();
 try{
  image.src=url;await image.decode();
  const [w,h]=[image.naturalWidth,image.naturalHeight];
  if(w<60||h<40||w*h>42000000)throw Error('Recorta la captura a la zona de las selecciones y vuelve a cargarla.');
  const scale=Math.min(3,Math.max(1,1250/w),3600/w,5000/h,Math.sqrt(4700000/(w*h)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const cx=canvas.getContext('2d',{willReadFrequently:true});
  cx.fillStyle='white';cx.fillRect(0,0,canvas.width,canvas.height);
  cx.imageSmoothingQuality='high';cx.drawImage(image,0,0,canvas.width,canvas.height);
  const data=cx.getImageData(0,0,canvas.width,canvas.height),v=data.data;
  // Detect light and dark screenshots and increase the contrast of small decimal points.
  let count=0;
  for(let i=0;i<v.length;i+=40)if(v[i+1]<120)count++;
  const dark=count>v.length/80;
  for(let i=0;i<v.length;i+=4){
   const y=v[i]*.27+v[i+1]*.58+v[i+2]*.15;
   v[i]=v[i+1]=v[i+2]=((dark?255-y:y)-130)*1.36+130;
  }
  cx.putImageData(data,0,0);
  return canvas;
 }finally{URL.revokeObjectURL(url)}
}
export async function scanTicket(file,signal,onProgress){
 if(!/^image\/(png|jpe?g|webp|bmp|avif|heic|heif)$/i.test(file.type)||file.size>15*1024*1024)
  throw Error('Usa una captura de imagen de hasta 15 MB. PNG y JPG suelen funcionar mejor.');
 let worker,canvas,done=false;
 try{
  onProgress('Preparando la captura…',5);
  try{canvas=await imageCanvas(file)}catch(err){throw Error(err.name==='EncodingError'?'No pude abrir la imagen. Prueba con una captura PNG o JPG.':err.message)}
  if(signal.aborted)throw new DOMException('Cancelado','AbortError');
  onProgress('Cargando el lector en este dispositivo…',12);
  const t=await engine(signal);
  const init=t.createWorker('spa',1,{
   workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',
   langPath:base,cachePath:'analista-jc-ocr-v1',errorHandler:()=>{},
   logger:m=>{
    if(signal.aborted||done)return;
    if(m.status==='recognizing text')onProgress('Leyendo equipos, mercados y cuotas…',40+Math.round(58*m.progress));
    if(m.status==='loading language traineddata')onProgress('Preparando el reconocimiento en español…',20+Math.round(15*m.progress));
   }
  });
  init.then(w=>{if(done||signal.aborted)w.terminate()},()=>{});
  worker=await deadline(init,65000,signal);
  await deadline(worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1',user_defined_dpi:'240'}),9000,signal);
  const {data}=await deadline(worker.recognize(canvas),60000,signal);
  onProgress('Lectura terminada',100);
  return {text:data.text.trim().slice(0,12000),confidence:data.confidence};
 }finally{
  done=true;
  if(canvas){canvas.width=0;canvas.height=0}
  if(worker)await worker.terminate().catch(()=>{});
 }
}
