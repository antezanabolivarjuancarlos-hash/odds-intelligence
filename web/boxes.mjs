import {nflTeamStats} from './trend-data.mjs';

const basketKeys={
  totalRebounds:'reb',rebounds:'reb',assists:'ast',steals:'stl',blocks:'blk',turnovers:'to',
  totalTurnovers:'to',offensiveRebounds:'oreb',defensiveRebounds:'dreb',fouls:'pf',
  threePointFieldGoalsMade:'three',threePointFieldGoalsMadeThreePointFieldGoalsAttempted:'three',
  fieldGoalsMadeFieldGoalsAttempted:'fg',freeThrowsMadeFreeThrowsAttempted:'ft'
};
const footballKeys={
  passing:{YDS:'passYds',TD:'passTD',INT:'passInt'},
  rushing:{CAR:'carries',ATT:'carries',YDS:'rushYds',TD:'rushTD'},
  receiving:{REC:'rec',YDS:'recYds',TD:'recTD',TGTS:'targets'},
  defensive:{TOT:'tackles',SACKS:'sacks'}
};

function statNumber(v) {
  const s=String(v??'').trim();
  return /^-?\d+(\.\d+)?$/.test(s)?Number(s):undefined;
}
function teamNumbers(team,sport){
  const result={};
  for(const stat of team?.statistics||[]){
    const key=sport==='football'?Object.hasOwn(nflTeamStats,stat.name)&&stat.name:basketKeys[stat.name];
    if(!key)continue;
    const raw=String(stat.displayValue??stat.value??'');
    const clock=raw.match(/^(\d+):([0-5]\d)$/);
    const made=raw.match(/^(\d+)\s*[-/]\s*\d+$/);
    const value=clock?Number(clock[1])+Number(clock[2])/60:statNumber(made?.[1]??raw);
    if(Number.isFinite(value))result[key]=value;
  }
  return result;
}
function periods(result,competition,id,league){
  if(league==='mens-college-basketball')return;
  const data=competition.competitors?.find(t=>String(t.team?.id??t.id)===String(id))?.linescores||[];
  const q=data.slice(0,4).map(v=>statNumber(v.value??v.displayValue));
  if(q.length!==4||!q.every(Number.isFinite))return;
  q.forEach((v,i)=>result['q'+(i+1)]=v);
  result.half=q[0]+q[1];
  result.secondHalf=q[2]+q[3];
}

export function boxTeams(data,sport,league) {
  const game=data.header?.competitions?.[0];
  if(!game?.status?.type?.completed)return [];
  const teams=data.boxscore?.teams||[];
  if(teams.length!==2)return [];
  return teams.map(t=>{
    const id=String(t.team.id),stats=teamNumbers(t,sport);
    periods(stats,game,id,league);
    return {id,short:t.team.abbreviation,stats};
  });
}
export function withTeamStats(game,teams,team){
  const aliases={LAR:'LA',WSH:'WAS',JAC:'JAX'};
  const code=name=>aliases[name]||name;
  const matches=teams.filter(t=>team.id?String(team.id)===t.id:team.short&&code(team.short)===code(t.short));
  if(matches.length!==1||teams.length!==2)return game;
  const own=matches[0],allowed=teams.find(t=>t!==own).stats;
  const totals={...game.totals};
  for(const [key,value] of Object.entries(own.stats)){
    if(Number.isFinite(allowed[key]))totals[key]=value+allowed[key];
  }
  return {...game,forTeam:{...game.forTeam,...own.stats},allowed,totals,statsSource:'ESPN',statsTeamId:own.id};
}
export function nflPlayers(d) {
  const result={};
  if(!d.header?.competitions?.[0]?.status?.type?.completed)return result;
  for(const team of d.boxscore?.players||[]){
    const players=new Map();
    for(const group of team.statistics||[]){
      const fields=footballKeys[group.name];
      if(!fields)continue;
      for(const p of group.athletes||[]){
        const {id,displayName:name,headshot}=p.athlete||{};
        if(!id||!name||p.didNotPlay||!p.stats?.length)continue;
        const player=players.get(id)||{id,name,photo:headshot?.href||headshot};
        (group.labels||[]).forEach((label,i)=>{
          const raw=p.stats[i],value=statNumber(raw);
          if(fields[label]&&Number.isFinite(value))player[fields[label]]=value;
          if(group.name==='passing'&&label==='C/ATT'&&/^\d+\/\d+$/.test(raw)){
            [player.completions,player.attempts]=raw.split('/').map(Number);
          }
        });
        players.set(id,player);
      }
    }
    result[team.team.id]=[...players.values()];
  }
  return result;
}

// Limit concurrent requests and keep the score history if a box score is missing.
export async function loadGameStats(e,groups,api,active,extract){
  const jobs=groups.flatMap((games,side)=>games.slice(0,10).map((g,i)=>({g,i,side})))
    .filter(({g})=>/^\d+$/.test(g.id));
  const enriched=groups.map(group=>[...group]),logs=[new Map(),new Map()];
  let cursor=0;
  async function next(){
    while(active()&&cursor<jobs.length){
      const {g,i,side}=jobs[cursor++];
      const path='sports/'+e.sport+'/'+e.slug+'/summary?event='+g.id;
      try{
        const data=await api(path,300000,true);
        const team=e.teams[side],game=withTeamStats(g,boxTeams(data,e.sport,e.slug),team);
        enriched[side][i]=game;
        for(const p of extract(data)[game.statsTeamId||team.id]||[]){
          const collection=logs[side];
          if(!collection.has(p.id))collection.set(p.id,{id:p.id,name:p.name,photo:p.photo,team:team.short,side,logs:[]});
          collection.get(p.id).logs.push({...p,date:g.date,rival:g.rival,home:g.home,neutral:g.neutral,source:'ESPN'});
        }
      }catch{ /* Other games can still be analyzed. */ }
    }
  }
  await Promise.all(Array.from({length:4},next));
  const players=logs.flatMap(team=>[...team.values()]).sort((a,b)=>b.logs.length-a.logs.length);
  for(const p of players)p.logs.sort((a,b)=>b.date.localeCompare(a.date));
  return {enriched,players};
}
