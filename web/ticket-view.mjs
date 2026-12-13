import {acceptsImage} from './ticket-reader.mjs';
import {day} from './model.mjs';
import {escapeText as esc,evaluateTrend} from './trend-data.mjs';
import {describe,ticketTotals,pc,fmt,signed,extraComparison} from './ticket-model.mjs';
import {matchName,priceValue} from './ticket-parse.mjs';
import {inspectTicket,chooseScan,ticketPrice} from './ticket-layout.mjs';
import {mountRegion,originStrip} from './ticket-region.mjs';

const icon=(paths,cls='')=>'<svg class="'+cls+'" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
const scan=icon('<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M2 12h20M8 8h8M8 16h5"/>');
const upload=icon('<path d="M12 16V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>');
const lock=icon('<path d="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3"/>');
const sports=[['','Automático'],['soccer','Fútbol'],['basketball','Baloncesto'],['tennis','Tenis'],['football','NFL']];
const step=n=>String(n).padStart(2,'0');
const button=(id,label,cl='')=>'<button type="button" class="'+cl+'" data-do="'+id+'">'+label+'</button>';
const field=(name,value,placeholder,extra='')=>'<input data-key="'+name+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" '+extra+'>';
const label=(txt,input,cl='')=>'<label class="'+cl+'">'+txt+input+'</label>';
const maxLegs=16;
const layout='<div class="bt-head"><div><small>'+scan+' MI BOLETO</small><h2>Sube una imagen de tu combinada o apuesta simple</h2>'+
 '<p>El lector separa las selecciones por partido y distingue las cuotas individuales de las compartidas.</p></div>'+button('clear','Borrar todo','bt-reset')+'</div>'+
 '<dialog data-area="viewer" aria-label="Captura completa"><div>'+button('close','Cerrar')+'</div><img alt="Captura completa del boleto"></dialog>'+
 '<div class="bt-drop" data-area="drop"><button data-do="zoom" type="button" hidden class="bt-zoom"><img alt="Vista previa del boleto" data-area="thumb"><span>Ampliar</span></button><div class="bt-illus">'+scan+'</div>'+
 '<div class="bt-copy"><b>Arrastra tu captura o elígela de la galería</b><p>También puedes pegar una imagen aquí. Hasta 15 MB.</p></div>'+
 '<input type="file" data-area="file" hidden accept="image/*">'+button('file',upload+' Subir imagen','bt-primary')+'</div>'+
 '<div class="bt-alt">'+button('paste','Pegar o corregir texto')+button('manual','+ Cargar selección')+'<span>'+lock+' La captura se procesa en tu dispositivo.</span></div>'+
 '<div data-area="scan-tools" class="bt-scan-tools" hidden>'+button('crop','Recortar y leer')+button('append-area','+ Leer otra zona')+button('other','Ver otra lectura')+button('undo','↶ Deshacer')+'</div>'+
 '<div data-area="raw" hidden><label>Texto del boleto<textarea maxlength="12000" rows="5" spellcheck="false" autocomplete="off" placeholder="Barcelona vs Valencia&#10;Más de 2,5 goles 1,82&#10;Cuota total 1,82"></textarea></label>'+
 '<div class="bt-flex">'+button('parse','Leer el texto','bt-primary')+'<button type="button" hidden data-do="retain">Usar filas actuales</button><span>Escribe cada partido, mercado y cuota en ese orden. Al leer se reemplazan las filas.</span></div></div>'+
 '<div data-area="statusbar"><progress hidden max="100" aria-label="Progreso del lector"></progress><p role="status" aria-live="polite"></p>'+button('cancel','Cancelar','bt-cancel')+'</div>'+
 '<section data-area="editor" hidden><div class="bt-section"><h3>Revisa tu boleto</h3><b data-area="count"></b></div>'+
 '<p>Confirma equipos, fecha en Bolivia, línea y cuota decimal. En «1X2», 1 identifica al primer equipo escrito y 2 al segundo. Verifica el orden.</p>'+
 '<div data-area="scan-summary" class="bt-scaninfo" hidden></div><details data-area="swap" class="bt-swap" hidden><summary>¿Se cruzaron dos cuotas?</summary><p>Elige las dos filas. Solo cambiarán sus cuotas.</p><div class="bt-flex"><label>Primera fila<select data-swap="a"></select></label><label>Segunda fila<select data-swap="b"></select></label>'+button('swap','Intercambiar cuotas')+'</div></details><datalist id="bt-events"></datalist><div data-area="legs"></div><div class="bt-flex bt-footer">'+button('manual','+ Añadir selección')+
 '<label>Cuota total <input inputmode="decimal" autocomplete="off" data-area="total" maxlength="12" placeholder="Automática"></label>'+button('analyse','Analizar boleto →','bt-primary')+'</div>'+
 '<div data-area="alert"></div></section><div data-area="report" tabindex="-1"></div>'+
 '<details class="bt-method"><summary>¿Cómo se calcula el valor?</summary><p>Se usan hasta diez partidos anteriores por serie y se añade un acierto y un fallo para moderar muestras pequeñas. Cuando existe una serie comparable del rival, ambas pesan igual. El escenario prudente toma la frecuencia ajustada más baja entre las series y sus últimos cinco partidos, y le resta cinco puntos porcentuales.</p>'+
 '<p>La cuota de equilibrio es 1 dividido entre la probabilidad estimada. El valor esperado se calcula multiplicando la probabilidad por la cuota decimal, restando 1 y multiplicando por 100. Con una probabilidad del 60 % y cuota 1,80, el valor sería +8 %. Es un promedio teórico por unidad, no la probabilidad de acertar ni un retorno garantizado.</p>'+
 '<p>Solo se multiplican probabilidades de partidos diferentes bajo el supuesto de independencia. Las estimaciones se basan en antecedentes, sin ajuste completo por lesiones, formaciones o contexto en vivo. No se incluyen comisiones, impuestos o bonos. Las cuotas de la captura pueden quedar desactualizadas.</p></details>'+
 '<p class="bt-note">+18 · Análisis estadístico orientativo. Ninguna selección garantiza resultados.</p>';

const needsCheck=leg=>leg.issues?.length&&!leg.verified;
function rowView(leg,i,ratio,loose,legs){
 const group=leg.bundle,first=group&&legs[i-1]?.bundle!==group;
 const members=group?legs.filter(l=>l.bundle===group):[];
 const groupTop=first?'<div class="bt-bundle"><div><small>CUOTA DEL GRUPO · '+members.length+' SELECCIONES</small><strong>'+esc(leg.event)+'</strong></div>'+
  label('Cuota conjunta',field('groupPrice',group.price,'Sin leer','inputmode="decimal" maxlength="12" autocomplete="off"'))+
  '<p>Esta cuota cubre todo el grupo y se cuenta una sola vez.</p>'+button('separate','Separar cuotas')+'</div>':'';
 const groupLabel=group?'<span class="bt-caption">Grupo · '+(members.indexOf(leg)+1)+' de '+members.length+'</span>':'';
 const pending=needsCheck(leg);
 const verdict=leg.fromScan?'<span class="bt-readtag">'+(pending?'Por revisar':leg.verified?'Confirmada':'Leída')+'</span>':'';
 const strip=leg.fromScan&&ratio?originStrip(leg.box,ratio)||button('region-row','Releer esta fila'):'';
 const concern=leg.issues?.length?'<div class="bt-concern"><p>'+esc(leg.issues.join(' '))+'</p>'+button('verify',pending?'Confirmar fila':'Volver a revisar')+'</div>':'';
 const offer=!group&&!leg.price&&loose.length?'<div class="bt-loose"><b>Asignar una cuota suelta</b>'+loose.map((v,k)=>'<button type="button" data-do="assign" data-n="'+k+'">'+esc(v)+'</button>').join('')+'</div>':'';
 const choice='<select data-key="sport">'+sports.map(([k,v])=>'<option value="'+k+'"'+(k===leg.sport?' selected':'')+'>'+v+'</option>').join('')+'</select>';
 return '<div class="bt-row'+(pending?' bt-check':'')+'" data-i="'+i+'">'+groupTop+'<div class="bt-rowtop"><b>'+step(i+1)+'</b>'+groupLabel+verdict+button('open','Usar partido abierto')+button('delete','Quitar')+'</div>'+strip+'<div class="bt-fields'+(group?' bt-shared':'')+'">'+
  label('Deporte',choice)+label('Fecha',field('date',leg.date,'','type="date" required'))+
  label('Partido',field('event',leg.event,'Equipo A vs Equipo B','list="bt-events" maxlength="180" autocomplete="off"'),'bt-wide')+
  label('Selección',group?'<textarea data-key="market" rows="2" maxlength="240" autocomplete="off">'+esc(leg.market)+'</textarea>':field('market',leg.market,'Más de 2,5 goles','maxlength="240" autocomplete="off"'),'bt-wide')+
  (group?'':label('Cuota',field('price',leg.price,'1,80','inputmode="decimal" maxlength="12" autocomplete="off"'),'bt-odds'))+
  '</div>'+offer+concern+'</div>';
}
const metric=(label,value,kind='')=>'<div class="'+kind+'"><span>'+label+'</span><b>'+value+'</b></div>';
function overall(results,total,expected,extra,omit){
 const t=ticketTotals(results,total,expected,omit),combo=results.length>1;
 const grouped=results.some(x=>x.leg.bundle);
 const calculated=grouped&&!total&&(!expected||expected===results.length)?ticketPrice(results.map(x=>x.leg)):null;
 const summary='<div class="bt-section"><h3>'+(combo?'Combinada':'Apuesta simple')+'</h3><b>'+t.available+' de '+t.n+' con estimación</b></div>';
 const display='<div class="bt-figures">'+metric(calculated?'Cuota calculada':'Cuota total',fmt(t.price??calculated))+metric('Prob. estimada',pc(t.p))+metric('Equilibrio',pc(t.implied))+metric('Valor esperado',signed(t.ev),t.ev>0?'positive':t.ev<0?'negative':'')+'</div>';
 let explanation='';
 if(t.reason)explanation='<p class="bt-warn">'+esc(t.reason)+'</p>';
 else{
  explanation='<p>La cuota de equilibrio estimada es <b>'+fmt(t.fair)+'</b>. '+(t.price?'En un escenario prudente, la probabilidad baja a '+pc(t.stress)+' y el valor esperado sería '+signed(t.stressEv)+'.':'Añade la cuota para medir el valor esperado.')+'</p>';
  if(combo)explanation+='<p>El cálculo supone partidos independientes. Cada selección adicional reduce la probabilidad de acertarlas todas.</p>';
 }
 const weak=t.without;
 const simulation=weak?'<div class="bt-test"><small>SIMULADOR</small><h4>¿Qué cambia si quitas una selección?</h4><label>Comparar el boleto sin<select data-omit>'+results.map((r,i)=>'<option value="'+i+'"'+(i===weak.index?' selected':'')+'>'+step(i+1)+' · '+esc(r.title)+' · '+esc(r.event)+'</option>').join('')+'</select></label><p>'+esc(results[weak.index].title)+(results[weak.index].ev===Math.min(...results.map(x=>x.ev))?' tiene el menor valor individual del boleto.':' queda fuera de esta simulación.')+'</p>'+
 '<div class="bt-figures">'+metric('Nueva cuota',fmt(weak.price))+metric('Prob. estimada',pc(weak.p))+metric('Nuevo valor',signed(weak.ev),weak.ev>0?'positive':'negative')+metric('Cambio de valor',signed(weak.ev-t.ev).replace(' %',' pp'))+'</div>'+
 '<p>La comparación usa el producto de las cuotas restantes. Revisa el nuevo precio antes de decidir.</p></div>':'';
 let action=t.reason?'Resuelve primero las alertas. No ampliaría el boleto hasta poder revisar todas las filas.':
 results.some(x=>x.grade==='remove')?'Revisaría primero las selecciones marcadas para quitar. Sumar otra cuota no corrige el valor negativo de una selección.':
 results.some(x=>x.grade!=='keep')?'No añadiría más selecciones mientras haya una cuota pendiente o una estimación sensible a pocos resultados.':
 'Mantendría el número de selecciones. Para considerar otra, exigiría un partido independiente, una cuota contrastable y margen positivo también en el escenario prudente.';
 if(extra&&!t.reason&&t.price&&t.p&&extra.quote.expiry>Date.now()){
  const {scored:x,quote}=extra;
  action='Si quieres comparar otra opción, en el partido abierto '+x.event+' aparece «'+x.title+'» a '+fmt(x.price)+' en '+quote.book+'. Se cumplió en '+x.own.hits+' de '+x.own.n+' registros de la serie principal. La estimación individual es '+pc(x.p)+' y el valor es '+signed(x.ev)+'. Al incluirla, la cuota teórica subiría a '+fmt(t.price*x.price)+' y la probabilidad conjunta bajaría de '+pc(t.p)+' a '+pc(t.p*x.p)+'. Comprueba si la misma casa permite combinar ambas líneas.';
 }
 return '<div class="bt-summary">'+summary+display+explanation+'</div>'+simulation+'<div class="bt-advice"><b>¿Añadir otra selección?</b><p>'+esc(action)+'</p></div>';
}
function series(own){
 if(!own?.n)return '';
 const shape={hit:'Cumplió',miss:'Falló',push:'Igualó la línea',missing:'Sin dato'};
 return '<div class="bt-history"><div>'+[...own.rows].reverse().map(g=>'<span class="'+g.result+'" title="'+esc([g.rival,g.value,shape[g.result]].filter(x=>x!=null).join(' · '))+'">'+(g.result==='hit'?'✓':g.result==='miss'?'×':g.result==='push'?'=':'–')+'</span>').join('')+'</div>'+
 '<span>'+own.hits+'/'+own.n+' · Reciente a la derecha</span></div>';
}
function verdict(result,i){
 const x=result,option=x.leg;
 const display='<div class="bt-figures">'+metric(option.bundle?'Cuota del grupo':'Cuota del boleto',fmt(option.bundle?priceValue(option.bundle.price):x.price))+metric('Prob. estimada',pc(x.p))+metric('Cuota de equilibrio',fmt(x.fair))+metric('Valor esperado',signed(x.ev),x.ev>0?'positive':x.ev<0?'negative':'')+'</div>';
 return '<article class="bt-verdict '+x.grade+'"><div class="bt-section"><small>'+step(i+1)+' · '+esc(x.event||'Falta partido')+'</small><strong>'+esc(x.decision)+'</strong></div>'+
 '<h4>'+esc(x.title||'Falta mercado')+'</h4><span class="bt-caption">'+esc(option.date)+' · '+esc(option.market)+'</span>'+display+series(x.own)+
 '<p class="bt-lead">'+esc(x.reason)+'</p>'+x.lines.map(l=>'<p>'+esc(l)+'</p>').join('')+
 (x.change?'<div class="bt-change"><b>Qué cambiaría</b><p>'+esc(x.change)+'</p></div>':'')+
 '<div class="bt-flex">'+(x.source?'<span>Historial · '+esc(x.source)+'</span>':'')+'<button type="button" data-edit="'+i+'">Revisar fila '+step(i+1)+'</button></div></article>';
}
export function attachTicket(node,getBoard,lookup){
 node.innerHTML=layout;
 const area=name=>node.querySelector('[data-area="'+name+'"]');
 const file=area('file'),img=area('thumb'),raw=node.querySelector('textarea'),rows=area('legs'),total=area('total'),report=area('report'),bar=node.querySelector('progress'),message=node.querySelector('[role=status]');
 const cancelBtn=node.querySelector('[data-do="cancel"]'),jump=document.querySelector('a[href="#boleto"]');
 let legs=[],expected=0,session,reader=false,url,comparison;
 let sourceFile,passes=[],choice=null,loose=[],notes=[],prior=null;
 const editor=mountRegion(node,(region,target)=>read(sourceFile,region,target));
 const actionBtn=name=>node.querySelector('[data-do="'+name+'"]');
 const zoom=node.querySelector('.bt-zoom'),viewer=area('viewer');
 function note(text,progress){
  bar.hidden=progress==null;bar.value=progress||0;
  message.textContent=text;cancelBtn.hidden=!session;
 }
 function busy(value){
  reader=value;
  node.querySelectorAll('[data-do]:not([data-do="clear"],[data-do="cancel"],[data-do="close"],[data-do="zoom"]),[data-key],[data-where],textarea').forEach(x=>{x.disabled=value});
  total.disabled=value;cancelBtn.hidden=!value;
 }
 function stop(){
  session?.abort();session=null;busy(false);note('');
 }
 function emptyReview(){
  report.replaceChildren();comparison=null;
  if(!session)note('');
 }
 function defaultDate(){return getBoard().currentDate||day(Date.now())}
 function entries(){
  const {events}=getBoard();
  node.querySelector('datalist').innerHTML=events.slice(0,1500).map(e=>'<option value="'+esc(matchName(e))+'"></option>').join('');
 }
 function swapMenu(){
  const box=area('swap');box.hidden=legs.length<2||legs.some(l=>l.bundle);
  if(box.hidden)return;
  const [first,second]=box.querySelectorAll('select');
  for(const [k,s] of [first,second].entries()){
   const prev=s.value;
   s.innerHTML=legs.map((l,i)=>'<option value="'+i+'">'+step(i+1)+' · '+esc(l.price||'Sin cuota')+' · '+esc(l.event||l.market||'Sin partido')+'</option>').join('');
   s.value=prev!==''&&legs[Number(prev)]?prev:String(k);
  }
 }
 function warnings(){
  const count=legs.length;
  const mismatch=expected&&expected!==count;
  const wrong=legs.some(l=>l.price&&!priceValue(l.price)||l.bundle?.price&&!priceValue(l.bundle.price))||total.value&&!priceValue(total.value);
  const rawProduct=ticketPrice(legs);
  const grouped=legs.some(l=>l.bundle);
  total.placeholder=grouped&&rawProduct&&!mismatch?fmt(rawProduct):'Automática';
  const listed=priceValue(total.value);
  const alert=mismatch?'Se indicaron '+expected+' selecciones. Revisa si falta alguna fila.':wrong?'Hay una cuota inválida. Usa el formato decimal, por ejemplo 1,80.':
   rawProduct&&listed&&Math.abs(listed-rawProduct)>Math.max(.02,rawProduct*.015)?'El producto de las cuotas ('+fmt(rawProduct)+') difiere de la cuota total. Revisa los decimales.':'';
  area('alert').innerHTML=alert?'<p class="bt-warn">'+alert+'</p>'+(mismatch?button('confirm','Confirmo que el boleto tiene '+count+' selecciones'):''):grouped&&rawProduct&&!listed?'<p class="bt-quoted">Cuota calculada <b>'+fmt(rawProduct)+'</b> · Cada grupo se cuenta una vez. Comprueba el total en la casa.</p>':'';
 }
 function backup(){
  prior=structuredClone({legs,expected,total:total.value,raw:raw.value,choice,loose,notes,passes});
 }
 function restore(){
  if(!prior)return;
  ({legs,expected,choice,loose,notes,passes}=prior);total.value=prior.total;raw.value=prior.raw;
  prior=null;raw.dataset.edited='';actionBtn('retain').hidden=true;emptyReview();render();note('Recuperé la lectura anterior.');
 }
 function render(){
  area('editor').hidden=!legs.length;
  node.querySelector('.bt-reset').hidden=!(legs.length||url||prior||!area('raw').hidden);
  const events=new Set(legs.map(l=>l.event).filter(Boolean)).size;
  area('count').textContent=legs.some(l=>l.bundle)?events+(events===1?' partido':' partidos')+' · '+legs.length+' selecciones':legs.length===1?'Simple':'Combinada · '+legs.length;
  jump.innerHTML=scan+' Mi boleto'+(legs.length?' ('+legs.length+')':'');
  area('scan-tools').hidden=!url&&!prior;
  actionBtn('crop').hidden=!url;
  actionBtn('append-area').hidden=!url||!legs.length;
  actionBtn('other').hidden=!passes.length||passes.length<2||!choice;
  actionBtn('undo').hidden=!prior;
  if(choice&&passes.length>1)actionBtn('other').textContent='Cambiar lectura · '+(choice.index+1)+'/'+passes.length;
  const summary=area('scan-summary'),pending=legs.filter(needsCheck).length;
  summary.hidden=!choice&&!notes.length&&!pending;
  summary.innerHTML=(choice?'<div class="bt-section"><b>'+(pending?pending+' por revisar':'Lectura completada')+'</b><label>Ubicación del partido<select data-where aria-label="Ubicación del partido">'+
     [['auto','Automática'],['top','Encima del mercado'],['bottom','Debajo del mercado']].map(([v,label])=>'<option value="'+v+'" '+(choice.order===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div>':'')+
   (choice&&passes[choice.index]?.label?'<p>Método seleccionado · '+esc(passes[choice.index].label)+'</p>':'')+notes.map(text=>'<p>'+esc(text)+'</p>').join('')+(pending?'<p>Compara las filas marcadas con la imagen. Se omiten del cálculo hasta que las confirmes.</p>':'');
  const ratio=url&&img.naturalHeight?img.naturalWidth/img.naturalHeight:0;
  rows.innerHTML=legs.map((leg,i)=>rowView(leg,i,ratio,loose,legs)).join('');
  if(url)for(const image of rows.querySelectorAll('.bt-snippet img'))image.src=url;
  entries();warnings();swapMenu();
 }
 function reset(){
  stop();area('swap').open=false;sourceFile=null;passes=[];choice=null;loose=[];notes=[];prior=null;editor.reset();legs=[];expected=0;raw.value='';raw.dataset.edited='';node.querySelector('[data-do="retain"]').hidden=true;file.value='';total.value='';area('raw').hidden=true;
  if(url)URL.revokeObjectURL(url);
  url=null;img.removeAttribute('src');zoom.hidden=true;viewer.querySelector('img').removeAttribute('src');if(viewer.open)viewer.close();
  emptyReview();render();
 }
 function separateGroup(leg){
  const group=leg?.bundle;
  if(!group)return;
  for(const l of legs)if(l.bundle===group){
   delete l.bundle;l.verified=false;
   l.issues=['La cuota de grupo se retiró. Comprueba esta selección y su precio individual.'];
  }
  total.value='';
 }
 function applyReading(parsed,target=-1,scanChoice=null,sourcePasses=[]){
  const isRow=target!==-1;
  if(!parsed?.legs.length||parsed.legs.length>maxLegs||isRow&&parsed.legs.length!==1){
   if(!isRow&&!legs.length&&parsed?.source)raw.value=parsed.source.text;
   if(!isRow)area('raw').hidden=false;
   note(isRow?'Marca un solo partido con su mercado y su cuota. Conservé las filas anteriores.':
    !parsed?.legs.length?'No pude separar los partidos. Prueba con «Recortar y leer» o pega el texto.':'Detecté más de '+maxLegs+' filas. Recorta un grupo más pequeño.');
   return;
  }
  if(target===-2&&legs.length>=maxLegs){note('El boleto ya tiene '+maxLegs+' selecciones.');return}
  if(isRow&&(!parsed.legs[0].event||!parsed.legs[0].market)){
   note('El recorte debe incluir los dos rivales y la selección. Conservé el boleto.');return;
  }
  if(legs.length)backup();
  emptyReview();
  const fresh=parsed.legs.map(x=>({...x,market:x.market.slice(0,240),event:x.event.slice(0,180),
   date:x.date||defaultDate(),sport:'',fromScan:!!scanChoice,verified:false}));
  if(isRow){
   const l=fresh[0];
   if(target===-2)legs.push(l);
   else{
    separateGroup(legs[target]);
    if(!parsed.legs[0].date)l.date=legs[target].date;
    l.sport=legs[target].sport;legs[target]=l;
   }
   choice=null;passes=[];loose=[...loose,...parsed.unassigned];
   notes=loose.length?['Quedan cuotas sin asignar. Elige una en la fila correspondiente.']:[];
   raw.value=legs.map(l=>l.event+'\n'+l.market+(l.price?' @ '+l.price:'')).join('\n\n')+(total.value?'\nCuota total '+total.value:'');
  }else{
   choice=scanChoice;passes=sourcePasses;
   expected=parsed.expected;legs=fresh;loose=parsed.unassigned;notes=parsed.notes;
   total.value=parsed.total;
   if(parsed.source)raw.value=parsed.source.text;
  }
  raw.dataset.edited='';actionBtn('retain').hidden=true;
  render();
  const pending=legs.filter(needsCheck).length;
  note((isRow?'Se leyó la zona elegida. ':'')+'Encontré '+legs.length+(legs.length===1?' selección.':' selecciones.')+
   (pending?' Hay '+pending+' por revisar.':' Comprueba los campos antes de analizar.'));
  if(isRow)rows.children[target===-2?legs.length-1:target]?.scrollIntoView({block:'center'});
 }
 function parse(){
  if(!raw.value.trim()){note('Pega el texto antes de reemplazar las filas.');return}
  applyReading(inspectTicket(raw.value,defaultDate(),'auto',getBoard().events));
 }
 function pickReading(list,order='auto',index=-1,target=-1){
  const proposal=chooseScan(index<0?list:[list[index]],defaultDate(),order,getBoard().events);
  if(index>=0&&proposal)for(const leg of proposal.legs)leg.issues.push('Comprueba los datos de esta lectura alternativa.');
  applyReading(proposal,target,{order,index:list.indexOf(proposal?.source)},list);
 }
 async function read(input,region,target=-1){
  if(!input||reader)return;
  if(!acceptsImage(input)){note('Selecciona una imagen PNG, JPG o WebP de hasta 15 MB.');return}
  if(!region){
   reset();sourceFile=input;
   url=URL.createObjectURL(input);img.src=url;zoom.hidden=false;
   render();
  }
  const task=session=new AbortController();
  busy(true);note('Iniciando el lector…',2);
  try{
   const {scanTicket}=await import('./ticket-reader.mjs');
   const list=await scanTicket(input,task.signal,(msg,p)=>{if(task===session)note(msg,p)},region);
   if(task!==session)return;
   pickReading(list,'auto',-1,target);
  }catch(err){
   if(task!==session)return;
   if(!legs.length)area('raw').hidden=false;
   note((err.message?.startsWith('No ')||err.message?.startsWith('Recorta')?err.message:'No pude leer la captura.')+(legs.length?' Conservé el boleto anterior.':' Puedes pegar el texto o añadir una selección.'));
  }finally{if(task===session){session=null;busy(false)}}
 }
 async function analyse(){
  if(!legs.length||reader)return;
  if(raw.dataset.edited==='true'){node.querySelector('[data-do="retain"]').hidden=false;note('Cambiaste el texto de la captura. Pulsa «Leer el texto» para actualizar las filas o «Usar filas actuales» para conservarlas.');area('raw').hidden=false;raw.focus();return}
  if(legs.every(needsCheck)){
   note('Confirma las filas marcadas después de revisar los datos de la captura.');
   const first=node.querySelector('[data-do="verify"]');first?.focus();return;
  }
  if(legs.some(l=>!l.date)){note('Completa la fecha de cada partido.');return}
  const task=session=new AbortController();
  const active=()=>task===session;
  busy(true);report.replaceChildren();
  try{
   const results=await lookup(legs.map(l=>({...l,pending:!!needsCheck(l)})),(text,p)=>{if(active())note(text,p)},active);
   if(!active())return;
   const extra=extraComparison(results,getBoard().selected);
   comparison={results,extra};
   report.innerHTML='<div data-overall>'+overall(results,total.value.trim(),expected,extra)+'</div>'+results.map(verdict).join('')+
     '<div class="bt-flex bt-end">'+button('editall','Volver al boleto')+button('copy','Copiar análisis')+'<span role="status"></span></div>';
   note('Análisis terminado. Revisa la evidencia de cada selección.');
   report.focus({preventScroll:true});report.scrollIntoView({block:'start'});
  }catch{if(active())note('No se pudo completar el análisis. Revisa las selecciones e inténtalo de nuevo.')}
  finally{if(active()){session=null;busy(false)}}
 }
 function openRow(i){rows.children[i]?.querySelector('[data-key="market"]')?.focus()}
 function add(leg){
  if(reader)return;
  if(legs.length>=maxLegs){note('Se admiten hasta '+maxLegs+' selecciones por boleto.');return}
  if(legs.length)backup();
  emptyReview();choice=null;passes=[];total.value='';legs.push(leg);render();
  node.scrollIntoView({block:'start'});openRow(legs.length-1);
 }
 file.onchange=()=>read(file.files?.[0]);
 node.addEventListener('input',ev=>{
  const name=ev.target.dataset.key;
  if(name){
   const leg=legs[Number(ev.target.closest('[data-i]').dataset.i)];
   if(name==='groupPrice'){
    leg.bundle.price=ev.target.value;
    emptyReview();warnings();return;
   }
   leg[name]=ev.target.value;
   if(leg.bundle&&['sport','date','event'].includes(name)){
    legs.forEach((other,j)=>{
     if(other===leg||other.bundle!==leg.bundle)return;
     other[name]=leg[name];other.verified=false;
     rows.children[j].querySelector('[data-key="'+name+'"]').value=leg[name];
     if(needsCheck(other)){
      rows.children[j].classList.add('bt-check');
      rows.children[j].querySelector('[data-do="verify"]').textContent='Confirmar fila';
      const tag=rows.children[j].querySelector('.bt-readtag');if(tag)tag.textContent='Por revisar';
     }
    });
    if(name==='event')rows.children[legs.findIndex(x=>x.bundle===leg.bundle)].querySelector('.bt-bundle strong').textContent=leg.event;
   }
   if(leg.issues?.length&&leg.verified){
    leg.verified=false;
    const row=ev.target.closest('[data-i]');row.classList.add('bt-check');
    row.querySelector('[data-do="verify"]').textContent='Confirmar fila';
    if(row.querySelector('.bt-readtag'))row.querySelector('.bt-readtag').textContent='Por revisar';
   }
   if(name!=='price')delete leg.link;
   emptyReview();warnings();swapMenu();
  }else if(ev.target===total){emptyReview();warnings()}
  else if(ev.target===raw){raw.dataset.edited=raw.value.trim()?'true':'';node.querySelector('[data-do="retain"]').hidden=!legs.length||!raw.dataset.edited;emptyReview();note('Pulsa «Leer el texto» para actualizar las filas.')}
 });
 rows.addEventListener('focusin',ev=>{if(ev.target.dataset.key==='event')entries()});
 node.addEventListener('click',async ev=>{
  const btn=ev.target.closest('button');if(!btn)return;
  const action=btn.dataset.do,i=Number(btn.closest('[data-i]')?.dataset.i);
  if(btn.dataset.edit!=null)return openRow(Number(btn.dataset.edit));
  if(action==='file'){file.value='';file.click()}
  if(action==='undo')return restore();
  if(action==='separate'){
   backup();emptyReview();separateGroup(legs[i]);render();note('Puedes escribir una cuota por selección o deshacer el cambio.');return;
  }
  if(action==='swap'){
   if(legs.some(l=>l.bundle))return;
   const [a,b]=[...area('swap').querySelectorAll('select')].map(s=>Number(s.value));
   if(a===b||legs[a].price===legs[b].price){note('Elige dos filas con cuotas diferentes.');return}
   backup();emptyReview();
   [legs[a].price,legs[b].price]=[legs[b].price,legs[a].price];
   for(const idx of [a,b]){
    const l=legs[idx];
    l.verified=false;
    l.issues=(l.issues||[]).filter(x=>!x.includes('Falta una cuota'));
    if(!l.price)l.issues.push('Falta una cuota clara. Puedes revisar la estadística sin precio.');
   }
   render();note('Intercambié las cuotas de las filas '+step(a+1)+' y '+step(b+1)+'. Comprueba ambos precios.');return;
  }
  if(action==='crop')return editor.open(url,-1);
  if(action==='append-area')return editor.open(url,-2);
  if(action==='region-row')return editor.open(url,i,legs[i].box);
  if(action==='other')return pickReading(passes,choice.order,(choice.index+1)%passes.length);
  if(action==='verify'){
   const leg=legs[i];
   if(!leg.verified&&(!leg.market.trim()||!leg.event.trim()||leg.price&&!priceValue(leg.price))){
    note('Completa el partido y el mercado. La cuota puede quedar en blanco.');
    rows.children[i].querySelector('[data-key="'+(!leg.event.trim()?'event':!leg.market.trim()?'market':'price')+'"]')?.focus();return;
   }
   leg.verified=!leg.verified;emptyReview();render();rows.children[i]?.querySelector('[data-do="verify"]')?.focus({preventScroll:true});
   return;
  }
  if(action==='assign'){
   backup();legs[i].price=loose.splice(Number(btn.dataset.n),1)[0];legs[i].verified=false;
   legs[i].issues=['Verifica que esta cuota pertenezca al mercado de la fila.'];
   if(!loose.length)notes=notes.filter(n=>!n.includes('cuotas'));
   emptyReview();render();return;
  }
  if(action==='clear')reset();
  if(action==='zoom'&&url){viewer.querySelector('img').src=url;viewer.showModal()}
  if(action==='close')viewer.close();
  if(action==='cancel'){stop();note('Operación cancelada.')}
  if(action==='paste'){const el=area('raw');el.hidden=!el.hidden;node.querySelector('.bt-reset').hidden=false;if(!el.hidden)raw.focus()}
  if(action==='parse')parse();
  if(action==='retain'){raw.dataset.edited='';btn.hidden=true;area('raw').hidden=true;note('Se conservaron las filas actuales.')}
  if(action==='manual'){add({event:'',market:'',price:'',date:defaultDate(),sport:''});if(raw.dataset.edited)node.querySelector('[data-do="retain"]').hidden=false}
  if(action==='open'){
   const e=getBoard().selected;
   if(!e){note('Abre un partido en la cartelera o escribe los dos rivales.');return}
   backup();emptyReview();separateGroup(legs[i]);delete legs[i].link;legs[i].verified=false;
   Object.assign(legs[i],{event:matchName(e),date:day(e.date),sport:e.sport});
   render();openRow(i);
  }
  if(action==='delete'){backup();separateGroup(legs[i]);legs.splice(i,1);emptyReview();choice=null;passes=[];total.value='';render()}
  if(action==='confirm'){expected=legs.length;emptyReview();warnings()}
  if(action==='analyse')analyse();
  if(action==='editall')area('editor').scrollIntoView({block:'start'});
  if(action==='copy'){
   const status=report.querySelector('.bt-end span');
   const text=Array.from(report.children).slice(0,-1).map(x=>x.innerText.replace(/Revisar fila \d+/g,'')).join('\n\n');
   try{await navigator.clipboard.writeText('Analista J.C. · Mi boleto\n'+text+'\nEstimaciones históricas sin garantía de resultados.');status.textContent='Análisis copiado.'}
   catch{status.textContent='Selecciona el informe para copiarlo.'}
  }
 });
 node.addEventListener('change',ev=>{
  if(ev.target.matches('[data-where]')&&passes.length)pickReading(passes,ev.target.value);
 });
 report.addEventListener('change',ev=>{
  if(!ev.target.matches('[data-omit]')||!comparison)return;
  const {results,extra}=comparison;
  report.querySelector('[data-overall]').innerHTML=overall(results,total.value.trim(),expected,extra,Number(ev.target.value));
  report.querySelector('[data-omit]')?.focus({preventScroll:true});
 });
 const drop=area('drop');
 drop.ondragover=ev=>{ev.preventDefault();drop.classList.add('hover')};
 drop.ondragleave=()=>drop.classList.remove('hover');
 drop.ondrop=ev=>{ev.preventDefault();drop.classList.remove('hover');read(ev.dataTransfer.files[0])};
 document.addEventListener('paste',ev=>{
  if(!ev.clipboardData?.files.length||ev.target.closest('input:not([data-key]),textarea')&&!node.contains(ev.target))return;
  if(!node.contains(ev.target)&&location.hash!=='#boleto')return;
  ev.preventDefault();read(ev.clipboardData.files[0]);node.scrollIntoView({block:'start'});
 });
 jump.onclick=()=>{node.focus({preventScroll:true});node.scrollIntoView({block:'start'})};
 reset();
 return (e,row,q)=>{
  const offer=evaluateTrend(e,row,q).offers.find(o=>o.line===q.line&&o.over===q.over&&!o.archive);
  add({event:matchName(e),sport:e.sport,date:day(e.date),market:describe(row,q),price:offer?offer.price.toFixed(2):'',link:{id:row.id,line:q.line,over:q.over}});
  if(legs.length===maxLegs&&message.textContent.startsWith('Se admiten'))return;
  note(reader?'Espera a que termine la lectura actual.':offer?'Línea y cuota incorporadas desde '+offer.book+'. Confirma el precio.':'Añadí la línea de la gráfica. Falta una cuota reciente para valorar el precio.');
 };
}
