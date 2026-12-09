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
 const league=sources[e.slug];if(!league)return;
 const apply=row=>{if(row){e.assignment={ref:row.ref,source:'Referee.Observer',url:'https://www.referee.observer/fixtures/'+league};update()}};
 if(e.slug==='eng.1')apply(find(known,e));
 let entry=cache.get(league);
 if(!entry||Date.now()-entry.at>300000){entry={at:Date.now(),rows:fetch('/api/source/referees/'+league,{signal:AbortSignal.timeout(11000)}).then(async r=>r.ok?(await r.json()).rows:[]).catch(()=>[])};cache.set(league,entry)}
 apply(find(await entry.rows,e));
}
