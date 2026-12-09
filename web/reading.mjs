// Commit a completed refresh in one paint. Existing matches retain their order.
export function mergeCards(list,incoming){
 const next=new Map([...incoming.children].map(card=>[card.dataset.match,card]));
 const previous=[...list.children];
 const visible=previous.find(c=>c.getBoundingClientRect().bottom>0&&c.getBoundingClientRect().top<innerHeight&&next.has(c.dataset.match));
 const top=visible?.getBoundingClientRect().top;
 let anchor=visible;
 for(const card of previous){
  const replacement=next.get(card.dataset.match);
  if(!replacement){card.remove();continue}
  next.delete(card.dataset.match);
  if(card.matches(':focus-within')||card.querySelector('details[open]'))continue;
  card.replaceWith(replacement);
  if(card===visible)anchor=replacement;
 }
 for(const card of next.values())list.append(card);
 if(anchor&&top!==undefined){
  const shift=anchor.getBoundingClientRect().top-top;
  if(Math.abs(shift)>1)window.scrollBy({top:shift,behavior:'instant'});
 }
}
