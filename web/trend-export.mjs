import {decimal,selectionText,dateOf} from './trend-data.mjs';

const lime='#c1fa59',text='#f5f7ff',muted='#c5cde1',purple='#c7b5ff';
const number=n=>Number(n.toFixed(1)).toLocaleString('es-BO');
const colors={hit:lime,miss:'#ff666e',push:'#fadc98',missing:'#65718b'};

// The card uses the displayed, filtered sample. Portraits and third-party logos
// are deliberately omitted so the browser can export a clean canvas offline.
export function previewTrend(e,row,choice,stats,abbreviation){
  const {own,rival,quote,direct}=stats;
  if(!own.n)return;
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext('2d');
  function box(x,y,w,h,r,color){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill();
  }
  function label(value,x,y,size,color=text,max=940,weight=700,align='left'){
    ctx.fillStyle=color;ctx.textAlign=align;ctx.font=weight+' '+size+'px system-ui,sans-serif';
    ctx.fillText(String(value),x,y,max);
  }
  const bg=ctx.createRadialGradient(60,0,5,60,0,1100);
  bg.addColorStop(0,'#412669');bg.addColorStop(1,'#090e1a');
  ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
  label('Analista J.C.',58,90,60);
  label(e.league&&e.league!=='all'?e.league:'Tendencias',1022,84,30,purple,520,750,'right');
  label(e.teams.map(t=>t.name).join(' vs. '),58,160,40,text,964);
  label(dateOf(e)+' · Bolivia',58,205,28,muted);
  box(45,246,990,886,34,lime);
  box(49,250,982,878,31,'#0e1020');
  const subject=row.category==='Partido'?'Partidos de '+row.subject:row.subject;
  label(subject,90,344,54,text,660,850);
  const target=selectionText(row,choice);
  box(90,377,Math.min(670,Math.max(190,target.length*26+44)),77,14,lime);
  label(target,108,428,39,'#151f12',625,850);
  label(own.hits+'/'+own.n,997,365,85,lime,215,900,'right');
  label('CUMPLIÓ',997,417,25,text,210,800,'right');
  const rows=own.rows.slice().reverse();
  const lo=Math.min(0,choice.line,...own.known.map(g=>g.value));
  const hi=Math.max(0,choice.line,...own.known.map(g=>g.value));
  const y=v=>824-(v-lo)/(hi-lo||1)*290;
  const width=850/rows.length,zero=y(0);
  box(139,zero,850,2,0,'#78839b');
  rows.forEach((g,i)=>{
    const bar=y(g.value??0),x=139+width*i;
    const height=Math.max(4,Math.abs(zero-bar)),top=Math.min(bar,zero);
    if(g===direct)box(x+2,top-4,width-4,height+8,13,text);
    box(x+6,top,width-12,height,9,colors[g.result]);
    const v=g.result==='missing'?'—':row.binary?(g.value?'Sí':'No'):number(g.value);
    label(v,x+width/2,top-13,28,text,width-6,850,'center');
    label(abbreviation(g.rival),x+width/2,866,23,muted,width-4,750,'center');
  });
  if(!row.binary){
    const yy=y(choice.line);
    ctx.strokeStyle='#efedff';ctx.lineWidth=3;ctx.setLineDash([8,7]);
    ctx.beginPath();ctx.moveTo(138,yy);ctx.lineTo(994,yy);ctx.stroke();
    box(59,yy-22,76,44,8,'#7547bd');
    label(decimal(choice.line),97,yy+9,24,text,70,750,'center');
  }
  const second=rival.n?[rival.hits+'/'+rival.n,'Contraste rival']:[own.known[0].rival||'—','Último rival'];
  const place={all:'Todas las sedes',home:'Local',away:'Visitante'}[choice.venue];
  const cells=[[row.binary?Math.round(100*own.hits/own.n)+' %':number(own.mean),row.binary?'Frecuencia':'Promedio'],second,[own.n+' datos',place]];
  cells.forEach(([val,name],i)=>{
    const start=84+i*308;
    box(start,907,294,130,20,'#202339');
    label(val,start+22,972,46,lime,246,850);
    label(name,start+22,1011,25,muted,254);
  });
  label('Cumplió',90,1092,26,lime);
  label('Falló',248,1092,26,colors.miss);
  label('Sin dato',347,1092,26,muted);
  if(own.pushes)label('Igualó la línea',505,1092,26,colors.push);
  label('Reciente a la derecha',985,1092,23,muted,260,650,'right');
  const sources=[...new Set(own.known.map(g=>g.statsSource||g.source||'ESPN'))];
  const price=quote?(quote.archive?'Archivo · ':'')+quote.book+' · '+quote.price.toFixed(2)+' · '+new Date(quote.time).toLocaleString('es-BO',{timeZone:'America/La_Paz'})+' BOT':'Línea de estudio · sin cuota confirmada';
  label(price,60,1193,31,purple,960);
  label('Fuente · '+sources.join(', '),60,1245,26,muted,950);
  label('Frecuencia histórica de la muestra seleccionada',60,1300,28,text);
  const dialog=document.createElement('dialog');
  dialog.className='jc-download';
  dialog.setAttribute('aria-label','Tarjeta de tendencias');
  const image=new Image();
  image.alt=subject+' · '+target+' · '+own.hits+' de '+own.n;
  image.src=canvas.toDataURL('image/png');
  const link=document.createElement('a');
  link.textContent='Descargar PNG';
  link.download='Analista-JC-'+row.key+'-'+dateOf(e)+'.png';
  link.href=image.src;
  const close=document.createElement('button');
  close.type='button';
  close.textContent='Cerrar';
  close.onclick=()=>dialog.close();
  dialog.append(image,link,close);
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
}
