import {evaluate,model,nflProjection} from './model.mjs';

export function totalProbability(sport,groups,line){
 if(groups.some(g=>g.length<5))return null;
 const mean=values=>values.reduce((s,x,i)=>s+x*.92**i,0)/values.reduce((s,_,i)=>s+.92**i,0);
 if(sport==='soccer'){
  const rate=groups.reduce((s,g)=>s+mean(g.map(x=>x.a+x.b)),0)/2;
  let term=Math.exp(-rate),under=term;
  for(let i=1;i<=Math.floor(line);i++){term*=rate/i;under+=term}
  return [1-under,under];
 }
 if(!['basketball','football'].includes(sport))return null;
 const over=groups.reduce((s,g)=>s+(mean(g.map(x=>Number(x.a+x.b>line)))*g.length+.5)/(g.length+1),0)/2;
 return [over,1-over];
}
export function compareMarkets(e,series,n,minimumPrice=1.45){
 const groups=series.map(g=>g.slice(0,n));
 const short=series.map(g=>g.slice(0,5));
 const picks=[];
 function add(offer,prob,shortProb,prices,labels,indices,tie=0){
  if(!prob||!prices?.every(x=>Number.isFinite(x)&&x>1)||prices.length!==prob.length)return;
  evaluate(prob,prices).forEach((v,i)=>{
   if(!(v.p>0&&v.p<1))return;
   const ev=v.ev*(1-tie);
   const stable=groups.every(g=>g.length>=8)&&shortProb?.[i]*v.price>1;
   const stress=Math.min(v.p,shortProb?.[i]??0)-.03;
   const backed=stable&&v.p>=.60&&v.price>=minimumPrice&&v.price<=2.40&&ev>=.05&&stress*v.price>1;
   picks.push({...v,stress,ev,backed,stable,i:indices[i],book:offer.book,choice:labels[i],e,n});
  });
 }
 const labels=[e.teams[0].name,...(e.sport==='soccer'?['Empate']:[]),e.teams[1].name];
 for(const offer of e.offers){
  if(!offer.book||offer.inPlay||offer.archive||offer.suspended)continue;
  add(offer,model(e.sport,...groups),model(e.sport,...short),offer.prices,labels,labels.map((_,i)=>i),e.sport==='football'?nflProjection(...groups)?.tie||0:0);
  const line=offer.totalMarket?.line;
  if(Number.isFinite(line)&&line>=0&&line%1===.5){
   const unit=e.sport==='soccer'?' goles':' puntos';
   const index=1000+Math.round(line*2)*2;
   add(offer,totalProbability(e.sport,groups,line),totalProbability(e.sport,short,line),offer.totalMarket.prices,['Más de '+line+unit,'Menos de '+line+unit],[index,index+1]);
  }
 }
 return picks.sort((a,b)=>Number(b.backed)-Number(a.backed)||(a.backed&&b.backed?b.stress-a.stress:0)||b.ev-a.ev);
}
export function totalResult(index,score){
 const line=Math.floor((index-1000)/2)/2;
 return index%2?score<line:score>line;
}
