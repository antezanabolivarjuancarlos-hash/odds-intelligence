import {publishedRows} from './house.mjs';
import {markets} from './totals.mjs';
import {day} from './model.mjs';

export const cleanName = name => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const decimal = n => String(n).replace('.',',');
export const escapeText = text => String(text ?? '').replace(/[&<>"']/g,
  c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const soccerTeam = {
  corners:[3.5,4.5,5.5], yellow:[1.5,2.5], red:[.5], shots:[9.5,11.5,13.5],
  target:[2.5,3.5,4.5], offsides:[1.5,2.5], fouls:[9.5,11.5], half:[.5,1.5]
};
const soccerExtras = {
  saves:'Atajadas',possessionPct:'Posesión (%)',totalPasses:'Pases',accuratePasses:'Pases completados',
  totalCrosses:'Centros', totalTackles:'Entradas',interceptions:'Intercepciones'
};
export const basketballStats = {
  pts:'Puntos',reb:'Rebotes',ast:'Asistencias',three:'Triples',pra:'Puntos + rebotes + asistencias',
  stl:'Robos',blk:'Tapones',to:'Pérdidas',ft:'Tiros libres anotados',fg:'Tiros de campo anotados',
  oreb:'Rebotes ofensivos',dreb:'Rebotes defensivos',pf:'Faltas personales'
};
export const nflTeamStats = {
  totalYards:'Yardas totales',netPassingYards:'Yardas netas de pase',rushingYards:'Yardas por carrera',
  firstDowns:'Primeros downs',turnovers:'Pérdidas de balón',totalOffensivePlays:'Jugadas ofensivas',
  interceptions:'Intercepciones',fumblesLost:'Balones sueltos perdidos',yardsPerPlay:'Yardas por jugada',
  thirdDownEff:'Terceros downs convertidos',fourthDownEff:'Cuartos downs convertidos',
  redZoneAttempts:'Anotaciones en zona roja',possessionTime:'Posesión (min)'
};
export const nflPlayerStats = {
  passYds:'Yardas de pase',rushYds:'Yardas por carrera',recYds:'Yardas de recepción',
  rec:'Recepciones',carries:'Acarreos',targets:'Pases dirigidos',passTD:'Touchdowns de pase',
  rushTD:'Touchdowns de carrera',recTD:'Touchdowns de recepción',passInt:'Intercepciones lanzadas',
  completions:'Pases completos',attempts:'Intentos de pase',tackles:'Tacleadas',sacks:'Capturas'
};
const playerLines = {
  pts:[14.5,19.5,24.5],reb:[4.5,6.5,8.5],ast:[3.5,5.5,7.5],three:[1.5,2.5],
  pra:[24.5,29.5,34.5],shots:[1.5,2.5],target:[.5,1.5]
};
const tennisStats = {
  setsWon:'Sets ganados',setsLost:'Sets cedidos',gamesWon:'Juegos ganados',gamesLost:'Juegos cedidos',
  firstSet:'Gana el primer set',aces:'Aces',doubleFaults:'Dobles faltas',breaks:'Quiebres de servicio'
};
const noTotal = new Set(['possessionPct','possessionTime','yardsPerPlay','min']);
function measured(games,read) {
  return games.slice(0,10).map(g=>({...g,value:read(g)}));
}
function ownValue(game,key) {
  if (key==='second' && Number.isFinite(game.forTeam?.half)) return game.a-game.forTeam.half;
  return game.forTeam?.[key];
}
function totalValue(game,key) {
  if (key==='second' && Number.isFinite(game.totals?.half)) return game.a+game.b-game.totals.half;
  return game.totals?.[key];
}
function allowedValue(game,key) {
  if (Number.isFinite(game.allowed?.[key])) return game.allowed[key];
  const total=totalValue(game,key),own=ownValue(game,key);
  if (Number.isFinite(total)&&Number.isFinite(own)&&total>=own) return total-own;
}

// One definition for the chart, the conversation and the stricter ten-game screens.
// Keep slots without a value. They consume a game in the window but never a miss.
export function historyMarkets(e,groups,players=[]) {
  const rows=[];
  const soccer=e.sport==='soccer',basket=e.sport==='basketball',tennis=e.sport==='tennis';
  const scoreKey=soccer?'goals':'points';
  const result=fn=>g=>Number.isFinite(g.a)&&Number.isFinite(g.b)?fn(g):undefined;
  const tennisWin=(g,opponent)=>[true,false,0,1].includes(g.won)?Number(opponent?!g.won:g.won):undefined;
  for (const [side,t] of e.teams.entries()) {
    const games=groups[side]||[],opponent=groups[1-side]||[];
    function add(category,key,label,read,against,lines=[],binary=false) {
      const logs=measured(games,read);
      if(!logs.some(g=>Number.isFinite(g.value)))return;
      const compare=against?measured(opponent,against):[];
      rows.push({id:category+'-'+side+'-'+key,category,side,subject:t.name,key,label,logs,compare,lines,binary});
    }
    function total(key,label,read,lines,binary) {
      add('Partido',key,label,read,read,lines,binary);
    }
    if(tennis){
      total('sets','Sets totales',g=>g.sets);
      total('games','Juegos totales',g=>g.games);
      total('tieBreak','Hay tie-break',g=>g.tieBreak,[],true);
      add('Tenista','win','Victoria',g=>tennisWin(g,false),g=>tennisWin(g,true),[],true);
      const opposite={setsWon:'setsLost',setsLost:'setsWon',gamesWon:'gamesLost',gamesLost:'gamesWon'};
      for(const [key,label] of Object.entries(tennisStats)){
        const against=opposite[key]?g=>g[opposite[key]]:null;
        add('Tenista',key,label,g=>g[key],against,[],key==='firstSet');
      }
      continue;
    }
    add('Equipo','win','Victoria',result(g=>Number(g.a>g.b)),result(g=>Number(g.b>g.a)),[.5],true);
    add('Equipo','margin','Margen de victoria',result(g=>g.a-g.b),result(g=>g.b-g.a));
    add('Equipo',scoreKey,soccer?'Goles del equipo':'Puntos del equipo',g=>g.a,g=>g.b,
      soccer?[.5,1.5,2.5]:basket?[99.5,109.5,119.5]:[16.5,20.5,24.5]);
    add('Equipo','conceded',soccer?'Goles recibidos':'Puntos recibidos',g=>g.b,g=>g.a);
    if(soccer){
      total('draw','Empate',result(g=>Number(g.a===g.b)),[],true);
      add('Equipo','unbeaten','Gana o empata',result(g=>Number(g.a>=g.b)),result(g=>Number(g.b>=g.a)),[],true);
      add('Equipo','clean','Portería a cero',result(g=>Number(g.b===0)),result(g=>Number(g.a===0)),[],true);
      for(const [key,label,lines] of markets){
        const read=key==='goals'?result(g=>g.a+g.b):key==='both'?result(g=>Number(g.a>0&&g.b>0)):g=>totalValue(g,key);
        total(key,label,read,lines,key==='both');
        if(soccerTeam[key]||key==='second')add('Equipo',key,label+' del equipo',g=>ownValue(g,key),g=>allowedValue(g,key),soccerTeam[key]);
      }
    }else{
      const published=(e.offers||[]).map(o=>o.totalMarket?.line).filter(l=>l%1===.5);
      total('points','Puntos totales',result(g=>g.a+g.b),[...new Set([...published,...(basket?[209.5,219.5,229.5]:[37.5,43.5,49.5])])]);
    }
    const metrics=soccer?soccerExtras:basket?basketballStats:nflTeamStats;
    for(const [key,label] of Object.entries(metrics)){
      if(basket&&['pts','pra'].includes(key))continue;
      add('Equipo',key,label,g=>ownValue(g,key),g=>allowedValue(g,key));
      if(!noTotal.has(key))total(key,label,g=>totalValue(g,key));
    }
    if(!soccer){
      for(const [key,label] of Object.entries({q1:'1.er cuarto',q2:'2.º cuarto',q3:'3.er cuarto',q4:'4.º cuarto',half:'Primera mitad',secondHalf:'Segunda mitad'})){
        add('Equipo',key,'Puntos · '+label,g=>g.forTeam?.[key],g=>g.allowed?.[key]);
        total(key,'Puntos totales · '+label,g=>g.totals?.[key]);
      }
    }
  }
  const props=basket?{...basketballStats,min:'Minutos'}:soccer?{shots:'Remates',target:'Remates a puerta',goals:'Goles',assists:'Asistencias'}:nflPlayerStats;
  for(const p of players){
    const side=p.side??e.teams.findIndex(t=>[t.name,t.short].includes(p.team));
    for(const [key,label] of Object.entries(props)){
      const logs=measured(p.logs,g=>g[key]);
      if(!logs.some(g=>Number.isFinite(g.value)))continue;
      rows.push({id:'Jugador-'+side+'-'+(p.id||p.name)+'-'+key,category:'Jugador',subject:p.name+' · '+p.team,
        side,player:p,key,label,logs,compare:[],lines:playerLines[key]||[],binary:false});
    }
  }
  return rows;
}

export function quotesFor(e,row,now=Date.now()){
  if(e.state!=='pre'||e.timePending||!(Date.parse(e.date)>now))return [];
  const captured=Date.parse(e.captureTime);
  const side=row.category==='Partido'?-1:row.side;
  const name=cleanName(row.player?.name);
  if(row.player&&(!name||e.trendRows?.some(other=>other.id!==row.id&&other.key===row.key&&other.player&&cleanName(other.player.name)===name)))return [];
  // Use one canonical list for the chart, the chat and the odds panel.
  // Discard unrelated markets early when building the full player table.
  const general=!row.player&&['win','draw','margin','points','goals'].includes(row.key);
  const feed={teams:e.teams,sport:e.sport,captureTime:e.captureTime,
    offers:general?e.offers:[],references:general?e.references:[],
    props:row.player?e.props?.filter(o=>o.stat===row.key&&cleanName(o.player)===name):[],
    specials:row.player?[]:e.specials?.filter(o=>o.key===row.key&&o.side===side)};
  const quotes=[];
  for(const o of publishedRows(feed,now)){
    const {key,line,over,player}=o.target;
    if(key!==row.key||!Number.isInteger(line*2)||e.selectedBook&&o.book!==e.selectedBook)continue;
    if(row.player?cleanName(player)!==name:o.target.side!==side)continue;
    const time=Date.parse(o.quoteTime||e.captureTime),seen=Date.parse(o.seenAt||e.captureTime);
    const expiry=Math.min(Date.parse(e.date),o.validUntil,o.archive?Infinity:Math.min(captured,seen)+120000);
    if(!(time<=now&&now<expiry)||!o.archive&&!(captured<=now&&seen<=now))continue;
    quotes.push({book:o.book,line,over,price:o.price,archive:o.archive,time,expiry});
  }
  return quotes.sort((a,b)=>Number(a.archive)-Number(b.archive)||b.price-a.price);
}

export function initialSelection(e,row){
  const offers=quotesFor(e,row);
  const values=row.logs.map(x=>x.value).filter(Number.isFinite).sort((a,b)=>a-b);
  const center=values[Math.floor((values.length-1)/2)];
  const usual=offers.find(o=>o.over&&o.price>=1.4&&!o.archive)||offers.find(o=>!o.archive)||offers[0];
  const reference=row.key==='sets' ? 2.5 : Math.max(.5,Math.floor(center)-.5);
  const line=row.binary ? .5 : usual?.line??(row.key==='margin' ? .5 : reference);
  return {id:row.id,over:usual?.over??true,line,size:10,venue:'all'};
}

export function sample(logs,choice){
  const window=logs.filter(g=>choice.venue==='all'||!g.neutral&&g.home===(choice.venue==='home')).slice(0,choice.size);
  const rows=window.map(g=>{
    let result='missing';
    if(Number.isFinite(g.value)){
      const difference=(g.value-choice.line)*(choice.over?1:-1);
      result=difference>0?'hit':difference<0?'miss':'push';
    }
    return {...g,result};
  });
  const known=rows.filter(g=>g.result!=='missing');
  const n=known.length,hits=known.filter(g=>g.result==='hit').length;
  const pushes=known.filter(g=>g.result==='push').length;
  const mean=n?known.reduce((a,x)=>a+x.value,0)/n:null;
  return {rows,known,hits,pushes,n,mean,missing:rows.length-n};
}
export function evaluateTrend(e,row,selection){
  const own=sample(row.logs,selection);
  const opposite={home:'away',away:'home',all:'all'}[selection.venue];
  const rival=sample(row.compare,{...selection,venue:opposite});
  const direct=own.known.find(g=>[e.teams[1-row.side]?.name,e.teams[1-row.side]?.short].some(n=>n&&cleanName(n)===cleanName(g.rival)));
  const offers=quotesFor(e,row);
  const quote=offers.find(o=>o.line===selection.line&&o.over===selection.over);
  return {own,rival,direct,offers,quote};
}
export function selectionText(row,choice){
  if(row.binary)return row.label+' · '+(choice.over?'Sí':'No');
  const label=row.label.replace(/ del equipo$/,'').toLowerCase();
  if(row.key==='margin'&&choice.over){
    const handicap=-choice.line;
    return 'Hándicap '+(handicap>0?'+':'')+decimal(handicap);
  }
  const threshold=Number.isInteger(choice.line*2)&&!Number.isInteger(choice.line)&&!['min','sacks','yardsPerPlay','possessionTime','possessionPct'].includes(row.key)
    ? (choice.over?'≥ '+Math.ceil(choice.line):'≤ '+Math.floor(choice.line))
    : (choice.over?'> ':'< ')+decimal(choice.line);
  return threshold+' '+label;
}
export function dateOf(g){
  if(g.week)return 'Semana del '+g.week;
  if(!g.date)return 'Fecha sin confirmar';
  if(g.date.length===10)return g.date;
  return Number.isFinite(Date.parse(g.date))?day(g.date):g.date.slice(0,10);
}
