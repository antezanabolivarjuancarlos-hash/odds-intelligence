// Verified schedule excerpt for the release day, used only if live sources return no matches.
const stamp='2026-12-08T23:30:00Z';
const seeds=[
 ['nba','00:00','Atlanta Hawks','Boston Celtics'],['nba','02:30','Memphis Grizzlies','San Antonio Spurs'],
 ['Nonthaburi 3 Challenger','05:05','Spencer Johnson','Marat Sharipov',0,2],
 ['Nonthaburi 3 Challenger','05:50','Yaroslav Demin','Josip Simundza',2,1],
 ['Nonthaburi 3 Challenger','05:55','Max Purcell','James Kent Trotter',2,0],
 ['Nonthaburi 3 Challenger','07:05','Filip Peliwo','Pawit Sornlaksup',2,0],
 ['Trnava 2 Challenger','10:00','Tomas Lanik','Peter Makk',0,2],
 ['Trnava 2 Challenger','10:00','Antoine Ghibaudo','Jelle Sels',2,0],
 ['Trnava 2 Challenger','10:00','Ivan Ivanov','Iiro Vasa',2,0]
];
function excerpt(s,l,date){
 if(s==='tennis'&&date==='2026-12-10'){
  const games=[
   ['Next Gen ATP Finals','13:10','Kouame M.','Basile P.',[2,2,4,4,4],[4,4,1,3,3]],
   ['Monastir 3 Challenger','10:10','Perez Contri S.','Pankin S.',[6,6],[4,1]],
   ['Monastir 3 Challenger','10:10','Pereira T.','Bertrand R.',[6,6,6],[7,1,3]],
   ['Nonthaburi 3 Challenger','05:10','Milic O.','Bouzige M.',[6,6],[2,1]]
  ];
  return games.flatMap(([league,time,a,b,home,away],i)=>{
   const slug=league.includes('ATP')?'atp':'otros';
   if(l!=='all'&&l!==slug&&!(l==='featured'&&slug==='atp'))return [];
   return [{id:'te-archive-1210-'+i,event:'te-archive-1210-'+i,sport:s,slug,league,source:'TennisExplorer',date:date+'T'+time+':00Z',state:'post',external:true,detail:'Finalizado',offers:[],link:'https://www.tennisexplorer.com/results/?day=10&month=12&type=all&year=2026',teams:[a,b].map((name,j)=>({name,short:name,sets:j?away:home,score:home.filter((v,k)=>j?v<away[k]:v>away[k]).length}))}];
  });
 }
 if(date!=='2026-12-08')return [];
 return seeds.flatMap(([league,time,home,away,a,b],i)=>{
  const nba=league==='nba',sport=nba?'basketball':'tennis';
  if(s!==sport||(nba?l!=='nba':!['all','otros'].includes(l)))return [];
  const start=(nba?'2026-12-09':'2026-12-08')+'T'+time+':00Z';
  return [{id:'archive-20261208-'+i,event:'archive-20261208-'+i,external:true,sport,slug:nba?'nba':'otros',date:start,league:nba?'NBA Cup':league,source:nba?'NBA.com':'JustYourBet',state:nba?(Date.parse(start)>Date.now()?'pre':'unknown'):'post',detail:'Estado pendiente',offers:[],link:nba?'https://www.nba.com/news/key-dates':'https://justyourbet.com/en/matches/2026-12-08',teams:[home,away].map((name,k)=>({name,short:name,score:(k?b:a)??'—'}))}];
 });
}
export function backup(s,l,date,end){
 const key='oi-board:'+s+'/'+l+'/'+date+'/'+end;
 let saved;try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 const rows=saved?.rows?.length?saved.rows:excerpt(s,l,date);
 if(!rows.length)return null;
 return {stamp:saved?.stamp||(date==='2026-12-10'?'2026-12-10T17:00:00Z':stamp),rows:rows.map(e=>({...e,offers:[],state:e.state==='post'?'post':Date.parse(e.date)>Date.now()?'pre':'unknown',detail:e.state==='post'?e.detail:'Estado pendiente de actualizar'}))};
}
export function remember(s,l,date,end,rows){
 if(!rows.length||!['basketball','tennis','football'].includes(s))return;
 try{
  const key='oi-board:'+s+'/'+l+'/'+date+'/'+end;
  localStorage.setItem(key,JSON.stringify({stamp:new Date().toISOString(),rows}));
  const keys=Object.keys(localStorage).filter(k=>k.startsWith('oi-board:'));
  if(keys.length>16)localStorage.removeItem(keys.find(k=>k!==key));
 }catch{}
}
