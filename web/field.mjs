import {csvRows} from './pricefiles.mjs';

const national=new Set(['fifa.world','fifa.friendly','fifa.wcq.ply','uefa.nations','uefa.euro','uefa.euroq','conmebol.america','concacaf.nations.league','concacaf.gold','caf.nations','afc.cup']);
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function feed(e){
 if(e.sport==='football'&&e.slug==='nfl')return 'nfl';
 if(e.sport==='soccer'&&(national.has(e.slug)||e.slug.startsWith('fifa.worldq.')))return 'international';
 return null;
}
const nflAliases={WSH:'WAS',LAR:'LA',JAC:'JAX'};
function token(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()}
const mem=new Map();
async function read(kind,year){
 const key=kind+'/'+year;let item=mem.get(key);
 if(!item||Date.now()-item.at>600000){
  const load=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(14000)});if(!r.ok)throw Error();return r.json()};
  const data=load('/api/source/records/'+key).catch(err=>{if(kind==='nfl')return load('nfl-season.json');throw err}).then(payload=>csvRows(payload.csv).map(row=>({...row,asOf:payload.asOf}))).catch(err=>{mem.delete(key);throw err});
  item={at:Date.now(),data};mem.set(key,item);
 }
 return item.data;
}
export function archiveRows(e,rows,kind){
 const nfl=kind==='nfl',names=e.teams.map(t=>nfl?(nflAliases[t.short]||t.short):t.name);
 const date=nfl?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date(e.date)):e.date.slice(0,10);
 return names.map(t=>rows.flatMap(r=>{
  const day=nfl?r.gameday:r.date,home=token(t)===token(r.home_team),away=token(t)===token(r.away_team);
  if(!day||day>=date||(!home&&!away)||![r.home_score,r.away_score].every(x=>/^\d+$/.test(x))||(nfl&&!['REG','WC','DIV','CON','SB'].includes(r.game_type)))return [];
  return [{id:nfl?r.espn:undefined,source:nfl?'nflverse'+(r.asOf?' · archivo '+r.asOf:''):'International Football Results',date:day,home,rival:home?r.away_team:r.home_team,a:Number(home?r.home_score:r.away_score),b:Number(home?r.away_score:r.home_score),neutral:r.neutral==='TRUE'||r.location==='Neutral',event:nfl?'NFL · '+r.game_type:r.tournament}];
 }).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10));
}
export async function nflHistory(e){
 const rows=await read('nfl',Number(e.date.slice(0,4)));
 return archiveRows(e,rows,'nfl');
}
export async function showRecords(e,node,active){
 const kind=feed(e);if(!kind)return;
 const nfl=kind==='nfl',source=nfl?'nflverse':'International Football Results';
 node.textContent='Consultando '+source+'…';
 try{
  const rows=await read(kind,Number(e.date.slice(0,4)));if(!active())return;
  const groups=archiveRows(e,rows,kind);
  const content=groups.map((g,i)=>'<h4>'+escape(e.teams[i].name)+'</h4>'+(g.length?'<p>'+g.length+' antecedentes · '+g.filter(x=>x.a>x.b).length+' victorias · '+g.filter(x=>x.a===x.b).length+' empates · '+g.filter(x=>x.a<x.b).length+' derrotas.</p>'+g.slice(0,5).map(x=>'<div class="logrow"><time>'+escape(x.date)+'</time><span>'+escape(x.rival)+' · '+escape(x.event)+(x.neutral?' · neutral':'')+'</span><b>'+x.a+'–'+x.b+'</b></div>').join(''):'<p>Sin coincidencias verificables.</p>')).join('');
  const fixture=nfl?rows.find(r=>r.espn&&String(r.espn)===String(e.event)):null;
  const rest=fixture&&[fixture.home_rest,fixture.away_rest].every(x=>/^\d+$/.test(x))?'<p>Días de descanso según el calendario · '+escape(fixture.home_team)+' '+Number(fixture.home_rest)+' · '+escape(fixture.away_team)+' '+Number(fixture.away_rest)+'.</p>':'';
  node.innerHTML='<details class="archive"><summary>Historial de contraste · '+source+'</summary>'+rest+content+'<p>'+(!nfl?'Los marcadores pueden incluir prórroga. ':'')+'Esta muestra se presenta por separado del cálculo de cuotas. <a href="'+(nfl?'https://github.com/nflverse/nfldata':'https://github.com/martj42/international_results')+'" target="_blank" rel="noopener">Fuente de resultados</a></p></details>';
 }catch{if(active())node.textContent=source+' no respondió a esta consulta.'}
}
export function formView(e,groups){
 if(groups.every(g=>!g.length))return '';
 const side=groups.map((g,i)=>'<div class="formside"><b>'+escape(e.teams[i].name)+'</b><div>'+g.slice(0,5).map(x=>{const v=x.a>x.b?'V':x.a<x.b?'D':'E';return '<span class="formresult '+v+'" title="'+escape(x.date.slice(0,10)+' · '+x.rival+' · '+x.a+'–'+x.b)+'">'+v+'</span>'}).join('')+'</div></div>').join('');
 const venue=e.neutral?'':groups.map((g,i)=>{
  const sample=g.filter(x=>x.neutral!==true&&x.home===(i===0)).slice(0,5);if(!sample.length)return '';
  const avg=k=>(sample.reduce((sum,x)=>sum+x[k],0)/sample.length).toFixed(1).replace('.',',');
  return '<p><b>'+escape(e.teams[i].name)+'</b> '+(i===0?'de local':'de visitante')+' · '+avg('a')+' a favor y '+avg('b')+' en contra por partido (n='+sample.length+').</p>';
 }).join('');
 const games=groups.map((g,i)=>g.length?'<h4>'+escape(e.teams[i].name)+'</h4>'+g.slice(0,5).map(x=>'<div class="logrow"><time>'+escape(x.date.slice(0,10))+'</time><span>'+escape(x.rival)+'</span><b>'+x.a+'–'+x.b+'</b></div>').join(''):'').join('');
 return '<section class="formboard"><h3>Últimos cinco partidos</h3>'+side+'<p>Del más reciente al más antiguo · V victoria, E empate, D derrota.</p><details><summary>Ver rivales, marcadores y rendimiento por sede</summary>'+venue+games+'</details></section>';
}
