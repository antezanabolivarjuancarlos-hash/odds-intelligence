import {packedImage,restoreBands,symbolFilter} from './ticket-bands.mjs';
import {fullPage,spatialRows} from './ticket-layout.mjs';
// The client sends no image or extracted text. Only the OCR runtime and vocabulary are downloaded.
const base=new URL('/ocr/',location.origin).href;
const error=()=>new Error('No se pudo iniciar el lector de imágenes. Revisa tu conexión o pega el texto del boleto.');
const deadline=(job,ms,signal)=>new Promise((ok,fail)=>{
 const abort=()=>fail(new DOMException('Cancelado','AbortError'));
 const id=setTimeout(()=>fail(error()),ms);
 if(signal.aborted){clearTimeout(id);abort();return}
 signal.addEventListener('abort',abort,{once:true});
 job.then(ok,fail).finally(()=>{clearTimeout(id);signal.removeEventListener('abort',abort)});
});
let library;
const cdn='https://cdn.jsdelivr.net/npm/';
function integrity(hex){
 return 'sha256-'+btoa(String.fromCharCode(...hex.match(/../g).map(x=>parseInt(x,16))));
}
function script(url,hash){
 return new Promise((ok,fail)=>{
  const el=document.createElement('script');
  if(hash){el.crossOrigin='anonymous';el.integrity=integrity(hash)}
  el.src=url;
  el.onload=()=>window.Tesseract?ok(window.Tesseract):fail(error());
  el.onerror=()=>{el.remove();fail(error())};
  document.head.append(el);
 });
}
async function engine(signal){
 if(window.Tesseract)return window.Tesseract;
 library??=script(base+'tesseract.min.js').catch(()=>script(cdn+'tesseract.js@7.0.0/dist/tesseract.min.js','000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e'));
 try{return await deadline(library,26000,signal)}catch(err){library=null;throw err}
}
// Independent fallback if delivery of the worker, WebAssembly or vocabulary failed.
// Only the fixed runtime is downloaded. All executable resources are integrity checked.
async function backupWorker(signal,urls){
 async function fetchStatic(path,hash){
  const response=await fetch(cdn+path,{credentials:'omit',referrerPolicy:'no-referrer',signal,integrity:integrity(hash)});
  if(!response.ok)throw error();
  return response.arrayBuffer();
 }
 const [script,core,wasm]=await Promise.all([
  fetchStatic('tesseract.js@7.0.0/dist/worker.min.js','576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d'),
  fetchStatic('tesseract.js-core@7.0.0/tesseract-core-lstm.js','6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85'),
  fetchStatic('tesseract.js-core@7.0.0/tesseract-core-lstm.wasm','66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3')
 ]);
 check(signal);
 const moduleURL=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}));
 const configure='\n;const loadTesseract=TesseractCore;self.TesseractCore=options=>loadTesseract({...options,locateFile:()=>'+JSON.stringify(moduleURL)+'});\n';
 const url=URL.createObjectURL(new Blob([core,configure,script],{type:'application/javascript'}));
 urls.push(url,moduleURL);
 return url;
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
 const symbol=symbolFilter(v,w,h);
 function draw(adaptive){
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
 }
 return {draw,symbol};
}
function check(signal){if(signal.aborted)throw new DOMException('Cancelado','AbortError')}
export const acceptsImage=f=>f&&f.size>0&&f.size<=15*1024*1024&&(/^image\/(png|jpe?g|webp|bmp|avif|heic|heif)$/i.test(f.type)||(!f.type||f.type==='application/octet-stream')&&/\.(png|jpe?g|webp|bmp|avif|heic|heif)$/i.test(f.name));
export async function scanTicket(file,signal,onProgress,region=fullPage){
 if(!acceptsImage(file))throw Error('Usa una captura PNG o JPG de hasta 15 MB.');
 let worker,canvas,done=false,pass=0;
 const passes=[],urls=[];
 const record=(rows,confidence,label)=>{
  if(rows.length)passes.push({rows,text:rows.map(r=>r.text).join('\n').slice(0,12000),confidence,label,pass});
 };
 try{
  onProgress('Preparando la captura…',3);
  try{canvas=await imageCanvas(file,region)}catch(err){throw Error(err.name==='EncodingError'?'No pude abrir la imagen. Prueba con una captura PNG o JPG.':err.message)}
  check(signal);
  const {draw,symbol}=prepare(canvas);
  if(typeof window.TextDetector==='function'){
   try{
    const boxes=await deadline(new window.TextDetector().detect(canvas),3800,signal);
    const tsv=boxes.map(({rawValue,boundingBox:b})=>[5,1,1,1,1,1,b.x,b.y,b.width,b.height,75,rawValue.replace(/\s+/g,' ')].join('\t')).join('\n');
    record(spatialRows(tsv,canvas.width,canvas.height,region,symbol),75,'Lector del dispositivo');
   }catch{check(signal)}
  }
  onProgress('Cargando el lector en este dispositivo…',8);
  const t=await engine(signal);
  const titles=['Separando partidos y cuotas','Leyendo cada renglón','Comprobando los decimales'];
  const connect=async retry=>{
   let workerPath=base+'worker.min.js';
   if(retry){
    const controller=new AbortController(),abort=()=>controller.abort();
    signal.addEventListener('abort',abort,{once:true});
    try{workerPath=await deadline(backupWorker(controller.signal,urls),21000,signal)}catch{abort();check(signal)}
    finally{signal.removeEventListener('abort',abort)}
   }
   const init=t.createWorker('spa',1,{
    workerPath,workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',
    langPath:base,cachePath:'analista-jc-ocr-v1',errorHandler:()=>{},
    ...(retry?{langPath:'https://cdn.jsdelivr.net/npm/@tesseract.js-data/spa@1.0.0/4.0.0_best_int',cacheMethod:'none'}:{}),
    logger:m=>{
     if(signal.aborted||done)return;
     if(m.status==='recognizing text')onProgress(titles[pass]+'…',20+pass*26+Math.round(26*m.progress));
     if(m.status==='loading language traineddata')onProgress('Preparando el reconocimiento en español…',10+Math.round(8*m.progress));
    }
   });
   let expired=false;
   init.then(w=>{if(expired||done||signal.aborted)w.terminate()},()=>{});
   try{return await deadline(init,retry?35000:40000,signal)}catch(err){expired=true;throw err}
  };
  try{worker=await connect(false)}catch{
   check(signal);
   onProgress('Iniciando el lector de respaldo…',10);
   try{worker=await connect(true)}catch{check(signal);throw error()}
  }
  for(pass=0;pass<3;pass++){
   check(signal);
   let packed;
   try{
    if(pass===1){packed=packedImage(canvas);if(!packed)continue}
    else draw(pass===0);
    await deadline(worker.setParameters({tessedit_pageseg_mode:pass?'6':'11',preserve_interword_spaces:'1',user_defined_dpi:'240'}),9000,signal);
    const {data}=await deadline(worker.recognize(packed?.canvas||canvas,{},{text:true,tsv:true}),55000,signal);
    const tsv=packed?restoreBands(data.tsv||'',packed.placements):data.tsv;
    const rows=spatialRows(tsv,canvas.width,canvas.height,region,symbol);
    if(!rows.length&&!packed)for(const line of String(data.text||'').split('\n'))if(line.trim())rows.push({text:line.trim()});
    record(rows,data.confidence,['Vista general','Por renglones','Contraste natural'][pass]);
   }catch(err){check(signal);if(pass===2&&!passes.length)throw err}
   finally{if(packed){packed.canvas.width=0;packed.canvas.height=0}}
  }
  if(!passes.length)throw Error('No encontré texto. Usa «Recortar y leer» para aislar una selección.');
  onProgress('Lectura terminada',100);
  return passes;
 }catch(err){
  check(signal);
  if(passes.length)return passes;
  throw err;
 }finally{
  done=true;
  if(canvas){canvas.width=0;canvas.height=0}
  if(worker)await worker.terminate().catch(()=>{});
  for(const url of urls)URL.revokeObjectURL(url);
 }
}
