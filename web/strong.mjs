import {decimal,historyMarkets} from './trend-data.mjs';

// The ten-game trend list requires a complete sample. The interactive chart
// and the separate VIP screen can work with partial histories.
export function strongLines(e,series,players=[],inventory=false){
  const rows=[];
  for(const market of historyMarkets(e,series,players)){
    const {category,subject,label,logs,lines,binary}=market;
    if(!lines.length||market.player?.flag||logs.length!==10||logs.some(g=>!Number.isFinite(g.value)))continue;
    if(inventory){
      rows.push({category,subject,label,logs,binary,line:lines[0]});
      continue;
    }
    const options=[];
    for(const line of lines)for(const over of [true,false]){
      const flags=logs.map(g=>over?g.value>line:g.value<line),hits=flags.filter(Boolean).length;
      if(hits<8)continue;
      const p=hits/10,z=1.645;
      const bound=(p+z*z/20-z*Math.sqrt(p*(1-p)/10+z*z/400))/(1+z*z/10);
      const title=label+' · '+(binary?(over?'sí':'no'):(over?'más de ':'menos de ')+decimal(line));
      options.push({category,subject,label,title,hits,floor:Math.ceil(100/bound)/100,logs,flags,line,over});
    }
    options.sort((a,b)=>b.hits-a.hits||(a.over===b.over?(a.over?b.line-a.line:a.line-b.line):0));
    if(options.length)rows.push(options[0]);
  }
  return rows.sort((a,b)=>b.hits-a.hits||a.label.localeCompare(b.label,'es'));
}
