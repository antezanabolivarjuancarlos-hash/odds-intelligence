import {previewTrend} from './trend-export.mjs';
import {historyMarkets,initialSelection,evaluateTrend,quotesFor,sample,selectionText,dateOf,decimal,escapeText as esc} from './trend-data.mjs';

const names={Partido:'Partido',Equipo:'Equipos',Tenista:'Tenistas',Jugador:'Jugadores'};
const verdict={hit:'Cumplió',miss:'Falló',missing:'Sin dato',push:'Igualó la línea'};
const fmt=n=>Number.isFinite(n)?decimal(Number(n.toFixed(1))):'—';
const count=x=>x.n?x.hits+'/'+x.n:'—';
const option=(key,label,active)=>'<option value="'+esc(key)+'"'+(active?' selected':'')+'>'+esc(label)+'</option>';
const button=(key,label,active)=>'<button type="button" data-act="'+key+'"'+(active==null?'':' aria-pressed="'+active+'"')+'>'+esc(label)+'</button>';
const amount=(row,g)=>!Number.isFinite(g.value)?'—':row.binary?(g.value?'Sí':'No'):fmt(g.value);
const nameOf=row=>row.player?.name||row.subject;
const caption=row=>row.category==='Partido'?'Partidos de '+row.subject:row.subject;
const abbreviation=name=>{
  const words=(name||'').split(/\s+/).filter(w=>!['fc','cf','sc','afc','de','the'].includes(w.toLowerCase()));
  if(!words.length)return '·';
  const key=words.length>1&&words.at(-1).length>2?words.at(-1):words[0];
  return key.slice(0,3).toUpperCase();
};
function detailText(row,g){
  const venue=g.neutral?'Neutral':g.home==null?'':g.home?'Local':'Visitante';
  return [dateOf(g),g.rival&&'vs. '+g.rival,venue,g.score,Number.isFinite(g.min)?fmt(g.min)+' min':'',
    amount(row,g)+' · '+verdict[g.result],g.statsSource||g.source||'ESPN'].filter(Boolean).join(' · ');
}
function chart(row,choice,own,direct){
  const max=Math.max(0,choice.line,...own.known.map(g=>g.value));
  const min=Math.min(0,choice.line,...own.known.map(g=>g.value));
  const scale=n=>Math.round(10000*(n-min)/(max-min||1))/100;
  const zero=scale(0);
  const columns=own.rows.slice().reverse().map((g,i)=>{
    const value=scale(g.value??0),label=detailText(row,g);
    const selected=direct===g?' is-rival':'';
    return '<button type="button" data-bar="'+(own.rows.length-1-i)+'" class="bar-slot '+g.result+selected+
      '" aria-label="'+esc(label)+'" title="'+esc(label)+'" style="--bottom:'+Math.min(value,zero)+'%;--height:'+Math.abs(value-zero)+'%">'+
      '<span class="bar-body"></span><b class="bar-value">'+amount(row,g)+'</b>'+
      '<span class="bar-team">'+esc(abbreviation(g.rival))+'</span></button>';
  }).join('');
  const rule=row.binary?'':'<div class="bar-rule" style="bottom:'+scale(choice.line)+'%"><b>'+decimal(choice.line)+'</b></div>';
  return '<div class="plot-wrap"><div role="group" aria-label="Historial del más antiguo al más reciente" class="jc-plot '+(own.rows.length>7&&own.known.some(g=>amount(row,g).length>3)?'long-numbers':'')+'">'+
    '<div class="bar-zero" style="bottom:'+zero+'%"></div>'+columns+rule+'</div></div>'+
    '<div class="plot-key"><span>Más antiguo</span><span><i></i>Cumplió</span><span><i></i>Falló</span><span>Reciente</span></div>'+
    '<p class="bar-detail" aria-live="polite" data-detail>'+esc(detailText(row,direct||own.rows[0]))+'</p>';
}
function insights(row,choice,stats,e){
  const {own,rival,direct}=stats;
  const recent=sample(row.logs,{...choice,size:5});
  const rivalName=e.teams[1-row.side]?.short||e.teams[1-row.side]?.name;
  const average=row.binary?[Math.round(100*own.hits/own.n)+' %','Frecuencia']:[fmt(own.mean),'Promedio'];
  const boxes=[average,[count(recent),'Últimos '+recent.rows.length]];
  if(direct)boxes.push([amount(row,direct),'vs. '+rivalName]);
  else if(rival.n)boxes.push([count(rival),row.category==='Partido'?'Con '+rivalName:'Ante '+rivalName]);
  else {
    const minutes=own.known.map(g=>g.min).filter(Number.isFinite);
    const starters=own.known.filter(g=>typeof g.starter==='boolean');
    if(minutes.length)boxes.push([fmt(minutes.reduce((a,b)=>a+b,0)/minutes.length),'Min. por partido']);
    else if(starters.length)boxes.push([starters.filter(g=>g.starter).length+'/'+starters.length,'Titular']);
    else boxes.push([amount(row,own.known[0]),'Más reciente']);
  }
  const top=boxes.map(([v,label])=>'<div><b>'+esc(v)+'</b><span>'+esc(label)+'</span></div>').join('');
  let context='';
  if(rival.n){
    const name=e.teams[1-row.side].name;
    const about=row.category==='Partido'?'En los partidos de '+name:row.key==='win'?'Al revisar las derrotas de '+name:
      ['conceded','clean','setsLost','gamesLost'].includes(row.key)?'Al revisar la producción de '+name:'Frente a '+name;
    context=about+', la condición se cumplió en '+count(rival)+' registros'+(row.binary?'.':' con media de '+fmt(rival.mean)+'.');
  }else if(row.player){
    const latest=own.known[0];
    context=(row.player.flag?'Parte médico · '+row.player.flag+'. ':'')+'Última aparición con dato ante '+(latest.rival||'rival sin identificar')+
      (Number.isFinite(latest.min)?' en '+fmt(latest.min)+' minutos':'')+'.';
  }
  if(own.missing)context+=' Hay '+own.missing+' registros sin dato, excluidos del conteo.';
  if(own.pushes)context+=' Igualaron la línea '+own.pushes+' de '+own.n+'.';
  return '<div class="jc-numbers">'+top+'</div>'+(context?'<p class="jc-note">'+esc(context.trim())+'</p>':'');
}
function priceView(quote){
  if(!quote)return '<span class="jc-price neutral-price">Referencia estadística · sin cuota para esta línea</span>';
  const stamp=new Date(quote.time).toLocaleString('es-BO',{timeZone:'America/La_Paz',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  return '<span class="jc-price">'+(quote.archive?'Archivo · ':'')+'<b>'+esc(quote.book)+' · '+quote.price.toFixed(2)+'</b> · '+esc(stamp)+' BOT</span>';
}
function scenarios(row,choice,stats){
  if(row.binary)return '';
  const delta=row.key==='sacks' ? 0.5 : 1;
  const lines=[choice.line-delta,choice.line,choice.line+delta].filter(v=>v>=0||row.key==='margin');
  return '<div class="jc-scenarios" aria-label="Comparar líneas">'+lines.map(line=>{
    const run=sample(row.logs,{...choice,line});
    const q=stats.offers.find(o=>o.line===line&&o.over===choice.over&&!o.archive);
    return '<button type="button" data-scenario="'+line+'" aria-pressed="'+(line===choice.line)+'"><span>'+
      (choice.over?'Más de ':'Menos de ')+decimal(line)+'</span><b>'+count(run)+'</b>'+(q?'<span>'+q.price.toFixed(2)+'</span>':'')+'</button>';
  }).join('')+'</div>';
}
function historyTable(row,own){
  return '<details class="jc-records"><summary>Ver registros y fuentes</summary>'+
    own.rows.map(g=>'<p>'+esc(detailText(row,g))+'</p>').join('')+'</details>';
}
function card(row,choice,stats,e){
  const {own,direct,quote}=stats,t=e.teams[row.side];
  const photo=[row.player?.photo,t?.logo].find(url=>typeof url==='string'&&url.startsWith('https://'));
  const initials=nameOf(row).split(/\s+/).slice(0,2).map(w=>w[0]).join('');
  const name=row.category==='Partido'?'Con '+row.subject:nameOf(row);
  const title=row.player?row.player.team+' · vs. '+e.teams[1-row.side].name:row.category==='Partido'?'Total del encuentro':e.league;
  const head='<div class="jc-title"><div class="jc-badge">'+esc(initials)+(photo?'<img src="'+esc(photo)+'" alt="" referrerpolicy="no-referrer">':'')+
   '</div><div><span>'+esc(title)+'</span><h4>'+esc(name)+'</h4><strong>'+esc(selectionText(row,choice))+'</strong></div>'+
    '<div class="jc-hits"><b>'+count(own)+'</b><span>Cumplió</span></div></div>';
  if(!own.n)return head+'<p>Sin registros con este filtro. Prueba todas las sedes o elige otro mercado.</p>';
  return head+priceView(quote)+chart(row,choice,own,direct)+insights(row,choice,stats,e)+historyTable(row,own);
}

function controls(rows,row,choice,stats,e){
  const categories=Object.keys(names).filter(key=>rows.some(r=>r.category===key));
  const all=rows.filter(x=>x.category===row.category);
  const subjects=[...new Set(all.map(x=>x.subject))];
  const choices=all.filter(x=>x.subject===row.subject);
  const venues=e.sport!=='tennis'&&row.logs.some(g=>g.home!=null);
  const quotes=stats.offers.filter(o=>o.over===choice.over);
  const lines=[...new Set(quotes.map(o=>o.line))];
  const quoteSelect=lines.length&&!row.binary?'<label>Líneas por casa<select data-field="offer">'+option('','Elegir línea',!lines.includes(choice.line))+lines.map(v=>{
    const q=quotes.find(o=>o.line===v);
    const label=row.key==='margin'?selectionText(row,q):decimal(v);
    return option(v,(q.archive?'Archivo · ':'')+label+' · '+q.book+' · '+q.price.toFixed(2),choice.line===v);
  }).join('')+'</select></label>':'';
  return '<div class="jc-tabs">'+categories.map(key=>button(key,names[key],row.category===key)).join('')+'</div>'+
    '<div class="jc-fields"><label>'+(row.player?'Jugador':row.category==='Partido'?'Partidos de':row.category)+
    '<select data-field="subject">'+subjects.map(v=>option(v,v,v===row.subject)).join('')+'</select></label>'+
    '<label>Mercado<select data-field="market">'+choices.map(r=>option(r.id,r.label,r.id===row.id)).join('')+'</select></label></div>'+
    '<div class="jc-adjust"><div>'+button('over',row.binary?'Sí':'Más',choice.over)+button('under',row.binary?'No':'Menos',!choice.over)+'</div>'+
    (row.binary?'':'<label class="jc-line">Línea<input type="number" step="0.5" '+(row.key==='margin'?'':'min="0" ')+'value="'+choice.line+'" data-field="line" inputmode="decimal"></label>')+
    '<div>'+[5,10].map(v=>button('size'+v,'Últ. '+v,v===choice.size)).join('')+'</div></div>'+
    '<div class="jc-secondary">'+(venues?'<label>Sede<select data-field="venue">'+Object.entries({all:'Todas',home:'Local',away:'Visitante'}).map(([k,v])=>option(k,v,choice.venue===k)).join('')+'</select></label>':'')+quoteSelect+'</div>';
}

// Shortlist only actual observed 8/10 runs. Prefer a quoted threshold whenever available.
function streaks(e,rows){
  const matches=[];
  for(const row of rows){
    if(row.player?.flag||row.logs.length!==10||row.logs.some(g=>!Number.isFinite(g.value)))continue;
    const base=initialSelection(e,row);
    const prices=quotesFor(e,row).filter(q=>!q.archive);
    const lines=row.lines.length?row.lines:[base.line];
    const candidates=prices.length?prices:lines.flatMap(line=>[true,false].map(over=>({line,over})));
    const best=candidates.map(q=>({...q,hits:sample(row.logs,{...base,...q}).hits})).filter(q=>q.hits>=8)
      .sort((a,b)=>b.hits-a.hits||b.price-a.price)[0];
    if(best)matches.push({row,...best});
  }
  return matches.sort((a,b)=>Number(!!b.price)-Number(!!a.price)||b.hits-a.hits);
}
export function attachTrends(node,e){
  node.id=e.vipView?'vip-chart':'strong-trends';
  node.innerHTML='<p role="status">Preparando el historial del encuentro…</p>';
  let rows=[],choice,previous,expiry,shortlist=[],userSelected=false;
  function choose(row,changes={}){
    choice={...initialSelection(e,row),size:choice?.size||10,...changes};
    userSelected=true;
    draw();
  }
  function show(selection){
    const row=rows.find(r=>r.id===selection.id);
    if(!row)return;
    choose(row,selection);
    node.scrollIntoView({block:'start',behavior:'smooth'});
  }
  function draw(focus){
    clearTimeout(expiry);
    if(!rows.length){
      node.innerHTML='<h3>Tendencias</h3><p>Las fuentes aún no ofrecen antecedentes para este encuentro.</p>';
      e.trendSelection=null;
      return;
    }
    const row=rows.find(r=>r.id===choice.id);
    const stats=evaluateTrend(e,row,choice);
    e.trendSelection={...choice};
    const prior=previous&&rows.find(r=>r.id===previous.id);
    const compare=prior?'<div class="jc-compare"><div><span>Fijada · '+esc(caption(prior))+'</span><b>'+esc(selectionText(prior,previous))+' · '+count(sample(prior.logs,previous))+'</b></div>'+
      button('reopen','Ver')+button('remove','Quitar')+'</div>':'';
    const open=node.querySelector('.jc-streaks')?.open;
    node.innerHTML='<div class="jc-top"><h3>Tendencias</h3><span>'+rows.length+' series disponibles</span></div>'+
      controls(rows,row,choice,stats,e)+compare+'<article class="jc-card">'+card(row,choice,stats,e)+'</article>'+
      scenarios(row,choice,stats)+'<div class="jc-actions">'+button('ask','Analizar en el chat')+(e.addTicket?button('ticket','+ Mi boleto'):'')+button('pin',prior?'Cambiar fijada':'Fijar para comparar')+(stats.own.n?button('save','Crear tarjeta'):'')+'</div>'+
      '<details class="jc-streaks" '+(open?'open':'')+'><summary>Rachas de 8/10 o más · '+shortlist.length+'</summary>'+
      '<p>Frecuencias históricas en diez registros completos. La etiqueta indica si hay una cuota publicada.</p><div>'+
      shortlist.map(({row,over,line,hits,book,price},i)=>'<button type="button" data-streak="'+i+'"><b>'+hits+'/10</b><span>'+esc(caption(row))+
        ' · '+esc(selectionText(row,{over,line}))+'<small>'+(price?esc(book)+' · '+price.toFixed(2):'Estadística')+'</small></span></button>').join('')+'</div></details>';
    const image=node.querySelector('.jc-badge img');
    if(image)image.onerror=()=>image.remove();
    const ends=[...new Set(rows.flatMap(r=>quotesFor(e,r).map(q=>q.expiry)))];
    if(ends.length)expiry=setTimeout(()=>{if(node.isConnected){shortlist=streaks(e,rows);draw()}},Math.max(1,Math.min(...ends)-Date.now()+10));
    if(focus)node.querySelector(focus)?.focus({preventScroll:true});
  }
  node.onchange=event=>{
    const el=event.target,key=el.dataset.field;
    if(!key)return;
    const current=rows.find(r=>r.id===choice.id);
    if(key==='subject'){
      const choices=rows.filter(r=>r.category===current.category&&r.subject===el.value);
      choose(choices.find(r=>r.key===current.key)||choices[0]);
    }else if(key==='market')choose(rows.find(r=>r.id===el.value));
    else {
      if(key==='line'&&(!el.validity.valid||!Number.isFinite(el.valueAsNumber)||Math.abs(el.valueAsNumber)>100000)){
        el.value=choice.line;return;
      }
      if(key==='venue')choice.venue=el.value;
      else if(el.value!=='')choice.line=Number(el.value);
      userSelected=true;
      draw();
    }
    if(key!=='line')node.querySelector('[data-field="'+key+'"]')?.focus({preventScroll:true});
  };
  node.onclick=event=>{
    const target=event.target.closest('button');
    if(!target)return;
    const {act,scenario,bar,streak}=target.dataset;
    const row=rows.find(r=>r.id===choice.id);
    if(bar!==undefined){
      const g=sample(row.logs,choice).rows[Number(bar)];
      node.querySelector('[data-detail]').textContent=detailText(row,g);
      node.querySelectorAll('[data-bar]').forEach(b=>b.classList.toggle('picked',b===target));
      return;
    }
    if(streak!==undefined){
      const item=shortlist[Number(streak)];
      show({id:item.row.id,size:10,venue:'all',line:item.line,over:item.over});
      return;
    }
    if(act==='save'){
      previewTrend(e,row,choice,evaluateTrend(e,row,choice),abbreviation);
      return;
    }
    if(act==='ticket'){e.addTicket?.(row,choice);return}
    if(act==='ask'){e.askTrend?.({...choice});return}
    if(act==='reopen'){show(previous);return}
    if(Object.hasOwn(names,act)){
      if(act!==row.category){
        const options=rows.filter(r=>r.category===act&&!r.player?.flag);
        if(!options.length)options.push(...rows.filter(r=>r.category===act));
        const preferred=options.find(r=>r.side===row.side&&r.key===row.key);
        choose(preferred||options.find(r=>r.side===row.side&&!r.binary)||options[0]);
      }
    }else if(act==='remove')previous=null;
    else if(act==='pin')previous={...choice};
    else if(act==='over'||act==='under')choice.over=act==='over';
    else if(act==='size5'||act==='size10')choice.size=Number(act.slice(4));
    else if(scenario!==undefined)choice.line=Number(scenario);
    else return;
    userSelected=true;
    draw(act?'[data-act="'+act+'"]':'[data-scenario="'+scenario+'"]');
  };
  e.showTrend=show;
  return (groups,players=[])=>{
    rows=historyMarkets(e,groups,players);
    e.trendRows=rows;
    if(rows.length&&(!userSelected||!rows.some(r=>r.id===choice?.id))){
      const basic=e.sport==='soccer'?'goals':e.sport==='tennis'?'sets':'points';
      const primary=rows.find(r=>r.category==='Partido'&&r.key===basic);
      const priced=rows.find(r=>!r.binary&&!r.player?.flag&&r.logs.length>=5&&quotesFor(e,r).some(q=>!q.archive&&q.price>=1.4));
      choice=rows.some(r=>r.id===e.vipView?.id)?{...e.vipView}:initialSelection(e,priced||primary||rows[0]);
    }
    shortlist=streaks(e,rows);
    draw();e.chatUpdated?.();
  };
}
