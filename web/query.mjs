const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>Number(x).toLocaleString('es-BO',{maximumFractionDigits:2});
const specs=[
 ['target','remates a puerta',/\b(?:remates?|tiros?|disparos?) (?:a (?:la )?(?:puerta|porteria)|al arco)\b/],
 ['shots','remates totales',/\b(?:remates?|tiros?|disparos?)(?: totales?)?\b/],
 ['corners','córners',/\b(?:corners?|saques? de esquina)\b/],
 ['yellow','tarjetas amarillas',/\b(?:tarjetas? )?amarillas?\b/],['red','tarjetas rojas',/\b(?:tarjetas? )?rojas?\b/],
 ['offsides','fueras de juego',/\b(?:fueras? de juego|offsides?)\b/],['fouls','faltas',/\bfaltas?\b/],
 ['goals','goles',/\b(?:goles|gol)\b/],['points','puntos',/\bpuntos?\b/]
];
function near(a,b){
 if(a===b)return true;if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,errors=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++errors>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++}
 return errors+a.length-i+b.length-j<=1;
}
export function parseMarket(raw,e){
 raw=raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\b(?:rematess?|rematez|ramates?|remtes?)\b/g,'remates').replace(/\b(?:a puerta|al arco|a porteria|al marco)\b/g,'a puerta').replace(/\b(?:corner|cornes|corners|tiros? de esquina)\b/g,'corners').replace(/\bpts\b/g,'puntos');
 const words=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez'];
 raw=raw.replace(/\b(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/g,w=>String(words.indexOf(w))).replace(/(\d+)\s+y\s+medi[oa]/g,'$1.5');
 const money=raw.match(/(?:\bcuota\s*[:=]?|@)\s*(\d+(?:[.,]\d+)?)/i),stripped=money?raw.replace(money[0],''):raw,text=clean(stripped);
 const pick=specs.find(s=>s[2].test(text));
 if(!pick||((e.sport==='soccer')===(pick[0]==='points')))throw Error('Entendí tu pregunta parcialmente. Añade el mercado que te interesa, por ejemplo «tiros a puerta», «goles» o «puntos».');
 const indices=e.teams.map((t,i)=>{const names=[clean(t.name),clean(t.short),...clean(t.name).split(' ').filter(w=>w.length>=4&&!['city','united','real','club','athletic','sporting'].includes(w))];return names.some(w=>w&&((' '+text+' ').includes(' '+w+' ')||text.split(' ').some(word=>near(word,w))))?i:-1}).filter(i=>i>=0);
 let side=indices.length===1?indices[0]:-1;
 const residue=text.replace(pick[2],' ').replace(/\b(\d+|sera|crees|que|se|si|cumplira|cumple|puede|hacer|haga|habra|habran|tendra|llega|llegara|a|los|las|un|unos|una|unas|por|favor|quiero|saber|me|analiza|analizame|hoy|cuantos|cuantas|como|ves|supera|superara|mas|menos|de|del|over|under|equipo|total|totales|partido|en|el|la|o|al|minimo|maximo)\b/g,' ').trim();
 if(side<0&&!indices.length&&residue&&!/\bpartido\b/.test(text))throw Error('¿De qué equipo hablas? Escribe parte de su nombre o añade «del partido» para sumar los dos equipos.');
 const nums=stripped.replace(/\b(?:ultimos?|ultimas?)\s+\d+\s+(?:partidos|juegos)\b/g,'').match(/\d+(?:[.,]\d+)?/g)||[];
 if(nums.length>1)throw Error('Encontré dos cifras. Si una es el precio, escribe «cuota» antes de ella.');
 let line=nums.length?Number(nums[0].replace(',','.')):({goals:2.5,target:side<0?7.5:3.5,shots:side<0?21.5:9.5,corners:side<0?8.5:3.5,yellow:side<0?3.5:1.5,red:.5,offsides:1.5,fouls:side<0?21.5:10.5,points:e.sport==='football'?(side<0?43.5:20.5):(side<0?219.5:109.5)})[pick[0]];
 const under=/\b(menos|under|maximo)\b/.test(text)||stripped.includes('<');
 if(Number.isInteger(line)){const strict=/\b(?:mas de|menos de|supera|superara|over|under)\b/.test(text)||/[<>]/.test(stripped);line+=under?(strict?-.5:.5):(strict?.5:-.5)}
 if(line<0||line%1!==.5)throw Error('La línea debe representar un número de goles, puntos o acciones. Prueba «al menos 8» o «más de 7,5».');
 if(money&&Number(money[1].replace(',','.'))<=1)throw Error('La cuota decimal debe ser mayor que 1.');
 if(/\b(?:menos|under)\b/.test(text)&&/\b(?:mas|over)\b/.test(text))throw Error('Elige «más de» o «menos de».');
 return {key:pick[0],label:pick[1],side,line,suggested:!nums.length,over:!under,price:money?Number(money[1].replace(',','.')):null};
}
function read(g,key,mode){
 if(['goals','points'].includes(key))return mode==='total'?g.a+g.b:mode==='own'?g.a:g.b;
 const total=g.totals?.[key],own=g.forTeam?.[key];
 return mode==='total'?total:mode==='own'?own:Number.isFinite(own)&&Number.isFinite(total)&&total>=own?total-own:null;
}
export function describe(q,groups){
 const passes=v=>q.over?v>q.line:v<q.line;
 return [0,1].map(i=>{
  const side=q.side<0?i:i===0?q.side:1-q.side,mode=q.side<0?'total':i===0?'own':'allowed';
  const logs=groups[side].slice(0,10).map(g=>({...g,value:read(g,q.key,mode)}));
  const known=logs.filter(g=>Number.isFinite(g.value)),hits=gs=>gs.filter(g=>passes(g.value)).length,n=known.length;
  return {side,mode,logs:known,n,h:hits(known),recent:logs.slice(0,5).filter(g=>Number.isFinite(g.value)),hits,mean:n?known.reduce((s,g)=>s+g.value,0)/n:null,passes};
 });
}
export function observed(e,q){
 if(e.state!=='post')return null;
 const keys={target:'shotsOnTarget',shots:'totalShots',yellow:'yellowCards',red:'redCards',fouls:'foulsCommitted',offsides:'offsides',corners:'wonCorners'};
 if(e.sport==='soccer'&&/pen|extra|aet/i.test(e.detail||''))return null;
 const sides=q.side<0?[0,1]:[q.side];
 const values=sides.map(i=>{const stat=e.queryBox?.[i]?.find(x=>x.name===keys[q.key]);const raw=['points','goals'].includes(q.key)?e.teams[i].score:stat?.displayValue??stat?.value;return /^\d+$/.test(String(raw))?Number(raw):null});
 return values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0):null;
}
export function queryReport(e,q,groups,b){
 const data=describe(q,groups),[a,r]=data,pre=e.state==='pre'&&Date.parse(e.date)>Date.now();
 const name=d=>esc(e.teams[d.side].name),line=(q.over?'Más de ':'Menos de ')+fmt(q.line)+' '+q.label,title=line+' · '+(q.side<0?'total del partido':esc(e.teams[q.side].name));
 const enough=data.every(d=>d.n===10),strong=enough&&data.every(d=>d.h>=8);
 let verdict=strong?'Sí tiene respaldo en ambos historiales':!enough?'Evidencia incompleta':a.h>=8?'Sí en el historial principal; el rival ofrece menos respaldo':'No alcanza tu criterio de 8/10 en el historial principal';
 const output=['<h4>'+title+'</h4><b>'+verdict+'</b><p>Se cumple con '+(q.over?'al menos '+Math.ceil(q.line):'como máximo '+Math.floor(q.line))+' '+q.label+'. '+(pre?'El resultado del encuentro sigue abierto.':'Esta lectura describe antecedentes previos al encuentro.')+'</p>'];
 if(q.suggested)output.unshift('<p>Línea sugerida para esta consulta. Puedes escribir otra cifra para compararla.</p>');
 const actual=observed(e,q);
 if(actual!=null)output.unshift('<p><b>Resultado final: '+(a.passes(actual)?'sí se cumplió':'no se cumplió')+'.</b> La ficha de ESPN registra '+actual+' '+q.label+' para esta selección.</p>');
 for(const d of data){
  const who=name(d),what=d.mode==='allowed'?'sus adversarios registraron':d.mode==='own'?'el equipo registró':'ambos equipos sumaron';
  if(!d.n){output.push('<p><b>'+who+'.</b> Sin registros verificables para esta métrica en los diez partidos previos.</p>');continue}
  output.push('<p><b>'+who+' · '+d.h+'/'+d.n+'.</b> En sus encuentros, '+what+' una media de '+fmt(d.mean)+' '+q.label+'. En los cinco partidos más recientes hubo datos en '+d.recent.length+' y la línea se cumplió en '+d.hits(d.recent)+'.</p>');
  const venue=d.logs.filter(g=>!g.neutral&&g.home===(d.side===0));
  if(!e.neutral&&venue.length)output.push('<p>En condición de '+(d.side===0?'local':'visitante')+', '+who+' aporta '+venue.length+' antecedentes comparables y la selección se cumple en '+d.hits(venue)+'.</p>');
 }
 if(a.n&&r.n)output.push('<p><b>Lectura del cruce.</b> '+(strong?'Las dos muestras alcanzan el mínimo histórico de ocho aciertos.':enough?'La línea falla el filtro de ocho aciertos en al menos una de las dos muestras.':'Los datos faltantes impiden evaluar el criterio completo de 8/10.')+' '+(q.side<0?'Las dos columnas describen totales de encuentros anteriores.':'La primera muestra mide la producción del equipo elegido y la segunda cuánto permitió su rival.')+' Pueden compartir encuentros, por lo que sus aciertos se interpretan por separado.</p>');
 if(b){const injuries=(b.injuries||[]).slice(0,3).map(x=>esc(x.name)+' ('+esc(x.team)+', '+esc(x.status)+')');
 const ref=e.assignment?.ref||b.refs?.join(', ')||e.previewInfo?.ref;
 const facts=[ref?'Arbitraje: '+esc(ref):'',injuries.length?'Bajas o dudas reportadas: '+injuries.join(', '):'',b.sky?'Pronóstico: '+esc(b.sky.temp)+' °C y viento de '+esc(b.sky.wind)+' km/h':'',...(b.teams||[]).filter(t=>t.starters?.length).map(t=>esc(t.name)+' tiene '+t.starters.length+' titulares publicados')].filter(Boolean);
 if(facts.length)output.push('<p><b>Contexto publicado.</b> '+facts.join('. ')+'. Su efecto sobre esta línea no está cuantificado.</p>')}
 if(q.price)output.push('<p><b>Tu cuota '+fmt(q.price)+'.</b> Exige acertar más del '+fmt(100/q.price)+' % para tener expectativa positiva. Esa es la probabilidad mínima que necesitas; la frecuencia de diez encuentros por sí sola no la garantiza.</p>');
 output.push('<details><summary>Revisar rivales y registros de las dos muestras</summary>'+data.map(d=>'<b>'+name(d)+'</b>'+d.logs.map(g=>'<div class="logrow"><time>'+esc(g.date.slice(0,10))+'</time><span>'+esc(g.rival)+'</span><b>'+g.value+' · '+(d.passes(g.value)?'Cumplió':'Falló')+'</b></div>').join('')).join('')+'</details>');return output.join('');
}
export function attachQuery(e,node,context){
 const example=e.teams[0].name+' '+(e.sport==='soccer'?'remates a puerta 7,5':'puntos '+(e.sport==='football'?'20,5':'109,5'));
 node.innerHTML='<details><summary>Buscar y analizar una línea</summary><form><label>Equipo o partido, mercado y línea<input required maxlength="400" placeholder="'+esc(example)+'"></label><p>Ejemplo: '+esc(example)+'. Se interpreta «más de» salvo que escribas «menos de».</p><button>Analizar mi línea</button></form><div data-response aria-live="polite"></div></details>';
 let groups=null,submitted='';const form=node.querySelector('form'),answer=node.querySelector('[data-response]');
 function render(){if(!submitted)return;try{const q=parseMarket(submitted,e);answer.innerHTML=groups?queryReport(e,q,groups,context()):'<p>Recopilando los historiales de ambos equipos…</p>'}catch(error){answer.textContent=error.message}}
 form.onsubmit=ev=>{ev.preventDefault();submitted=form.querySelector('input').value.trim();render()};
 const update=g=>{if(g)groups=g;render()};
 update.search=text=>{node.querySelector('details').open=true;form.querySelector('input').value=text;submitted=text;render();node.scrollIntoView({block:'start',behavior:'smooth'})};
 return update;
}
