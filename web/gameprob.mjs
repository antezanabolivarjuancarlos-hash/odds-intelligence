import {playing} from './live.mjs';
const fresh=(t,now)=>Number.isFinite(t)&&now>=t&&now-t<90000;
export function marketSignal(e,at,now){
 const refs=new Map(),size=e.sport==='soccer'?3:2;
 for(const q of e.offers||[]){
  const t=Date.parse(q.quoteTime),name=String(q.book||'').trim().toLowerCase();
  if(!name||!q.inPlay||!fresh(t,now)||t<at||q.prices?.length!==size||!q.prices.every(x=>Number.isFinite(x)&&x>1))continue;
  const mass=q.prices.reduce((sum,x)=>sum+1/x,0);
  if(mass<.98||mass>1.25)continue;
  refs.set(name,q.prices.map(x=>1/(x*mass)));
 }
 if(refs.size<2)return null;
 for(const side of [0,1]){
  const index=side===1?size-1:0,p=Math.min(...[...refs.values()].map(v=>v[index]));
  if(p>.5&&p<1)return {side,p,refs:[...refs.keys()]};
 }
 return null;
}
export function readSignal(e,d,now=Date.now()){
 const c=d.header?.competitions?.find(x=>String(x.id)===String(e.id));
 if(!c||!playing({state:c.status?.type?.state,detail:c.status?.type?.name+' '+c.status?.type?.detail}))return null;
 const sides=['home','away'].map(s=>c.competitors?.find(t=>t.homeAway===s));
 if(sides.some(t=>!t)||sides.some((t,i)=>String(t.id??t.team?.id)!==String(e.teams[i].id)))return null;
 const scores=sides.map(t=>String(t.score?.displayValue??t.score));
 const plays=[...(d.plays||[]),...(d.keyEvents||[]),...(d.drives?.current?.plays||[])].filter(p=>p?.id&&p.text&&fresh(Date.parse(p.wallclock),now)).sort((a,b)=>Date.parse(b.wallclock)-Date.parse(a.wallclock)||Number(b.sequenceNumber||0)-Number(a.sequenceNumber||0));
 const play=plays[0];
 if(!play||!scores.every(v=>/^\d+$/.test(v))||scores[0]!==String(play.homeScore)||scores[1]!==String(play.awayScore)||Number(play.period?.number)!==Number(c.status.period))return null;
 const at=Date.parse(play.wallclock),item=d.winprobability?.findLast(p=>String(p.playId)===String(play.id));
 const probabilities=[item?.homeWinPercentage,item?.awayWinPercentage];
 if(e.sport==='basketball'&&probabilities[1]==null&&Number.isFinite(probabilities[0]))probabilities[1]=1-probabilities[0];
 const side=probabilities.findIndex(p=>Number.isFinite(p)&&p>.5&&p<1);
 const market=side<0?marketSignal(e,at,now):null;
 return {scores,clock:play.clock?.displayValue||c.status.displayClock,period:c.status.period,at,play:play.text,side:market?.side??side,p:market?.p??probabilities[side],refs:market?.refs};
}
export function valueAt(p,price,min=1.20){
 return Number.isFinite(p)&&p>.5&&p<1&&Number.isFinite(price)&&price>=min&&p*price>=1.05;
}
