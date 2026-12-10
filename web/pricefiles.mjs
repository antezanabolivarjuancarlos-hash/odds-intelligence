// The CSV may contain quoted names and fields containing commas.
export function csvRows(text){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];
  if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
  else if(!quoted&&(ch===','||ch==='\n')){row.push(cell.trim());cell='';if(ch==='\n'){rows.push(row);row=[]}}
  else cell+=ch;
 }
 if(cell||row.length){row.push(cell.trim());rows.push(row)}
 const header=rows.shift()||[];return rows.filter(r=>r.length===header.length).map(r=>Object.fromEntries(header.map((k,i)=>[k,r[i]])));
}
export const codes={'eng.1':'E0','eng.2':'E1','eng.3':'E2','eng.4':'E3','sco.1':'SC0','esp.1':'SP1','esp.2':'SP2','ger.1':'D1','ger.2':'D2','ita.1':'I1','ita.2':'I2','fra.1':'F1','fra.2':'F2','por.1':'P1','ned.1':'N1','bel.1':'B1','tur.1':'T1','gre.1':'G1'};
const extras={'bra.1':'Brazil','arg.1':'Argentina','mex.1':'Mexico','usa.1':'USA','swe.1':'Sweden','nor.1':'Norway','jpn.1':'Japan','den.1':'Denmark'};
const aliases={'caykur rizespor':'rizespor','manchester city':'man city','manchester united':'man united','leeds united':'leeds','newcastle united':'newcastle','west ham united':'west ham','nottingham forest':'nott m forest','tottenham hotspur':'tottenham','ipswich town':'ipswich','coventry city':'coventry','hull city':'hull','afc bournemouth':'bournemouth','brighton hove albion':'brighton','wolverhampton wanderers':'wolves','leicester city':'leicester','athletic club':'ath bilbao','atletico madrid':'ath madrid','internazionale':'inter','ac milan':'milan','bayern munich':'bayern munich','borussia dortmund':'dortmund','paris saint germain':'paris sg','flamengo':'flamengo rj','atletico mineiro':'atletico mg'};
export function name(v){const x=String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/^(fc|afc|cf) | (afc|fc|cf)$/g,'').trim();return aliases[x]||x}
export function day(row){const [d,m,y]=String(row.Date||'').split('/');return (y?.length===2?'20'+y:y)+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0')}
export function matchRow(rows,e){
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date(e.date));
 const found=rows.filter(r=>(r.Div?codes[e.slug]===r.Div:extras[e.slug]===r.Country)&&day(r)===date&&name(r.HomeTeam||r.Home)===name(e.teams[0].name)&&name(r.AwayTeam||r.Away)===name(e.teams[1].name));return found.length===1?found[0]:null;
}
const providers={B365:'bet365','1XB':'1xBet',BFD:'Betfred',BF:'Betfair',BMGM:'BetMGM',BV:'BetVictor',BW:'bwin',PP:'Paddy Power',SKB:'Sky Bet',WH:'William Hill',PS:'Pinnacle'};
export function quotes(row){
 return Object.entries(providers).map(([key,book])=>({book,prices:['H','D','A'].map(s=>Number(row[key+s]))})).filter(o=>o.prices.every(p=>Number.isFinite(p)&&p>1));
}
export function consensus(offers,i,excluded=''){
 const rest=offers.filter(o=>o.book.toLowerCase()!==excluded.toLowerCase()).map(o=>o.prices[i]).filter(p=>p>1).sort((a,b)=>a-b);
 if(rest.length<2)return null;const m=rest.length>>1;return rest.length%2?rest[m]:(rest[m-1]+rest[m])/2;
}
export function historical(rows,e){
 const before=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date(e.date));
 return e.teams.map(t=>rows.filter(r=>r.Div===codes[e.slug]&&day(r)<before&&r.FTHG!==''&&[r.HomeTeam,r.AwayTeam].some(v=>name(v)===name(t.name))).sort((a,b)=>day(b).localeCompare(day(a))).slice(0,10).map(r=>{const home=name(r.HomeTeam)===name(t.name);const get=k=>r[k]!=null&&r[k]!==''&&Number.isFinite(Number(r[k]))?Number(r[k]):null;return {shots:get(home?'HS':'AS'),corners:get(home?'HC':'AC'),xg:get(home?'HxG':'AxG'),against:get(home?'AxG':'HxG')};}));
}
export function feedName(e){return codes[e.slug]?'fixtures':extras[e.slug]?'extra':null}
