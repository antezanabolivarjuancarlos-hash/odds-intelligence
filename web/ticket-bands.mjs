// Detect physical text bands before OCR. Vertical borders, solid dividers and empty
// areas of a long screenshot should not cause the price column to move between rows.
export function textBands(counts,width) {
 const results=[],threshold=Math.max(4,Math.round(width*.004));
 let start=-1,last=-1;
 for(let i=0;i<=counts.length+2;i++){
  const ink=counts[i]||0;
  if(ink>=threshold&&ink<width*.77){
   if(start===-1)start=i;
   last=i;
  }else if(start!==-1&&i-last>=3){
   if(last-start>=4&&last-start<width*.24)results.push({y:start,h:last-start+1});
   start=-1;
  }
 }
 return results;
}
export function restoreBands(tsv,placements){
 return tsv.split('\n').map(line=>{
  const f=line.split('\t');
  if(f[0]!=='5')return '';
  const [x,y,w,h]=f.slice(6,10).map(Number);
  const band=placements.find(r=>r.top<=y+h/2&&r.bottom>y+h/2);
  if(!band||!w||!h)return '';
  const {scale,left,offset,y:original}=band;
  f.splice(6,4,Math.max(0,(x-offset)/scale+left),Math.max(0,(y-band.top)/scale+original),w/scale,h/scale);
  return f.join('\t');
 }).filter(Boolean).join('\n');
}
export function packedImage(source){
 const w=source.width,h=source.height;
 const cx=source.getContext('2d',{willReadFrequently:true});
 const pixels=cx.getImageData(0,0,w,h).data;
 const counts=new Uint32Array(h),lo=new Uint32Array(h).fill(w),hi=new Uint32Array(h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(pixels[(y*w+x)*4]>168)continue;
  counts[y]++;lo[y]=Math.min(lo[y],x);hi[y]=x;
 }
 const bands=textBands(counts,w);
 if(!bands.length||bands.length>100)return;
 const target=Math.min(42,Math.max(24,Math.sqrt(4800000/(bands.length*66))));
 const placements=[];
 let height=0,width=0;
 for(const band of bands){
  const {h:bh,y}=band;
  const left=Math.max(0,Math.min(...lo.subarray(y,y+bh))-3);
  const right=Math.min(w,Math.max(...hi.subarray(y,y+bh))+4);
  if(right-left<5)continue;
  const scale=Math.min(3,target/bh,1630/(right-left));
  const offset=18;
  const top=height+Math.ceil(target*.4),bottom=top+bh*scale;
  placements.push({...band,left,offset,top,bottom,scale,width:right-left});
  width=Math.max(width,Math.ceil((right-left)*scale)+36);
  height=Math.ceil(bottom+target*.4);
 }
 if(!placements.length||width*height>6100000)return;
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='white';ctx.fillRect(0,0,width,height);ctx.imageSmoothingQuality='high';
 // Boost weak grey text without erasing comma separators.
 ctx.filter='contrast(155%)';
 for(const r of placements)ctx.drawImage(source,r.left,r.y,r.width,r.h,r.offset,r.top,r.width*r.scale,r.h*r.scale);
 return {canvas,placements};
}
