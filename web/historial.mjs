// Only text fields can carry spreadsheet commands. Preserve negative numeric results.
export function csvCell(value){
 let text=String(value??'');
 if(typeof value==='string'&&/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}

export function mergeRecords(store,items){
 for(const p of items){
  const old=store.find(t=>t.id===p.id&&t.sport===p.sport&&t.index===p.index);
  const row={...p,synced:String(p.result)};
  if(!old)store.push(row);
  else if(old.result===null||p.result!==null)Object.assign(old,row);
  else{
   const result=old.result===0?0:old.result<0?-1:row.price-1;
   Object.assign(old,row,{result});
  }
 }
}

// Records live in memory until persisted. Nothing personal is restored from a
// shared device's unscoped legacy cache. A failed sync is visible and retryable.
export function personalLedger(store,render,scope){
 const status=document.getElementById('history-status'),retry=document.getElementById('history-retry');
 let pending=false,restore=false,busy=false,loaded=false;
 const waiting=[];
 async function request(body){
  const options={headers:{'X-JC-Scope':scope},cache:'no-store',signal:AbortSignal.timeout(14000)};
  if(body){
   options.method='POST';
   options.headers['Content-Type']='application/json';
   options.body=JSON.stringify(body);
  }
  const response=await fetch('/api/ledger',options);
  if([401,403].includes(response.status)){
   location.replace('/acceso');
   throw Error();
  }
  if(!response.ok)throw Error(response.status===429?'wait':'sync');
  return response.json();
 }
 async function sync(read=false){
  pending=true;
  restore=restore||read||!loaded;
  if(busy)return new Promise(resolve=>waiting.push(resolve));
  busy=true;
  retry.hidden=true;
  try{
   while(pending){
    pending=false;
    if(restore){
     const rows=await request();
     if(!Array.isArray(rows))throw Error();
     mergeRecords(store,rows);
     restore=false;
     loaded=true;
     render();
    }
    for(const p of store){
     const result=String(p.result);
     if(p.synced===result)continue;
     status.textContent='Guardando en tu cuenta…';
     const ack=await request(p);
     if(!ack.ok)throw Error();
     p.synced=result;
     if(String(p.result)!==result)pending=true;
    }
   }
   status.textContent='Historial sincronizado con tu cuenta.';
  }catch(err){
   retry.hidden=false;
   status.textContent=err.message==='wait'?'Demasiadas solicitudes. Reintenta en un minuto.':
    store.some(p=>String(p.result)!==p.synced)?'Hay cambios sin guardar. Reintenta antes de cerrar la app.':
    'No pudimos cargar tu historial. Revisa tu conexión.';
  }finally{busy=false;for(const finish of waiting.splice(0))finish()}
 }
 retry.addEventListener('click',()=>sync(true));
 window.addEventListener('online',()=>{if(!retry.hidden)sync(true)});
 return sync;
}
// Only outcomes that can be settled from the final score. No backfilling of
// old records and no treating an unresolved result as a loss.
export function vipBalance(records){
 const saved=records.filter(p=>p.vip===true);
 const decided=saved.filter(p=>Number.isFinite(p.result)&&p.result!==0);
 const wins=decided.filter(p=>p.result>0).length;
 const voids=saved.filter(p=>p.result===0).length;
 return {saved:saved.length,pending:saved.length-decided.length-voids,voids,wins,losses:decided.length-wins,
  rate:decided.length?wins/decided.length:null,
  forecast:decided.length?decided.reduce((sum,p)=>sum+p.p,0)/decided.length:null,
  net:decided.reduce((sum,p)=>sum+p.result,0)};
}
