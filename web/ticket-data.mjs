import {day,addDays} from './model.mjs';
import {fixturesFor,strip,eventKey} from './ticket-parse.mjs';
import {assessLeg} from './ticket-model.mjs';
import {extraHistory,moreSoccerStats} from './past-games.mjs';
import {recentTennis} from './tennis.mjs';
import {loadScouting} from './scouting.mjs';
import {showNBA,extractPlayers} from './basketball.mjs';
import {loadGameStats,nflPlayers} from './boxes.mjs';
import {houseBoard} from './house.mjs';

export async function tennisSeries(e,api,onSample){
 const [primary,extra]=await Promise.all([
  recentTennis(e,api,undefined,undefined,onSample).catch(()=>[[],[]]),
  extraHistory(e).then(rows=>{if(rows.some(g=>g.length))onSample?.(rows);return rows})
 ]);
 return primary.map((group,i)=>{
  if(!extra[i].length)return group;
  const from=extra[i].at(-1).date;
  const older=group.filter(g=>g.week?addDays(g.week,14)<from.slice(0,10):day(g.date)<day(from));
  const newer=group.filter(g=>!g.week&&day(g.date)>day(extra[i][0].date));
  return [...newer,...extra[i],...older].slice(0,10);
 });
}
const leagues={soccer:'all',basketball:'nba',football:'nfl',tennis:'all'};
async function details(e,extended,{api,histories},active){
 if(e.state!=='pre'||e.timePending||!(Date.parse(e.date)>Date.now()))return e;
 const current=Date.now()-Date.parse(e.captureTime)<110000;
 const base={...e,offers:current?e.boardOffers||e.offers:[],references:[],selectedBook:''};
 const prices=houseBoard(base).then(info=>({...info,captureTime:new Date().toISOString()})).catch(()=>({...base,offers:[],props:[],specials:[]}));
 let series=e.analysisSeries||e.tennisHistory||await (e.sport==='tennis'?tennisSeries(e,api):histories(e)),players=e.analysisPlayers||[];
 if(extended&&active()){
  try{
   const el=globalThis.document?.createElement('div');
   if(e.sport==='soccer'&&!e.external&&el)await loadScouting(base,series,10,api,active,el,(s,p)=>{series=s;players=p});
   else if(e.sport==='soccer'&&series.some(g=>g.some(x=>x.sofaId)))series=await moreSoccerStats(series,active);
   else if(e.sport==='basketball'&&e.slug==='nba'&&el)await showNBA(base,series,10,api,active,el,(p,s)=>{players=p;series=s});
   else if(['basketball','football'].includes(e.sport)){
    const data=await loadGameStats(base,series,api,active,e.sport==='football'?nflPlayers:extractPlayers);
    series=data.enriched;players=data.players;
   }
  }catch{ /* Retain the base histories if detailed box scores are missing. */ }
 }
 return {...await prices,analysisSeries:series,analysisPlayers:players};
}
const needsDetail=l=>l.link?l.link.id.startsWith('Jugador-')||!/-(goals|points|margin|win|both|draw|unbeaten|clean|games|sets)$/.test(l.link.id):
 !/^(?:total(?: de)? )?(?:mas de |menos de |over |under )?[0-9.,]+ (?:puntos|points|pts)(?: totales)?$/.test(strip(l.market))&&/corner|tarjet|jugador|ace[s]?\b|puntos|pts|remate|disparo|tiro|falta|triple|amarill|roja|esquina|reb|assist|asist|mitad|tiempo|parte|yard|pase|tapones|robos|rec[he]|pra|offside|fuera|placaje|captura|recepcion|touchdown|point/.test(strip(l.market));
function timed(promise,ms,fail){
 let tid;
 return Promise.race([promise,new Promise((_,reject)=>{tid=setTimeout(()=>reject(Error(fail)),ms)})]).finally(()=>clearTimeout(tid));
}
export function ticketLookup(deps){
 return async(legs,progress,active)=>{
  // Every API call uses app-owned fixture IDs and schedule dates, never OCR text.
  const {events,selected,currentDate,fresh,captured}=deps.board();
  const tables=new Map(),answers=Array(legs.length),pending=new Map();
  function candidates(s,date){
   const k=s+'/'+date;
   if(!tables.has(k))tables.set(k,timed(deps.fixtures(s,leagues[s],date,date),26000,'Tiempo agotado')
    .then(d=>d.rows.map(e=>({...e,captureTime:new Date().toISOString()}))).catch(()=>[]));
   return tables.get(k);
  }
  let done=0;
  async function find(leg,i){
   const date=leg.date||currentDate;
   const reject=message=>{answers[i]=assessLeg({...leg,error:message},null)};
   if(leg.pending)return reject('Lectura pendiente de confirmar. Revisa la fila y compárala con el recorte antes de valorarla.');
   if(!leg.event.trim())return reject('Falta el encuentro. Escribe ambos rivales o usa «Partido abierto» para completar la fila.');
   if(!leg.market.trim())return reject('Falta la selección. Copia el mercado y su línea desde la captura.');
   const pool=events.filter(e=>day(e.date)===date&&(!leg.sport||e.sport===leg.sport));
   let found=fixturesFor(leg.event,pool);
   if(!found.length){
    const sports=leg.sport?[leg.sport]:Object.keys(leagues);
    const blocks=await Promise.all(sports.map(s=>candidates(s,date)));
    if(!active())return;
    found=fixturesFor(leg.event,blocks.flat());
   }
   if(found.length!==1)return reject(found.length?'Hay varios encuentros compatibles. Escribe ambos nombres completos e indica el deporte.':'Sin coincidencia para esa fecha. Revisa ambos nombres, el día en Bolivia o la cobertura de la liga.');
   let e=found[0];
   if(selected&&selected.sport===e.sport&&e.id===selected.id&&eventKey(e)===eventKey(selected))e=selected;
   else if(pool.includes(e))e={...e,captureTime:fresh?captured:undefined};
   const id=eventKey(e);
   if(!pending.has(id))pending.set(id,{e,items:[]});
   pending.get(id).items.push({leg,i});
  }
  progress('Buscando los partidos en las carteleras…',6);
  for(let i=0;i<legs.length&&active();i+=3){
   await Promise.all(legs.slice(i,i+3).map((leg,k)=>find(leg,i+k).catch(()=>{answers[i+k]=assessLeg(leg,null)})));
  }
  const queue=[...pending.values()];
  async function next(){
   while(active()&&queue.length){
    const {e,items}=queue.shift();
    progress('Revisando '+e.teams.map(t=>t.name).join(' y ')+'…',25+70*done/pending.size);
    let expired=false;
    try{
     const enriched=await timed(details(e,items.some(x=>needsDetail(x.leg)),deps,()=>active()&&!expired),47000,'El historial tardó demasiado.');
     if(!active())return;
     for(const {leg,i} of items)answers[i]=assessLeg(leg,enriched);
    }catch{
     expired=true;
     for(const {leg,i} of items)answers[i]=assessLeg({...leg,error:'No pude consultar el historial completo. Vuelve a intentarlo.'},null);
    }
    done++;
   }
  }
  await Promise.all([next(),next()]);
  return answers;
 };
}
