export const timezone='America/La_Paz';
const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'});
export const day=d=>localDate.format(new Date(d));
export const number=x=>x==null||x===''||!Number.isFinite(Number(x))?null:Number(x);
export function decimal(x){let n=number(x);return n>=100?1+n/100:n<=-100?1-100/n:null}
export function normalize(data,sport,slug,catalog,date,end=date){
 let result=[];
 for(const e of data.events||[]){
 const tennis=sport==='tennis',leagueId=(e.uid||e.competitions?.[0]?.uid)?.match(/~l:(\d+)/)?.[1],league=catalog.find(l=>l.id===leagueId);
 const comps=tennis?[...(e.competitions||[]),...(e.groupings||[]).flatMap(g=>g.competitions||[])]:e.competitions||[];
 for(const c of comps){
 if(!Number.isFinite(Date.parse(c.date||e.date)))continue;
 const localDay=day(c.date||e.date);
 if(localDay<date||localDay>end||c.competitors?.length!==2)continue;
 const teams=[...c.competitors].sort((a,b)=>Number(b.homeAway==='home')-Number(a.homeAway==='home')).map(v=>{const t=v.team||v.athlete||v.roster||{};return {id:v.id,name:t.displayName||t.fullName||v.athletes?.map(a=>a.displayName).filter(Boolean).join(' / ')||v.displayName||'Por definir',short:t.abbreviation||t.shortName||t.displayName,logo:t.logo||t.flag?.href||'',score:v.score?.displayValue??v.score??'—',form:v.form||'',sets:(v.linescores||[]).map(x=>x.displayValue??x.value??'—')}});
 const state=(c.status||e.status)?.type||{};
 const offers=(c.odds||[]).filter(o=>o&&!o.suspended&&!o.isSuspended).map(o=>{const price=(side,legacy)=>decimal(o.moneyline?.[side]?.close?.odds??o[legacy]?.moneyLine);const prices=[price('home','homeTeamOdds'),...(sport==='soccer'?[price('draw','drawOdds')]:[]),price('away','awayTeamOdds')];const over=o.total?.over?.close,under=o.total?.under?.close;
 const readLine=x=>Number.isFinite(x)&&x>=0?x:typeof x==='string'&&/^[ou]?\d+(?:\.\d+)?$/i.test(x)?Number(x.replace(/^[ou]/i,'')):null;
 const line=readLine(over?.line),other=readLine(under?.line);
 const pair=[decimal(over?.odds),decimal(under?.odds)];
 const totalMarket=line!=null&&line===other&&pair.every(x=>x>1)?{line,prices:pair}:null;
 return {inPlay:o.type?.name==='live'||o.isLive===true||/live odds|in.play/i.test(o.provider?.name||''),quoteTime:o.lastUpdated||o.lastModified||null,book:o.provider?.name,totalMarket,prices,spread:number(o.pointSpread?.home?.close?.line),total:number(o.overUnder)}}).filter(o=>o.book&&(o.prices.some(x=>x>1)||o.totalMarket));
 result.push({id:String(c.id),event:e.id,year:e.season?.year,week:e.week?.number,neutral:c.neutralSite===true,date:c.date||e.date,sport,slug:slug==='all'?(league?.slug||'all'):slug,league:tennis?e.name:league?.name||data.leagues?.[0]?.name||e.season?.slug||slug,teams,period:(c.status||e.status)?.period,displayClock:(c.status||e.status)?.displayClock,teamsLiveStatus:state.name,state:state.state,detail:state.shortDetail||'',venue:c.venue?.fullName||e.venue?.fullName||'',offers,link:e.links?.find(x=>x.href?.startsWith('https://www.espn.com/'))?.href});
 }}return result;
}
export function samples(data,id,before){return (data.events||[]).flatMap(e=>{const c=e.competitions?.[0],t=c?.competitors?.find(v=>String(v.id)===String(id)),o=c?.competitors?.find(v=>String(v.id)!==String(id));const a=number(t?.score?.value??t?.score),b=number(o?.score?.value??o?.score);return t&&o&&(c?.status||e.status)?.type?.completed&&new Date(e.date)<new Date(before)&&a!==null&&b!==null?[{id:e.id,slug:e.league?.slug,date:e.date,a,b,rival:o.team?.displayName||'',neutral:c.neutralSite===true,home:t.homeAway==='home'}]:[]}).sort((x,y)=>y.date.localeCompare(x.date))}
export function stats(v){if(!v.length)return null;let sorted=[...v].sort((a,b)=>a-b),mean=v.reduce((a,b)=>a+b)/v.length,m=Math.floor(v.length/2);return {mean,median:(sorted[m]+sorted[(v.length-1)>>1])/2,sd:Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/v.length)}}
function weighted(v,key){let sum=0,w=0;v.forEach((x,i)=>{const z=.92**i;sum+=x[key]*z;w+=z});return sum/w}
export function model(sport,h,a){if(sport==='football')return nflProjection(h,a)?.conditional||null;if(Math.min(h.length,a.length)<5||!['soccer','basketball'].includes(sport))return null;
 let x=(weighted(h,'a')+weighted(a,'b'))/2,y=(weighted(a,'a')+weighted(h,'b'))/2;
 if(sport==='basketball'){let sd=Math.sqrt((stats(h.map(t=>t.a-t.b)).sd**2+stats(a.map(t=>t.a-t.b)).sd**2)/2);if(sd<1)return null;let p=1/(1+Math.exp(-1.702*(x-y)/sd));return [p,1-p]}
 function mass(n){let v=[Math.exp(-n)];for(let i=1;i<=30;i++)v.push(v[i-1]*n/i);return v}let p=[0,0,0];mass(x).forEach((l,i)=>mass(y).forEach((r,j)=>p[i>j?0:i===j?1:2]+=l*r));let sum=p.reduce((a,b)=>a+b);return p.map(z=>z/sum)
}
export function evaluate(p,odds){let margin=odds.reduce((s,x)=>s+1/x,0);return p.map((prob,i)=>({p:prob,price:odds[i],market:1/odds[i]/margin,ev:prob*odds[i]-1,fair:1/prob,edge:prob-1/odds[i]/margin}))}

// Mezcla las distribuciones de margen local y margen visitante invertido.
// Los dos equipos aportan el mismo peso, incluso con muestras de distinto tamaño.
export function nflProjection(home, away) {
 if (Math.min(home.length, away.length) < 5) return null;
 const points = [(weighted(home,'a') + weighted(away,'b'))/2,
                 (weighted(away,'a') + weighted(home,'b'))/2];
 const margin = points[0] - points[1];
 const counts = [0, 0, 0];
 for (const [group,sign] of [[home,1],[away,-1]]) {
  const center = sign*(weighted(group,'a')-weighted(group,'b'));
  const weights = group.map((_,i)=>.92**i);
  const sum = weights.reduce((a,b)=>a+b,0);
  group.forEach((game,i)=>{
   const simulated = Math.round(margin + sign*(game.a-game.b)-center);
   counts[simulated>0?0:simulated===0?1:2] += weights[i]/sum/2;
  });
 }
 // Suavizado de Jeffreys para evitar probabilidades extremas con pocos partidos.
 const n = Math.min(home.length,away.length);
 const probabilities = counts.map(v=>(v*n+.5)/(n+1.5));
 const [win,tie,loss] = probabilities;
 return {points,margin,total:points[0]+points[1],tie,conditional:[win/(win+loss),loss/(win+loss)]};
}
export function addDays(date,days){
 const time=Date.parse(date+'T12:00:00Z')+days*86400000;
 return new Date(time).toISOString().slice(0,10);
}
