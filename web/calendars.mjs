import {day} from './model.mjs';
export function fotmobDay(leagues,date){
 return leagues.flatMap(l=>(l.matches||[]).flatMap(m=>{
  const st=m.status||{},t=Date.parse(st.utcTime);
  if(!m.id||!m.home?.name||!m.away?.name||!Number.isFinite(t)||day(t)!==date)return [];
  const state=st.cancelled||st.postponed||st.aborted?'unknown':st.finished?'post':st.started?'in':t>Date.now()?'pre':'unknown';
  return [{id:'fm-'+m.id,event:String(m.id),sport:'soccer',external:true,source:'FotMob',slug:'fm.'+l.id,league:[l.ccode,l.name].filter(Boolean).join(' · '),date:new Date(t).toISOString(),state,detail:st.reason?.short||st.liveTime?.short||'Estado pendiente',teams:[m.home,m.away].map(v=>({id:String(v.id),name:v.name,short:v.name,score:v.score??'—'})),offers:[],link:'https://www.fotmob.com/match/'+m.id}];
 }));
}
export function openMatches(rows,date){
 return rows.flatMap(m=>{
  const t=Date.parse(m.matchDateTimeUTC);if(!m.matchID||!m.team1?.teamName||!m.team2?.teamName||!Number.isFinite(t)||day(t)!==date)return [];
  const result=(m.matchResults||[]).find(x=>x.resultTypeID===2);
  return [{id:'ol-'+m.matchID,event:String(m.matchID),sport:'soccer',external:true,source:'OpenLigaDB',historySlug:({bl1:'ger.1',bl2:'ger.2'})[m.leagueShortcut],slug:'ol.'+m.leagueId,league:m.leagueName,date:new Date(t).toISOString(),state:m.matchIsFinished?'post':t>Date.now()?'pre':'unknown',detail:'Estado pendiente',teams:[m.team1,m.team2].map((v,i)=>({id:String(v.teamId),name:v.teamName,short:v.shortName||v.teamName,score:result?.['pointsTeam'+(i+1)]??'—'})),offers:[],link:'https://www.openligadb.de/' }];
 });
}
