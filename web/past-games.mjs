import {setStats} from './tennis.mjs';

const memory=new Map();
async function read(url){
  const entry=memory.get(url);
  if(entry&&Date.now()-entry.time<300000)return entry.data;
  const data=fetch(url,{signal:AbortSignal.timeout(8500)}).then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).catch(err=>{memory.delete(url);throw err});
  if(memory.size>160)memory.delete(memory.keys().next().value);
  memory.set(url,{time:Date.now(),data});
  return data;
}
const value=v=>/^\d+$/.test(String(v))?Number(v):null;
export function previousRows(e,provider,id,events){
  const tennis=e.sport==='tennis';
  const result=[],seen=new Set();
  for(const event of events){
    let teams,scores,stamp;
    if(provider==='sofa'){
      if(/retir|walkover|aband|default|cancel|disqual|awarded/i.test(event.detail))continue;
      teams=event.teams;
      scores=event.scores.map(s=>tennis?s?.current:s?.normaltime??(event.code===100?s?.current:null));
      stamp=Number(event.start)*1000;
    }else if(provider==='fotmob'){
      const match=event.status?.scoreStr?.match(/^(\d+)\s*[-–]\s*(\d+)$/);
      if(!event.status?.finished||!match||event.status?.cancelled||event.status?.awarded||/aet|pen/i.test(event.status?.reason?.short))continue;
      teams=[event.home,event.away];scores=match.slice(1);
      stamp=Date.parse(event.status.utcTime);
    }else{
      if(!['FT','MATCH FINISHED'].includes(String(event.status).toUpperCase()))continue;
      ({teams,scores}=event);
      stamp=Date.parse(event.date);
    }
    const side=teams.findIndex(t=>String(t?.id)===String(id));
    if(!event.id||seen.has(event.id)||side<0||!teams[1-side]?.name||!(stamp<Date.parse(e.date)))continue;
    if(String(event.id)===String(e.event)&&provider==='sofa'&&e.source==='Sofascore')continue;
    const a=value(scores[side]),b=value(scores[1-side]);
    if(a===null||b===null)continue;
    const game={date:new Date(stamp).toISOString(),rival:teams[1-side].name,source:{sofa:'Sofascore',db:'TheSportsDB',fotmob:'FotMob'}[provider]};
    if(tennis){
      if(a===b||Math.max(a,b)>3||Math.max(a,b)<2)continue;
      const pairs=Array.from({length:a+b},(_,i)=>[side,1-side].map(k=>value(event.scores[k]?.['period'+(i+1)])));
      result.push({...game,...setStats(pairs,a,b),won:a>b,sets:a+b,score:a+'–'+b});
    }else{
      const line={...game,a,b,home:side===0};
      if(provider==='sofa'){
        line.sofaId=event.id;
        const half=event.scores.map(s=>value(s?.period1));
        if(half.every(Number.isFinite)){
          line.forTeam={half:half[side]};line.totals={half:half[0]+half[1]};
        }
      }
      result.push(line);
    }
    seen.add(event.id);
  }
  return result.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
}
export async function extraHistory(e){
  const provider=e.sofaIds?'sofa':{Sofascore:'sofa',FotMob:'fotmob',TheSportsDB:'db'}[e.source];
  if(!provider||e.sport==='tennis'&&provider!=='sofa')return [[],[]];
  return Promise.all(e.teams.map(async(t,i)=>{
    const id=e.sofaIds?.[i]||t.id;
    if(!/^\d+$/.test(id))return [];
    try{
      const data=await read('/api/past-games/'+provider+'/'+id);
      return previousRows(e,provider,id,data.events||[]);
    }catch{return []}
  }));
}
const statNames={
  'Corner kicks':'corners','Total shots':'shots','Shots on target':'target','Fouls':'fouls',
  'Yellow cards':'yellow','Red cards':'red','Offsides':'offsides','Goalkeeper saves':'saves',
  'Ball possession':'possessionPct','Passes':'totalPasses','Interceptions':'interceptions'
};
export async function moreSoccerStats(groups,active){
  const games=groups.map(group=>group.map(g=>({...g,totals:{...g.totals},forTeam:{...g.forTeam}})));
  const tasks=games.flat().filter(x=>x.sofaId);
  let cursor=0;
  async function next(){
    while(cursor<tasks.length&&active()){
      const g=tasks[cursor++];
      try{
        const data=await read('/api/sofa-stats/'+g.sofaId);
        for(const stat of data.stats){
          const key=statNames[stat.name];
          if(!key)continue;
          const values=[stat.home,stat.away].map(v=>value(String(v).replace(/%$/,'')));
          if(!values.every(Number.isFinite))continue;
          g.forTeam[key]=values[g.home?0:1];
          g.totals[key]=values[0]+values[1];
        }
      }catch{ /* Retain the final score when advanced metrics are unavailable. */ }
    }
  }
  await Promise.all(Array.from({length:4},next));
  return games;
}
