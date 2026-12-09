import {houseBoard,currentOffers} from './house.mjs';
import {mergeCards} from './reading.mjs';
import {snapshot,pacePanel} from './pace.mjs';
import {playing} from './live.mjs';
import {normalize,day,addDays} from './model.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=x=>(100*x).toFixed(1)+' %';
const time=t=>new Date(t).toLocaleTimeString('es-BO',{timeZone:'America/La_Paz'});
const fresh=(t,now)=>Number.isFinite(t)&&now>=t&&now-t<90000;
export {marketSignal,readSignal,valueAt} from './gameprob.mjs';
import {readSignal,valueAt} from './gameprob.mjs';
import {liveChoices,renderChoices} from './trenddesk.mjs';
export function pulseController(node,api,fixtures,paceHistory){
 let generation=0,timer,active=false;
 const leagues=[['basketball','nba'],['basketball','wnba'],['football','nfl'],['soccer','all'],['tennis','all']];
 async function scan(background=false){
  const gen=++generation;clearTimeout(timer);
  const view=background?document.createElement('div'):node;
  view.innerHTML='<h2>Analizar partidos en vivo</h2><p>Analiza el ritmo de los mercados con registros en directo y compara automáticamente las líneas publicadas. El ganador se evalúa por separado cuando hay una estimación ligada a la última jugada.</p><p>Margen estimado mínimo del 5 %. Los ritmos y precios pueden cambiar durante el partido.</p><button data-scan>Actualizar análisis</button><p data-status aria-live="polite">Buscando partidos en juego…</p><div data-cards></div>';
  view.querySelector('button').onclick=()=>scan(true);
  const status=view.querySelector('[data-status]'),cards=view.querySelector('[data-cards]');
  const today=day(Date.now()),from=addDays(today,-1),to=addDays(today,1);
  let failed=0,seen=0,eligible=0,withPace=0;
  await Promise.all(leagues.map(async([sport,slug])=>{
   let games;
   try{if((sport==='soccer'||sport==='tennis')&&fixtures){const feed=await fixtures(sport,slug,today,today);games=feed.rows.filter(playing)}else{const d=await api('sports/'+sport+'/'+slug+'/scoreboard?limit=1000');if(!Array.isArray(d.events))throw Error();
    games=normalize(d,sport,slug,[],from,to).filter(playing);}
   }catch{failed++;return}
   if(gen!==generation)return;
   let next=0;await Promise.all(Array.from({length:3},async()=>{while(next<games.length){let e=games[next++];
    if(gen!==generation)return;seen++;
    let signal,pace;
    try{if(!e.external&&sport!=='tennis'){const [d,priced]=await Promise.all([api('sports/'+sport+'/'+e.slug+'/summary?event='+encodeURIComponent(e.event)),houseBoard(e)]);e={...priced,offers:currentOffers(priced,[...(d.pickcenter||[]),...(d.header?.competitions?.find(c=>String(c.id)===String(e.id))?.odds||[])])};signal=readSignal(e,d);pace=snapshot(e,d)}}catch{failed++}
    if(gen!==generation)return;
    const article=document.createElement('article');article.className='deskcard';article.dataset.match=e.sport+'|'+e.id;
    const title=e.teams.map(t=>esc(t.name)).join(' vs. ');
    article.innerHTML='<small>'+esc(e.league)+' · '+esc(e.source||(e.external?'TheSportsDB':'ESPN'))+'</small><h3>'+title+'</h3>';
    if(sport==='tennis'){
     const sets=e.teams.map(t=>t.sets||[]);
     if(sets[0].length&&sets[0].length===sets[1].length&&sets.flat().every(v=>/^\d+$/.test(String(v)))){
      const games=sets.flat().reduce((a,x)=>a+Number(x),0);article.insertAdjacentHTML('beforeend','<p>Juegos por set: '+sets[0].map((x,i)=>esc(x)+'–'+esc(sets[1][i])).join(' · ')+'. Suma de juegos del marcador: '+games+'. Comprueba las reglas del desempate de tu casa.</p>');
     }else article.insertAdjacentHTML('beforeend','<p>Partido en vivo. El desglose de juegos por set está pendiente.</p>');
     cards.append(article);continue;
    }
    const recommendations=liveChoices(e,[[],[]],pace,signal);
    if(recommendations.length){const heading=document.createElement('h4'),dock=document.createElement('div');heading.textContent='Recomendaciones en vivo';article.append(heading,dock);renderChoices(dock,recommendations,e,'')}
    if(pacePanel(article,e,pace,paceHistory))withPace++;
    if(!signal||!fresh(signal.at,Date.now())){article.insertAdjacentHTML('beforeend','<p>'+esc(e.teams.map(t=>t.score).join(' – '))+' · '+esc(e.detail)+'. Falta una jugada reciente verificable con el mismo marcador.</p>');cards.append(article);continue}
    article.insertAdjacentHTML('beforeend','<p><b>'+esc(signal.scores.join(' – '))+'</b> · Periodo '+esc(signal.period)+' · Reloj '+esc(signal.clock)+'</p><p>Última jugada publicada a las '+time(signal.at)+' (Bolivia): '+esc(signal.play)+'</p>');
    if(signal.side<0){article.insertAdjacentHTML('beforeend','<p>Sin favorito verificable para ganador en esta jugada.</p>');cards.append(article);continue}
    eligible++;cards.append(article);
    const team=e.teams[signal.side].name;
    const prices=e.offers.filter(o=>!signal.refs?.includes(String(o.book).toLowerCase())&&o.inPlay&&fresh(Date.parse(o.quoteTime),Date.now())&&Date.parse(o.quoteTime)>=signal.at&&o.prices?.[signal.side===1&&sport==='soccer'?2:signal.side]>1).map(o=>({book:o.book,price:o.prices[signal.side===1&&sport==='soccer'?2:signal.side]})).sort((a,b)=>b.price-a.price);
    const best=prices[0], verdict=document.createElement('p');
    article.append(verdict);
    verdict.textContent=best?team+' gana · '+best.book+' '+best.price.toFixed(2)+' · '+(valueAt(signal.p,best.price)?'valor estimado':'en observación')+' según la lectura del marcador.':'Ganador en seguimiento · pendiente de una cuota vigente comparable.';
    verdict.textContent+=' Probabilidad estimada '+(signal.p*100).toFixed(1)+' %.';
    if(best)setTimeout(()=>{verdict.textContent='Lectura vencida · actualiza el análisis.'},Math.max(0,Math.min(signal.at,Date.parse(best.quoteTime))+90000-Date.now()));
   }}));
  }));
  if(gen!==generation)return;
  status.textContent=seen+' partidos en juego · '+eligible+' lecturas de ganador · '+withPace+' partidos con mercados por ritmo.'+(failed?' Cobertura parcial: '+failed+' consultas sin respuesta.':'')+(!seen?' No hay encuentros en juego en las carteleras recibidas.':'');
  if(background){node.querySelector('[data-status]').textContent=status.textContent;if(seen||!failed)mergeCards(node.querySelector('[data-cards]'),cards)}
  function refreshWhenIdle(){if(!active)return;if(!document.hidden&&!node.querySelector('form:focus-within'))scan(true);else timer=setTimeout(refreshWhenIdle,5000)}
  timer=setTimeout(refreshWhenIdle,30000);
 }
 return {open(){active=true;scan()},close(){active=false;generation++;clearTimeout(timer)},refresh(){scan(true)}};
}
