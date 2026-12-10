import {day,addDays,normalize} from './model.mjs';
import {csvRows} from './pricefiles.mjs';

export async function readFeed(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Fuente no disponible');
 return r.json();
}
function game(id,date,teams,source,sport,slug,state,detail,link){
 return {id:source+'-'+id,event:String(id),date,teams,source,sport,slug,league:slug.toUpperCase(),state,detail,link,offers:[],external:true};
}
export function nbaRows(games){
 return games.filter(g=>g.gameId&&g.homeTeam?.teamName&&g.awayTeam?.teamName&&Number.isFinite(Date.parse(g.gameDateTimeUTC))).map(g=>{
  const ids={ATL:1,BOS:2,NOP:3,CHI:4,CLE:5,DAL:6,DEN:7,DET:8,GSW:9,HOU:10,IND:11,LAC:12,LAL:13,MIA:14,MIL:15,MIN:16,BKN:17,NYK:18,ORL:19,PHI:20,PHX:21,POR:22,SAC:23,SAS:24,OKC:25,UTA:26,WAS:27,TOR:28,MEM:29,CHA:30};
  const teams=[g.homeTeam,g.awayTeam].map(t=>({id:String(ids[t.teamTricode]||t.teamId),name:[t.teamCity,t.teamName].filter(Boolean).join(' '),short:t.teamTricode,score:t.score}));
  return game(g.gameId,g.gameDateTimeUTC,teams,'NBA.com','basketball','nba',({1:'pre',2:'in',3:'post'})[g.gameStatus]||'unknown',g.gameStatusText,'https://www.nba.com/game/'+g.gameId);
 });
}
const nflNames={ARI:'Arizona Cardinals',ATL:'Atlanta Falcons',BAL:'Baltimore Ravens',BUF:'Buffalo Bills',CAR:'Carolina Panthers',CHI:'Chicago Bears',CIN:'Cincinnati Bengals',CLE:'Cleveland Browns',DAL:'Dallas Cowboys',DEN:'Denver Broncos',DET:'Detroit Lions',GB:'Green Bay Packers',HOU:'Houston Texans',IND:'Indianapolis Colts',JAX:'Jacksonville Jaguars',KC:'Kansas City Chiefs',LA:'Los Angeles Rams',LAC:'Los Angeles Chargers',LV:'Las Vegas Raiders',MIA:'Miami Dolphins',MIN:'Minnesota Vikings',NE:'New England Patriots',NO:'New Orleans Saints',NYG:'New York Giants',NYJ:'New York Jets',PHI:'Philadelphia Eagles',PIT:'Pittsburgh Steelers',SEA:'Seattle Seahawks',SF:'San Francisco 49ers',TB:'Tampa Bay Buccaneers',TEN:'Tennessee Titans',WAS:'Washington Commanders'};
const east=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'});
export function nflRows(csv,start,end){
 return csvRows(csv).filter(r=>r.gameday>=addDays(start,-1)&&r.gameday<=end&&r.home_team&&r.away_team&&/^\d\d:\d\d$/.test(r.gametime)).map(r=>{
  const noon=Date.parse(r.gameday+'T12:00:00Z'),offset=12-Number(east.format(noon));
  const t=Date.parse(r.gameday+'T'+r.gametime+':00Z')+offset*3600000;
  const teams=['home','away'].map(k=>({name:nflNames[r[k+'_team']]||r[k+'_team'],short:r[k+'_team'],score:r[k+'_score']||'—'}));
  const final=teams.every(t=>/^\d+$/.test(t.score));
  return {...game(r.game_id,new Date(t).toISOString(),teams,'nflverse','football','nfl',final?'post':t>Date.now()?'pre':'unknown',final?'Final':'Estado pendiente','https://github.com/nflverse/nfldata/blob/master/data/games.csv'),week:r.week,espn:r.espn};
 });
}
export async function teamBoard(s,l,start,end,api,read=readFeed,progress){
 const range=start.replaceAll('-','')+'-'+addDays(end,1).replaceAll('-','');
 const primary=async()=>{
  const path='sports/'+s+'/'+l+'/scoreboard';
  const queries=[path+'?dates='+(l==='nba'&&start===end?start.replaceAll('-',''):range)];
  if(l==='nba'&&start===day(Date.now()))queries.push(path);
  const responses=await Promise.allSettled(queries.map(async url=>{
   const d=await api(url);if(!Array.isArray(d.events))throw Error();
   return normalize(d,s,l,[],start,end);
  }));
  if(responses.every(r=>r.status==='rejected'))throw Error();
  const matches=responses.flatMap(r=>r.status==='fulfilled'?r.value:[]);
  return [...new Map(matches.map(e=>[e.id,e])).values()];
 };
 let snapshot='';
 const secondary=async()=>{
  if(l==='nba')return nbaRows((await read('/api/nba-calendar/'+start+'/'+end)).games);
  let data;
  try{data=await read('/api/source/records/nfl/'+end.slice(0,4))}catch{data=await read('nfl-season.json')}
  snapshot=data.asOf||'';
  return nflRows(data.csv,start,end).map(e=>({...e,source:snapshot?'nflverse · archivo '+snapshot:'nflverse'}));
 };
 const sources=['ESPN',l==='nba'?'NBA.com':'nflverse'],groups=[null,null];
 function board(){
  const rows=[...(groups[0]||[])];
  for(const g of groups[1]||[]){
   if(day(g.date)<start||day(g.date)>end)continue;
   if(rows.some(e=>g.espn&&String(e.event)===g.espn||day(e.date)===day(g.date)&&e.teams.every((t,i)=>t.short===g.teams[i].short||t.name===g.teams[i].name)))continue;
   rows.push(g);
  }
  return {rows:rows.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)),missing:[],coverage:sources.filter((_,i)=>groups[i]?.length).join(' · ')+(snapshot&&groups[1]?.length?' · Calendario de respaldo '+snapshot:'')};
 }
 await Promise.allSettled([primary,secondary].map(async(f,i)=>{groups[i]=await f();if(progress&&groups[i].length)progress(board())}));
 if(groups.every(g=>!g))throw Error();
 const result=board();if(groups.some(g=>!g))result.coverage+=' · Cobertura parcial';
 return result;
}
