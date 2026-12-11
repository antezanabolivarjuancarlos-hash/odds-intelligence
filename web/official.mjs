import {name} from './pricefiles.mjs';
const sources={'eng.1':'premier-league','esp.1':'la-liga','ita.1':'serie-a','fra.1':'ligue-1','ger.1':'bundesliga'};
const known=[
 [3,'Tottenham Hotspur','Fulham','Paul Tierney'],
 [5,'Manchester United','Coventry City','Andrew Madley'],[5,'Bournemouth','Hull City','John Brooks'],
 [5,'Chelsea','Liverpool','Simon Hooper'],[5,'Aston Villa','Crystal Palace','Stuart Attwell'],
 [5,'Leeds United','Ipswich Town','Joshua Smith'],[5,'Nottingham Forest','Brighton & Hove Albion','Christopher Kavanagh'],
 [5,'Brentford','Manchester City','Jarred Gillett'],[6,'Newcastle United','Sunderland','Paul Tierney'],
 [6,'Everton','Fulham','Samuel Barrott'],[6,'Tottenham Hotspur','Arsenal','Michael Oliver']
].map(([d,home,away,ref])=>({day:'2026-12-0'+d,home,away,ref}));
const cache=new Map();
function find(rows,e){const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date(e.date));return rows.find(r=>r.day===day&&name(r.home)===name(e.teams[0].name)&&name(r.away)===name(e.teams[1].name))}
export async function official(e,update){
 const slug=[e.slug,...(e.leagueRefs||[]).map(r=>r.slug)].find(slug=>sources[slug]);const league=sources[slug];if(!league)return;
 const apply=row=>{if(row&&(!e.assignment||e.assignment.source==='Referee.Observer')){e.assignment={ref:row.ref,source:'Referee.Observer',url:'https://www.referee.observer/fixtures/'+league};update()}};
 if(slug==='eng.1')apply(find(known,e));
 let entry=cache.get(league);
 if(!entry||Date.now()-entry.at>300000){entry={at:Date.now(),rows:fetch('/api/source/referees/'+league,{signal:AbortSignal.timeout(11000)}).then(async r=>r.ok?(await r.json()).rows:[]).catch(()=>[])};cache.set(league,entry)}
 apply(find(await entry.rows,e));
}

export async function fixtureOfficial(e,update){
 if(e.sport!=='soccer')return;
 const sources=[['sofa',e.sofaEvent||(e.source==='Sofascore'&&e.event),'Sofascore'],['fotmob',e.fotmobEvent||(e.source==='FotMob'&&e.event),'FotMob']];
 for(const [key,id,label] of sources){
  if(!/^\d+$/.test(id))continue;
  try{const r=await fetch('/api/match-official/'+key+'/'+id,{signal:AbortSignal.timeout(6500)});if(!r.ok)continue;
   const {ref}=await r.json();if(!ref)continue;
   e.assignment={ref,source:label,url:key==='sofa'?'https://www.sofascore.com/event/'+id:'https://www.fotmob.com/match/'+id};update();return;
  }catch{}
 }
}
