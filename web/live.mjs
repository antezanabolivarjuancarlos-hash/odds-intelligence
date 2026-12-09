export function playing(e){return e.state==='in'&&!/halftime|medio tiempo|suspend|delay|postpon|abandon|intermission|end of/i.test((e.detail||'')+' '+(e.teamsLiveStatus||''))}
export function fraction(e){
 if(!playing(e))return null;
 if(e.sport==='soccer'){
  const m=String(e.displayClock||e.detail).match(/^(\d{1,3})(?:['′:+]|$)/);return m&&Number(m[1])>0&&Number(m[1])<90?Number(m[1])/90:null;
 }
 const seconds=e.sport==='football'?900:e.slug==='nba'?720:e.slug==='wnba'?600:null;
 const m=String(e.displayClock||'').match(/^(\d{1,2}):(\d{2})$/);if(!seconds||!m||m[2]>=60||!Number.isInteger(e.period)||e.period<1||e.period>4)return null;
 const left=Number(m[1])*60+Number(m[2]);return left<=seconds?(e.period*seconds-left)/(4*seconds):null;
}
export function liveLines(e,g,exactLine=null){
 const f=fraction(e),scores=e.teams.map(t=>/^\d+$/.test(String(t.score))?Number(t.score):NaN);
 if(exactLine!==null&&(!Number.isFinite(exactLine)||exactLine>(e.sport==='soccer'?50:1000)))return [];
 if(!(f>0&&f<1)||!scores.every(Number.isFinite)||g.some(x=>x.length<8))return [];
 const sums=g.map(rows=>rows.slice(0,10).map(v=>v.a+v.b)),sample=sums.flat(),avg=sample.reduce((a,b)=>a+b)/sample.length,total=scores[0]+scores[1];
 const left=(1-f)*(.75*avg+.25*(avg+total)/(1+f)),center=total+left;
 const offers=e.offers.filter(o=>o.inPlay&&o.totalMarket),anchor=Math.max(total+.5,Math.floor(center)+.5);
 const step=e.sport==='soccer'?1:e.sport==='football'?3:5;
 const lines=(exactLine===null?[...new Set([...offers.map(o=>o.totalMarket.line),anchor,anchor+step,anchor-step])]:[exactLine]).filter(l=>l>total&&l%1===.5);
 const result=[];
 for(const line of lines){
  let under;
  if(e.sport==='soccer'){let term=Math.exp(-left);under=term;for(let k=1;k<=Math.floor(line-total);k++){term*=left/k;under+=term}}
  else{const variance=sample.reduce((a,b)=>a+(b-avg)**2,0)/sample.length;
   under=1/(1+Math.exp(-1.702*(line-center)/Math.max(2,Math.sqrt(variance*(1-f)))));}
  for(const [idx,p] of [1-under,under].entries()){
   if(p<.55||p>.95)continue;
   const offer=offers.filter(o=>o.totalMarket.line===line&&o.totalMarket.prices[idx]>1).sort((a,b)=>b.totalMarket.prices[idx]-a.totalMarket.prices[idx])[0];
   const floor=Math.ceil(100*1.05/(p-.05))/100,price=offer?.totalMarket.prices[idx];
   result.push({line,p,idx,floor,price,book:offer?.book,quoteTime:offer?.quoteTime,value:price>=floor,hits:sums.map(s=>s.filter(v=>idx?v<line:v>line).length),counts:sums.map(s=>s.length),center,total,unit:e.sport==='soccer'?'goles':'puntos'});
  }
 }
 return result.sort((a,b)=>Number(b.value)-Number(a.value)||Number(!!b.price)-Number(!!a.price)||Math.abs(a.p-.7)-Math.abs(b.p-.7)).slice(0,3);
}
