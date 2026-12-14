import './acceso.js';

const startup=document.getElementById('startup');
const scope=document.querySelector('meta[name="jc-scope"]').content;
let running=false,expires;
function recover(message){
 const retry=document.createElement('a');
 retry.href='/';
 retry.textContent='Volver a cargar';
 const access=document.createElement('a');
 access.href='/acceso';
 access.textContent='Mi acceso';
 startup.replaceChildren(message+' ',retry,' · ',access);
 startup.hidden=false;
}
async function verify(){
 try{
  const response=await fetch('/api/access',{cache:'no-store',signal:AbortSignal.timeout(9000)});
  if(!response.ok)throw Error();
  const info=await response.json();
  if(info.state==='error')throw Error();
  if(!['active','paid','owner'].includes(info.state)||!scope||scope!==response.headers.get('X-JC-Scope')){
   location.replace('/acceso');
   return;
  }
  clearTimeout(expires);
  const link=document.querySelector('.accesslink');
  if(info.state==='owner'){
   link.textContent='Creador';
   link.title='Acceso permanente';
   link.setAttribute('aria-label','Creador · Acceso permanente');
  }else{
   link.textContent='Mi acceso';
   link.removeAttribute('aria-label');
   link.removeAttribute('title');
  }
  if(info.state==='active'){
   const serverTime=Date.parse(response.headers.get('Date'));
   const delay=info.until-(Number.isFinite(serverTime)?serverTime:Date.now());
   expires=setTimeout(()=>location.replace('/acceso'),Math.max(0,delay));
  }
  if(running)startup.hidden=true;
 }catch{
  if(running)recover('No se pudo verificar tu sesión. Comprueba tu conexión.');
 }
}
const timer=setTimeout(()=>{startup.hidden=false},5000);
import('./app.js').then(()=>{
 running=true;
 clearTimeout(timer);
 startup.hidden=true;
 verify();
}).catch(()=>{
 clearTimeout(timer);
 recover('No se pudo abrir la cartelera. Comprueba tu conexión.');
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&running)verify()});
window.addEventListener('online',()=>{if(running)verify()});
