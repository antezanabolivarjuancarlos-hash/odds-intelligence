// Compare production with what the opponent allowed in its own recent matches.
export function forecasts(e,groups){
 if(!['soccer','basketball','football'].includes(e.sport)||e.state!=='pre')return [];
 const [home,away]=groups.map(g=>g.slice(0,10)),rows=[];
 const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function assess(key,label,a,b,thresholds,sides){
  a=a.filter(Number.isFinite);b=b.filter(Number.isFinite);
  if(Math.min(a.length,b.length)<4)return;
  const center=(avg(a)+avg(b))/2;
  const line=thresholds?.reduce((x,y)=>Math.abs(y-center)<Math.abs(x-center)?y:x)??Math.max(.5,Math.floor(center)+.5);
  for(const over of [true,false]){
   const hits=v=>v.filter(x=>over?x>line:x<line).length;
   const h=hits(a),v=hits(b),score=Math.min(h/a.length,v/b.length);
   const pooled=(h+v)/(a.length+b.length);
   if(score<.35||pooled<.55)continue;
   rows.push({key,title:label+' · '+(sides?sides[over?0:1]:(over?'más':'menos')+' de '+line),score:score*.7+pooled*.3,why:e.teams[0].short+' aporta '+h+'/'+a.length+' registros de ese lado de la línea y '+e.teams[1].short+' aporta '+v+'/'+b.length+'. Promedios respectivos '+avg(a).toFixed(1)+' y '+avg(b).toFixed(1)+'.'});
  }
 }
 const soccer=e.sport==='soccer',unit=soccer?'goles':'puntos',lines=soccer?[.5,1.5,2.5,3.5]:null;
 assess('total','Total de '+unit,home.map(x=>x.a+x.b),away.map(x=>x.a+x.b),lines);
 for(const [i,t] of e.teams.entries())assess('team'+i,t.short+' · '+unit+' a favor frente a los recibidos por el rival',home.map(x=>i?x.b:x.a),away.map(x=>i?x.a:x.b),lines);
 if(soccer){
  assess('both','Ambos equipos marcan',home.map(x=>Number(x.a>0&&x.b>0)),away.map(x=>Number(x.a>0&&x.b>0)),[.5],['sí','no']);
  assess('result','Resultado',home.map(x=>Number(x.a>=x.b)),away.map(x=>Number(x.b>=x.a)),[.5],[e.teams[0].short+' gana o empata',e.teams[1].short+' gana']);
 }else{
  assess('margin','Margen a favor de '+e.teams[0].short,home.map(x=>x.a-x.b),away.map(x=>x.b-x.a),Array.from({length:61},(_,i)=>i-30.5));
 }
 if(soccer)for(const [k,label] of Object.entries({corners:'Córners totales',target:'Remates a puerta totales',shots:'Remates totales',yellow:'Amarillas totales',offsides:'Fueras de juego totales'}))
  assess(k,label,home.map(x=>x.totals?.[k]),away.map(x=>x.totals?.[k]));
 return rows.sort((a,b)=>b.score-a.score).slice(0,5);
}
