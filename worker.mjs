const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
async function ledger(request,bucket){
 const token=request.headers.get('X-Pick-Device')||'';
 if(!/^[0-9a-f]{64}$/.test(token))return reply({},403);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 const prefix='devices/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')+'/';
 if(!bucket)return reply({error:'Almacenamiento no disponible'},503);
 if(request.method==='GET'){
 let cursor,rows=[];
 do{let page=await bucket.list({prefix,include:['customMetadata'],cursor});for(const item of page.objects){if(item.customMetadata?.data)rows.push(JSON.parse(item.customMetadata.data))}cursor=page.truncated?page.cursor:undefined}while(cursor);
 const merged=new Map();for(const x of rows){let k=x.sport+x.id+'/'+x.index;if(!merged.has(k)||x.result!=null)merged.set(k,x)}return reply([...merged.values()].sort((a,b)=>a.stamp.localeCompare(b.stamp)));
 }
 if(request.method!=='POST'||request.headers.get('Origin')!==new URL(request.url).origin)return reply({},403);
 const body=await request.text();if(body.length>2500)return reply({},413);let raw;try{raw=JSON.parse(body)}catch{return reply({},400)}
 if(!raw||!/^\d{1,14}$/.test(raw.id)||!['soccer','basketball','football'].includes(raw.sport)||!([0,1,2].includes(raw.index)||(Number.isInteger(raw.index)&&raw.index>=1000&&raw.index<=5000))||!(raw.price>1&&raw.price<10000)||!(raw.p>0&&raw.p<1)||!Number.isFinite(Date.parse(raw.stamp)))return reply({},400);
 let item={};for(let k of ['id','sport','index','price','p','stamp','choice','match','book','result'])item[k]=raw[k];if(['choice','match','book'].some(k=>typeof item[k]!=='string'||item[k].length>180)||!(item.result===null||(item.sport==='football'&&item.result===0)||item.result===-1||item.result===item.price-1))return reply({},400);
 let key=prefix+item.sport+'/'+item.id+'/'+item.index,original=await bucket.get(key+'/open');if(original){let saved=await original.json();if(item.result!==null){const end={...saved,result:item.result===0?0:item.result<0?-1:saved.price-1};await saveRecord(bucket,key+'/settled',end)}}else{const end=item.result;item.result=null;await saveRecord(bucket,key+'/open',item);if(end!==null)await saveRecord(bucket,key+'/settled',{...item,result:end})}
 return reply({ok:true});
}
async function saveRecord(bucket,key,item){let data=JSON.stringify(item);return bucket.put(key,data,{onlyIf:{etagDoesNotMatch:'*'},customMetadata:{data}})}
async function externalSource(path){
 const league=path.match(/^openliga\/(bl[123])\/(20\d{2})$/);
 const open=path.match(/^openfootball\/(20\d{2}-\d{2})\/((?:en|es|de|it|fr)\.[12])$/);
 if(open){
  const url='https://raw.githubusercontent.com/openfootball/football.json/master/'+open[1]+'/'+open[2]+'.json';
  try{const r=await fetch(url,{signal:AbortSignal.timeout(7000),cf:{cacheTtl:3600}});if(!r.ok)return reply({},502);
   const d=await r.json();return reply({matches:(d.matches||[]).filter(m=>m.score?.ft?.length===2)});
  }catch{return reply({},503)}
 }
 const official=path==='nba-report';
 if(!league&&!official)return reply({},404);
 const url=official?'https://www.nba.com/players/injury-report':'https://api.openligadb.de/getmatchdata/'+league[1]+'/'+league[2];
 try{
 const res=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!res.ok)return reply({},502);
 if(official){
 const html=await res.text(),items=[];
 for(const m of html.matchAll(/https:\/\/ak-static\.cms\.nba\.com\/referee\/injury\/Injury-Report_(\d{4}-\d{2}-\d{2})_(\d{2})_(\d{2})(AM|PM)\.pdf/gi)){
 const h=Number(m[2])%12+(m[4].toUpperCase()==='PM'?12:0);
 items.push({url:m[0],date:m[1],clock:m[2]+':'+m[3]+' '+m[4],sort:m[1]+' '+String(h).padStart(2,'0')+m[3]});
 }
 return reply(items.sort((a,b)=>b.sort.localeCompare(a.sort))[0]||{},items.length?200:503);
 }
 const list=await res.json();
 const team=t=>({teamId:t.teamId,teamName:t.teamName,shortName:t.shortName});
 return reply({checked:new Date().toISOString(),games:list.map(g=>{let result=g.matchIsFinished&&g.matchResults?.find(x=>x.resultTypeID===2);return {date:g.matchDateTimeUTC,home:team(g.team1),away:team(g.team2),final:result?[result.pointsTeam1,result.pointsTeam2]:null}})});
 }catch{return reply({},503)}
}
const forecastCache=new Map();
async function forecast(query){
 const city=query.get('city')||'',country=query.get('country')||'',kickoff=Date.parse(query.get('kickoff'));
 if(city.length>90||!city.trim()||!/^([A-Z]{2})$/.test(country)||!Number.isFinite(kickoff)||kickoff<Date.now()-3600000||kickoff>Date.now()+15*86400000)return reply({},400);
 const key=[country,city,kickoff].join('|'),cached=forecastCache.get(key);if(cached&&Date.now()-cached.at<900000)return reply(cached.data);
 async function read(url){const r=await fetch(url,{signal:AbortSignal.timeout(12000),cf:{cacheTtl:600,cacheEverything:true}});if(!r.ok)throw Error();return r.json()}
 try{
  const geo=await read('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:city,count:'10',language:'en',countryCode:country}));
  const places=(geo.results||[]).filter(v=>v.country_code===country&&v.name.toLowerCase()===city.toLowerCase()).sort((a,b)=>(b.population||0)-(a.population||0));
  if(!places.length||(places.length>1&&(places[0].population||0)<3*(places[1].population||1)))return reply({},404);
  const place=places[0],hour=new Date(Math.round(kickoff/3600000)*3600000).toISOString().slice(0,13)+':00',day=hour.slice(0,10);
  const w=await read('https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude:String(place.latitude),longitude:String(place.longitude),hourly:'temperature_2m,precipitation_probability,wind_speed_10m',timezone:'GMT',start_date:day,end_date:day}));
  const idx=w.hourly?.time?.indexOf(hour),temp=w.hourly?.temperature_2m?.[idx],rain=w.hourly?.precipitation_probability?.[idx],wind=w.hourly?.wind_speed_10m?.[idx];
  if(![temp,rain,wind].every(Number.isFinite))return reply({},404);const data={city:place.name,temp,rain,wind,hour};forecastCache.set(key,{data,at:Date.now()});if(forecastCache.size>200)forecastCache.delete(forecastCache.keys().next().value);return reply(data);
 }catch{return reply({},503)}
}
async function refereeList(league){
 if(!['premier-league','la-liga','serie-a','ligue-1','bundesliga'].includes(league))return reply({},404);
 try{const r=await fetch('https://www.referee.observer/fixtures/'+league,{signal:AbortSignal.timeout(8000),cf:{cacheTtl:300}});if(!r.ok)throw Error();
 const rows=[];
 for(const p of (await r.text()).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)){
  const clean=p[1].replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&(?:nbsp|#160);/g,' ').trim();
  const m=clean.match(/^(.{2,60}?) \([^)]*\) will referee (.{1,90}?) vs (.{1,90}?) on [A-Za-z]+, (\d{1,2} [A-Za-z]+ \d{4})\b/);
  if(m&&Number.isFinite(Date.parse(m[4]+' UTC')))rows.push({ref:m[1],home:m[2],away:m[3],day:new Date(m[4]+' UTC').toISOString().slice(0,10)});
 }
 return reply({rows});
 }catch{return reply({},503)}
}
async function appointments(){
 try{
 const res=await fetch('https://sport-news.co.uk/referees/',{signal:AbortSignal.timeout(9000),cf:{cacheTtl:300,cacheEverything:true}});if(!res.ok)throw Error();
 const html=await res.text(),rows=[];
 for(const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
  const date=row.match(/datetime=['"]([^'"]+)['"]/i)?.[1],match=row.match(/href=['"]\/match\/[^'"]+['"][^>]*>([^<>]+)<\/a>/i)?.[1],ref=row.match(/href=['"]\/referees\/[^'"]+['"][^>]*>([^<>]+)<\/a>/i)?.[1];
  if(!date||!match||!ref)continue;const [home,away]=match.replaceAll('&amp;','&').split(' v ');if(home&&away)rows.push({date,home,away,ref});
 }
 return reply({rows,checked:new Date().toISOString()});
 }catch{return reply({},503)}
}
async function availability(){
 try{const r=await fetch('https://fantasy.premierleague.com/api/bootstrap-static/',{signal:AbortSignal.timeout(10000),cf:{cacheTtl:180,cacheEverything:true}});if(!r.ok)throw Error();const d=await r.json();
 const teams=d.teams.map(t=>({name:t.name,code:t.short_name,players:d.elements.filter(x=>x.team===t.id&&['i','s','u','d'].includes(x.status)&&x.news&&x.news_added&&Date.now()-Date.parse(x.news_added)<28*86400000).map(x=>({name:x.first_name+' '+x.second_name,status:x.status,date:x.news_added}))}));
 return reply({teams,checked:new Date().toISOString()})}catch{return reply({},503)}
}
const fileCache=new Map();
async function footballFile(path){
 const season=path.match(/^season\/(\d{4})\/(E[0-3]|SC0|SP[12]|D[12]|I[12]|F[12]|P1|N1|B1|T1|G1)$/);
 const file=path==='fixtures'?'fixtures.csv':path==='extra'?'new_league_fixtures.csv':season?'mmz4281/'+season[1]+'/'+season[2]+'.csv':null;
 if(!file)return reply({},404);
 const cached=fileCache.get(file);if(cached&&Date.now()-cached.at<300000)return reply(cached.data);
 try{const url='https://www.football-data.co.uk/'+file;const r=await fetch(url,{signal:AbortSignal.timeout(16000)});if(!r.ok)return reply({},502);
 const csv=await r.text();if(!csv.slice(0,90).includes('Date,'))return reply({},502);
 const data={url,csv,modified:r.headers.get('last-modified'),checked:new Date().toISOString()};fileCache.set(file,{data,at:Date.now()});if(fileCache.size>60)fileCache.delete(fileCache.keys().next().value);return reply(data);
 }catch{return reply({},503)}
}
const recordCache=new Map();
async function resultArchive(kind,year){
 const key=kind+'/'+year,old=recordCache.get(key);
 if(old&&Date.now()-old.at<900000)return reply(old.payload);
 const nfl=kind==='nfl',url=nfl?'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv':'https://raw.githubusercontent.com/martj42/international_results/master/results.csv';
 try{const res=await fetch(url,{signal:AbortSignal.timeout(10000),cf:{cacheTtl:900}});if(!res.ok)throw Error();
  const [header,...rows]=(await res.text()).trim().split(/\r?\n/);
  if(!header.includes('away_team')||!header.includes('home_score'))throw Error();
  const recent=rows.filter(line=>{const y=Number(line.slice(0,4));return y>=year-2&&y<=year});
  if(!recent.length)throw Error();
  const payload={csv:[header,...recent].join('\n')};recordCache.set(key,{at:Date.now(),payload});if(recordCache.size>8)recordCache.delete(recordCache.keys().next().value);return reply(payload);
 }catch{
  if(nfl&&[2026,2027].includes(year)&&typeof assets!=='undefined'&&assets['nfl-season.json'])return reply(JSON.parse(assets['nfl-season.json'][1]));
  return reply({},503)
 }
}
const leagueCache=new Map();
function boardDates(date){
 const stamp=Date.parse(date+'T12:00:00Z');
 return [-1,1].map(n=>new Date(stamp+n*86400000).toISOString().slice(0,10).replaceAll('-','')).join('-');
}
async function scanLeague(slug,date){
 const key=slug+date,old=leagueCache.get(key);if(old&&Date.now()-old.at<old.ttl)return old.value;
 try{const r=await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/'+slug+'/scoreboard?dates='+boardDates(date)+'&limit=1000',{signal:AbortSignal.timeout(6500),cf:{cacheTtl:25}});
  if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.events))throw Error();
  const events=d.events.map(e=>({id:e.id,uid:e.uid,date:e.date,season:e.season,links:e.links?.slice(0,1),competitions:(e.competitions||[]).map(c=>({id:c.id,date:c.date,status:c.status,venue:c.venue,neutralSite:c.neutralSite,odds:c.odds,competitors:c.competitors?.map(v=>({id:v.id,homeAway:v.homeAway,score:v.score,team:{displayName:v.team?.displayName,abbreviation:v.team?.abbreviation,logo:v.team?.logo}}))}))}));
  const value={slug,events};leagueCache.set(key,{at:Date.now(),ttl:events.length?30000:600000,value});if(leagueCache.size>1200)leagueCache.delete(leagueCache.keys().next().value);return value;
 }catch{return {slug,error:true}}
}
async function scanBatch(date,index){
 const clubs=[...new Set(JSON.parse(assets['catalog.json'][1]).map(c=>c.slug))].slice(index*10,index*10+10);
 if(!clubs.length)return reply({},404);return reply({groups:await Promise.all(clubs.map(c=>scanLeague(c,date)))});
}
async function worldEvents(date,sport='Soccer'){
 try{const r=await fetch('https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d='+date+'&s='+sport,{signal:AbortSignal.timeout(8000),cf:{cacheTtl:45}});if(!r.ok)throw Error();const d=await r.json();if(!Object.hasOwn(d,'events'))throw Error();return reply({events:d.events||[]})}catch{return reply({},503)}
}
async function explorer(date,results=false){
 const [year,month,d]=date.split('-');
 const url='https://www.tennisexplorer.com/'+(results?'results':'matches')+'/?day='+d+'&month='+month+'&type=all&year='+year;
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(9500),cf:{cacheTtl:180}});
  if(!res.ok)throw Error();const html=await res.text();
  const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
  const cell=(s,key)=>{for(const m of s.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)){const cls=m[1].match(/class\s*=\s*["']([^"']*)/i)?.[1]||'';if(cls.split(/\s+/).includes(key))return clean(m[2])}return ''};
  const hour=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Prague',hour:'2-digit',hourCycle:'h23'});
  const offset=Number(hour.format(new Date(date+'T12:00:00Z')))-12;
  const events=[];let league='',first=null;
  for(const row of html.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)){
   const id=row[1].match(/\bid=["']([^"']+)["']/i)?.[1];
   const name=cell(row[2],'t-name');
   if(/\bflags\b|class=["'][^"']*\bhead\b/.test(row[1])&&name){league=name;first=null;continue}
   if(!name)continue;
   if(first&&(id===first.id+'b'||(!id&&!cell(row[2],'time')))){
    const away=cell(row[2],'result'),done=results&&/^[0-3]$/.test(first.score)&&/^[0-3]$/.test(away)&&first.score!==away;
    if(!results||done)events.push({idEvent:first.id,strLeague:league,strHomeTeam:first.name,strAwayTeam:name,strTimestamp:first.date,...(done?{strStatus:'FT',intHomeScore:first.score,intAwayScore:away}:{})});
    first=null;continue;
   }
   const time=cell(row[2],'time').match(/\b\d{2}:\d{2}\b/)?.[0];
   first=id&&time&&{id,name,score:cell(row[2],'result'),date:new Date(Date.parse(date+'T'+time+':00Z')-offset*3600000).toISOString()};
  }
  if(!events.length)throw Error();return reply({events,url});
 }catch{return reply({},503)}
}
const tennisArchiveCache=new Map();
async function tennisArchive(year,tour){
 const key=year+'/'+tour,old=tennisArchiveCache.get(key);
 if(old&&Date.now()-old.time<3600000)return reply(old.data);
 const suffix={atp:'',wta:'_wta',challenger:'_challenger'}[tour];
 try{
  const r=await fetch('https://stats.tennismylife.org/data/'+year+suffix+'.csv',{signal:AbortSignal.timeout(8000),cf:{cacheTtl:3600}});
  if(!r.ok)throw Error();const lines=(await r.text()).trim().split(/\r?\n/);
  const split=s=>(s.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)||[]).map(v=>v.replace(/,$/,'').replace(/^"|"$/g,'').replace(/""/g,'"'));
  const header=split(lines.shift().replace(/^\uFEFF/,''));
  const cols=['tourney_date','winner_name','loser_name','score','tourney_name','match_num'].map(k=>header.indexOf(k));
  if(cols.some(i=>i<0))throw Error();
  for(const name of ['w_ace','l_ace','w_df','l_df','w_bpFaced','w_bpSaved','l_bpFaced','l_bpSaved'])cols.push(header.indexOf(name));
  const matches=lines.map(s=>{const cells=split(s);return cols.map(i=>cells[i])}).filter(v=>/^\d{8}$/.test(v[0])&&v[1]&&v[2]&&/^\d+-\d+/.test(v[3])&&!/RET|W\/O|DEF|ABD/i.test(v[3]));
  if(!matches.length)throw Error();
  const data={matches};if(tennisArchiveCache.size>=9)tennisArchiveCache.delete(tennisArchiveCache.keys().next().value);
  tennisArchiveCache.set(key,{time:Date.now(),data});return reply(data);
 }catch{return reply({},503)}
}

const bookCache=new Map();
async function regionalLines(u,env){
 const key=env.ODDS_API_IO_KEY;
 if(!key)return reply({offers:[],props:[],status:'unconfigured'});
 const [home,away,sport,date]=['home','away','sport','date'].map(k=>u.searchParams.get(k)||'');
 const sports={soccer:'football',basketball:'basketball',football:'american-football',tennis:'tennis'};
 if(!sports[sport]||!home||!away||home.length>100||away.length>100||!(Date.parse(date)>Date.now()))return reply({},400);
 const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 async function read(path,params,ttl){
  const url=new URL('https://api.odds-api.io/v3/'+path);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  const id=url.href,old=bookCache.get(id);if(old&&Date.now()-old.at<ttl)return old.value;
  url.searchParams.set('apiKey',key);
  const r=await fetch(url,{signal:AbortSignal.timeout(4500)});if(!r.ok)throw Error();
  const value=await r.json();if(bookCache.size>=300)bookCache.delete(bookCache.keys().next().value);
  bookCache.set(id,{at:Date.now(),value});return value;
 }
 try{
  const [catalog,events]=await Promise.all([read('bookmakers',{},3600000),read('events/search',{query:home,status:'upcoming'},180000)]);
  const priority=['1xbet','metabet','micasino','micasinocom','bet365','pinnacle','betfair','draftkings','fanduel','williamhill','bwin','betway','unibet','betmgm'];
  const available=catalog.map(b=>typeof b==='string'?b:b.name).filter(n=>typeof n==='string'&&n.trim());
  const order=n=>priority.includes(norm(n))?priority.indexOf(norm(n)):priority.length;
  const books=[...new Set(available)].sort((a,b)=>order(a)-order(b)).slice(0,10);
  const ev=events.find(x=>x.sport?.slug===sports[sport]&&norm(x.home)===norm(home)&&norm(x.away)===norm(away)&&Math.abs(Date.parse(x.date)-Date.parse(date))<=1800000);
  const offers=[],props=[],specials=[];
  if(ev&&books.length){
   const data=await read('odds',{eventId:ev.id,bookmakers:books.join(',')},60000);
   for(const [book,markets] of Object.entries(data.bookmakers||{}))for(const m of markets){
    if(!books.some(n=>norm(n)===norm(book))||!Number.isFinite(Date.parse(m.updatedAt))||Date.now()-Date.parse(m.updatedAt)>3600000||Date.parse(m.updatedAt)>Date.now())continue;
    for(const v of m.odds||[]){
     const quoteTime=m.updatedAt,prices=[Number(v.home),...(sport==='soccer'?[Number(v.draw)]:[]),Number(v.away)];
     if(m.suspended||m.isSuspended||v.suspended||v.isSuspended)continue;
     if(m.name==='ML'&&prices.every(x=>x>1))offers.push({book,prices,quoteTime});
     if(m.name==='Spread'&&sport!=='tennis'&&v.hdp!=null&&String(v.hdp).trim()&&Number.isInteger(Number(v.hdp)*2)&&Number(v.home)>1&&Number(v.away)>1)
      offers.push({book,prices:[],handicap:{line:Number(v.hdp),prices:[Number(v.home),Number(v.away)]},quoteTime});
     const line=Number(v.hdp),pair=[Number(v.over),Number(v.under)];
     if(!(line>=0&&line%1===.5&&pair.every(x=>x>1)))continue;
     const marketName=m.name.toLowerCase().trim();
     const special={'total shots':['shots',-1],'total shots on target':['target',-1],'total yellow cards':['yellow',-1],'total fouls':['fouls',-1],'total offsides':['offsides',-1],'total corners':['corners',-1],'corners totals':['corners',-1],'home team total corners':['corners',0],'away team total corners':['corners',1],'home team total goals':['goals',0],'away team total goals':['goals',1],'home team total points':['points',0],'away team total points':['points',1]}[marketName];
     if(special)specials.push({book,quoteTime,key:special[0],side:special[1],line,prices:pair});
     if(sport==='tennis'&&['total games','total sets','games totals','sets totals'].includes(marketName)){
      specials.push({book,quoteTime,key:marketName.includes('games')?'games':'sets',side:-1,line,prices:pair});
     }
     if(m.name==='Totals'&&sport!=='tennis')offers.push({book,prices:[],totalMarket:{line,prices:pair},quoteTime});
     const stat={'Player Props - Shots':'shots','Player Props - Shots on Target':'target','Player Props - Passing Yards':'passYds','Player Props - Receiving Yards':'recYds','Player Props - Rushing Yards':'rushYds','Player Props - Points':'pts','Player Props - Rebounds':'reb','Player Props - Assists':'ast','Player Props - Threes':'three','Player Props - Points + Rebounds + Assists':'pra'}[m.name];
     if(stat&&v.label)props.push({book,quoteTime,stat,player:v.label,line,prices:pair});
    }
   }
  }
  return reply({offers,props,specials,status:ev?'matched':'unmatched'});
 }catch{return reply({offers:[],props:[]},503)}
}

const trialDuration=48*3600000;
const hasAccess=state=>['owner','paid','active'].includes(state);
const ownerCache=new WeakMap();
const normalizeMail=value=>String(value||'').trim().toLowerCase();
async function accountDigest(value){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

// The hosted sign-in supplies identity. A private invitation can bind once to
// exactly one site-scoped user ID. The browser cannot select or change the role.
async function isOwner(request,env,account){
 const fixed=String(env.JC_OWNER_ACCOUNT_REF||'').trim();
 if(fixed)return /^[0-9a-f]{64}$/.test(fixed)&&fixed===account;
 const invite=normalizeMail(env.JC_OWNER_EMAIL);
 if(!/^[^\s,@]+@[^\s,@]+\.[^\s,@]+$/.test(invite)||!env.BUCKET)return false;
 const key='access/creator/'+await accountDigest('creator-v1/'+invite);
 const cached=ownerCache.get(env.BUCKET);
 if(cached?.key===key&&cached.until>Date.now())return cached.account===account;
 let binding=await env.BUCKET.head(key);
 if(!binding&&normalizeMail(request.headers.get('oai-authenticated-user-email'))===invite){
  // Conditional creation is atomic even on concurrent sign-ins. Read back
  // the actual winner, including when the conditional write was declined.
  await env.BUCKET.put(key,'1',{onlyIf:{etagDoesNotMatch:'*'},customMetadata:{account}});
  binding=await env.BUCKET.head(key);
  if(!binding?.customMetadata?.account)throw Error('No se pudo verificar el vínculo de la cuenta.');
 }
 const linked=binding?.customMetadata?.account;
 if(!/^[0-9a-f]{64}$/.test(linked||''))return false;
 ownerCache.set(env.BUCKET,{key,account:linked,until:Date.now()+60000});
 return linked===account;
}

function accessPage(status){
 const signed=status.state!=='anonymous';
 const owner=status.state==='owner';
 const msg={
  owner:'Acceso permanente desde cualquier dispositivo con tu cuenta de ChatGPT.',
  paid:'Tu cuenta tiene acceso habilitado.',
  anonymous:'Inicia sesión con ChatGPT para abrir tu cuenta.',
  new:'Activa tu prueba gratuita. Las 48 horas empiezan cuando pulses el botón.',
  active:'Tu acceso vence el '+new Date(status.until||0).toLocaleString('es-BO',{timeZone:'America/La_Paz'})+' (Bolivia).',
  expired:'Tu prueba de 48 horas terminó. El análisis está restringido para esta cuenta.',
  error:'No se pudo comprobar el acceso. Intenta de nuevo.'
 }[status.state];
 const action=!signed?'<a href="/signin-with-chatgpt?return_to=%2F" target="_top">Iniciar sesión con ChatGPT</a>':
  hasAccess(status.state)?'<a href="/">Abrir cartelera</a>':
  status.state==='new'?'<form method="post" action="/acceso"><button>Empezar mis dos días gratis</button></form>':
  status.state==='error'?'<a href="/">Reintentar</a>':'';
 const signout=signed?'<p><a class="switch-account" href="/signout-with-chatgpt?return_to=%2F" target="_top">Cambiar de cuenta</a></p>':'';
 const reference=status.account?'<details><summary>Referencia de cuenta</summary><code style="overflow-wrap:anywhere">'+status.account+'</code></details>':'';
 const title=owner?'Acceso de creador':'Mi acceso';
 return new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+' · Analista J.C.</title><link rel="stylesheet" href="/style.css"><main class="access"><h1>Analista J.C.</h1><article class="panel"><h2>'+title+'</h2><p>'+msg+'</p>'+action+signout+reference+'</article></main></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private, no-store','Vary':'Cookie'}});
}
async function trialAccess(request,env,start=false){
 const id=request.headers.get('oai-authenticated-user-id')?.trim();
 if(!id)return {state:'anonymous'};
 try{
  const account=await accountDigest(id);
  const paid=String(env.JC_PAID_ACCOUNT_REFS||'').split(',').some(k=>k.trim()===account);
  try{
   if(await isOwner(request,env,account))return {state:'owner'};
  }catch{
   // Binding errors never create a new privilege or consume the owner's trial.
   if(!paid&&normalizeMail(env.JC_OWNER_EMAIL)===normalizeMail(request.headers.get('oai-authenticated-user-email')))return {state:'error'};
  }
  if(paid)return {state:'paid',account};
  const key='accounts/'+account+'/trial';
  let record=await env.BUCKET.head(key);
  if(!record&&start){await env.BUCKET.put(key,'1',{onlyIf:{etagDoesNotMatch:'*'}});record=await env.BUCKET.head(key)}
  if(!record)return {state:'new',account};
  const until=new Date(record.uploaded).getTime()+trialDuration;
  if(!Number.isFinite(until))return {state:'error'};
  return {state:Date.now()<until?'active':'expired',until,account};
 }catch{return {state:'error'}}
}

// Only static OCR dependencies. Never forward the client's URL, body, headers or identity.
const readerAssets={
 'tesseract.min.js':['tesseract.js@7.0.0/dist/','000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e'],
 'worker.min.js':['tesseract.js@7.0.0/dist/','576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d'],
 'tesseract-core-lstm.js':['tesseract.js-core@7.0.0/','6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85'],
 'tesseract-core-lstm.wasm':['tesseract.js-core@7.0.0/','66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3'],
 'spa.traineddata.gz':['@tesseract.js-data/spa@1.0.0/4.0.0_best_int/']
};
async function readerAsset(file){
 if(!Object.hasOwn(readerAssets,file))return reply({},404);
 const [dir,hash]=readerAssets[file];
 const type=file.endsWith('.js')?'application/javascript':file.endsWith('.wasm')?'application/wasm':'application/octet-stream';
 for(const origin of ['https://cdn.jsdelivr.net/npm/','https://unpkg.com/']){
  try{
   const r=await fetch(origin+dir+file,{signal:AbortSignal.timeout(11500),cf:{cacheTtl:86400}});
   if(!r.ok)continue;
   const bytes=await r.arrayBuffer();
   if(hash){
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')!==hash)continue;
   }else if(bytes.byteLength<50000||new Uint8Array(bytes)[0]===60)continue;
   return new Response(bytes,{headers:{'Content-Type':type,'Cache-Control':'private, max-age=604800','X-Content-Type-Options':'nosniff'}});
  }catch{}
 }
 return reply({error:'Lector no disponible'},503);
}
export default {async fetch(request,env){
 const u=new URL(request.url),path=u.pathname;
 if(!['/style.css','/manifest.webmanifest','/icon192.png','/icon512.png','/favicon.ico'].includes(path)){
  const start=path==='/acceso'&&request.method==='POST';
  if(start&&request.headers.get('Origin')!==u.origin)return reply({},403);
  const access=await trialAccess(request,env,start);
  const permitted=hasAccess(access.state);
  if(start&&permitted)return Response.redirect(u.origin+'/',303);
  if(path==='/api/access')return reply(access);
  if(path==='/acceso'||(!permitted&&['/','/index.html'].includes(path)))return accessPage(access);
  if(!permitted)return reply({error:'Acceso restringido',state:access.state},access.state==='error'?503:access.state==='anonymous'?401:403);
 }
 if(u.pathname==='/api/regional-lines')return regionalLines(u,env);if(u.pathname==='/api/ledger')return ledger(request,env.BUCKET);
 if(request.method!=='GET')return new Response(null,{status:405});
 if(path.startsWith('/ocr/'))return readerAsset(path.slice(5));
 const scan=u.pathname.match(/^\/api\/league-scan\/(20\d{2}-\d{2}-\d{2})\/(\d{1,2})$/);if(scan)return scanBatch(scan[1],Number(scan[2]));
 const fm=u.pathname.match(/^\/api\/fotmob-day\/(20\d{2}-\d{2}-\d{2})$/);
 if(fm){try{const r=await fetch('https://www.fotmob.com/api/data/matches?date='+fm[1].replaceAll('-','')+'&timezone=America%2FLa_Paz',{signal:AbortSignal.timeout(8500),cf:{cacheTtl:60}});
  if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.leagues))throw Error();return reply({leagues:d.leagues.map(({id,name,ccode,matches})=>({id,name,ccode,matches:(matches||[]).map(({id,home,away,status})=>({id,home,away,status}))}))});
 }catch{return reply({},503)}}
 if(u.pathname==='/api/openliga-round'){const groups=await Promise.allSettled(['bl1','bl2','bl3','dfb'].map(async l=>{
  const r=await fetch('https://api.openligadb.de/getmatchdata/'+l,{signal:AbortSignal.timeout(6500),cf:{cacheTtl:900}});if(!r.ok)throw Error();const rows=await r.json();if(!Array.isArray(rows))throw Error();return rows;
 }));const good=groups.filter(x=>x.status==='fulfilled');return good.length?reply({events:good.flatMap(x=>x.value),partial:good.length!==groups.length}):reply({},503)}
 const officialMatch=u.pathname.match(/^\/api\/match-official\/(sofa|fotmob)\/(\d{1,14})$/);
 if(officialMatch){
  const [,source,id]=officialMatch;
  const endpoint=source==='sofa'?'https://www.sofascore.com/api/v1/event/'+id:'https://www.fotmob.com/api/data/matchDetails?matchId='+id;
  try{const r=await fetch(endpoint,{signal:AbortSignal.timeout(5000),cf:{cacheTtl:600}});if(!r.ok)throw Error();
   const d=await r.json(),official=source==='sofa'?d.event?.referee:d.content?.matchFacts?.infoBox?.Referee;
   const ref=official?.name||official?.text;if(typeof ref!=='string'||!ref.trim())return reply({ref:null});
   return reply({ref:ref.trim()});
  }catch{return reply({},503)}
 }
 const history=u.pathname.match(/^\/api\/past-games\/(sofa|fotmob|db)\/(\d{1,14})$/);
 if(history){
  const [,provider,id]=history;
  const endpoints={
   sofa:'https://www.sofascore.com/api/v1/team/'+id+'/events/last/0',
   fotmob:'https://www.fotmob.com/api/data/teams?id='+id,
   db:'https://www.thesportsdb.com/api/v1/json/123/eventslast.php?id='+id
  };
  try{
   const r=await fetch(endpoints[provider],{signal:AbortSignal.timeout(6500),cf:{cacheTtl:900}});
   if(!r.ok)throw Error();
   const d=await r.json();
   if(provider==='sofa'){
    const events=(d.events||[]).filter(x=>x.status?.type==='finished').map(x=>({
     id:x.id,start:x.startTimestamp,code:x.status?.code,detail:x.status?.description,
     teams:[x.homeTeam,x.awayTeam].map(t=>({id:t?.id,name:t?.name})),scores:[x.homeScore,x.awayScore]
    }));
    return reply({events});
   }
   if(provider==='fotmob'){
    const entries=d.fixtures?.allFixtures?.fixtures||d.fixtures?.allFixtures;
    if(!Array.isArray(entries))throw Error();
    return reply({events:entries.filter(x=>x.status?.finished).slice(-30).map(({id,home,away,status})=>({id,home,away,status}))});
   }
   return reply({events:(d.results||[]).map(x=>({id:x.idEvent,date:x.strTimestamp||x.dateEvent,status:x.strStatus,
    teams:[x.idHomeTeam,x.idAwayTeam].map((id,i)=>({id,name:i?x.strAwayTeam:x.strHomeTeam})),scores:[x.intHomeScore,x.intAwayScore]}))});
  }catch{return reply({},503)}
 }
 const sfstats=u.pathname.match(/^\/api\/sofa-stats\/(\d{1,14})$/);
 if(sfstats){try{const r=await fetch('https://www.sofascore.com/api/v1/event/'+sfstats[1]+'/statistics',{signal:AbortSignal.timeout(6500),cf:{cacheTtl:45}});if(!r.ok)throw Error();const d=await r.json();const all=d.statistics?.find(x=>x.period==='ALL');if(!all)throw Error();return reply({stats:all.groups.flatMap(g=>g.statisticsItems||[]).filter(x=>x.name&&x.home!=null&&x.away!=null).map(({name,home,away})=>({name,home,away}))})}catch{return reply({},503)}}
 const soccerDay=u.pathname.match(/^\/api\/soccer-day\/(20\d{2}-\d{2}-\d{2})$/);
 if(soccerDay){try{
  const r=await fetch('https://www.sofascore.com/api/v1/sport/football/scheduled-events/'+soccerDay[1],{signal:AbortSignal.timeout(7500),cf:{cacheTtl:40}});
  if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.events))throw Error();
  return reply({events:d.events.map(({id,startTimestamp,tournament,homeTeam,awayTeam,homeScore,awayScore,status,startTimeTBD})=>({id,startTimestamp,startTimeTBD,tournament:{id:tournament?.uniqueTournament?.id||tournament?.id,name:tournament?.uniqueTournament?.name||tournament?.name,country:tournament?.category?.name},teams:[homeTeam,awayTeam].map(t=>({id:t?.id,name:t?.name})),scores:[homeScore?.current,awayScore?.current],status:status?.type,detail:status?.description}))});
 }catch{return reply({},503)}}
 const season=u.pathname.match(/^\/api\/tennis-season\/(20\d{2})\/(atp|wta|challenger)$/);if(season)return tennisArchive(season[1],season[2]);
 const te=u.pathname.match(/^\/api\/tennis-explorer\/(20\d{2}-\d{2}-\d{2})$/);if(te)return explorer(te[1],u.searchParams.get('results')==='1');
 const dbTennis=u.pathname.match(/^\/api\/tennis-db\/(20\d{2}-\d{2}-\d{2})$/);
 if(dbTennis)return worldEvents(dbTennis[1],'Tennis');
 const nba=u.pathname.match(/^\/api\/nba-calendar\/(20\d{2}-\d{2}-\d{2})\/(20\d{2}-\d{2}-\d{2})$/);
 if(nba){try{
  const r=await fetch('https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json',{signal:AbortSignal.timeout(9000),cf:{cacheTtl:180}});
  if(!r.ok)throw Error();const days=(await r.json()).leagueSchedule?.gameDates;if(!Array.isArray(days))throw Error();
  const from=Date.parse(nba[1]+'T04:00:00Z'),to=Date.parse(nba[2]+'T04:00:00Z')+86400000;
  return reply({games:days.flatMap(d=>d.games||[]).filter(g=>{const t=Date.parse(g.gameDateTimeUTC);return t>=from&&t<to})});
 }catch{return reply({},503)}}
 const tennis=u.pathname.match(/^\/api\/tennis-day\/(20\d{2}-\d{2}-\d{2})$/);
 if(tennis){try{const r=await fetch('https://www.sofascore.com/api/v1/sport/tennis/scheduled-events/'+tennis[1],{signal:AbortSignal.timeout(7500),cf:{cacheTtl:30}});if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.events))throw Error();return reply({events:d.events.map(({id,startTimestamp,tournament,homeTeam,awayTeam,homeScore,awayScore,status})=>({id,startTimestamp,tournament:{name:tournament?.name,category:{name:tournament?.category?.name}},homeTeam,awayTeam,homeScore,awayScore,status}))})}catch{return reply({},503)}}
 const house=u.pathname.match(/^\/api\/house\/(soccer|basketball|football)\/([a-z0-9._-]{1,60})\/(\d{1,12})\/(\d{1,12})$/);
 if(house){const [,sport,league,event,competition]=house;try{
  const base='https://sports.core.api.espn.com/v2/sports/'+sport+'/leagues/'+league+'/events/'+event+'/competitions/'+competition+'/odds';
  const r=await fetch(base+'?limit=30',{signal:AbortSignal.timeout(3500),cf:{cacheTtl:10}});if(!r.ok)throw Error();
  const data=await r.json();const items=await Promise.all((data.items||[]).slice(0,8).map(async x=>{
   if(x.provider)return x;
   const id=String(x.$ref||'').split('?')[0].match(/\/odds\/(\d+)$/)?.[1];
   if(!id)return null;
   try{const detail=await fetch(base+'/'+id,{signal:AbortSignal.timeout(1800),cf:{cacheTtl:10}});return detail.ok?await detail.json():null}catch{return null}
  }));return reply({items:items.filter(x=>x?.provider)});
 }catch{return reply({},503)}}
 const world=u.pathname.match(/^\/api\/world-events\/(20\d{2}-\d{2}-\d{2})$/);if(world)return worldEvents(world[1]);
 const records=u.pathname.match(/^\/api\/source\/records\/(nfl|international)\/(20\d{2})$/);
 if(records)return resultArchive(records[1],Number(records[2]));
 if(u.pathname.startsWith('/api/source/referees/'))return refereeList(u.pathname.split('/').pop());
 if(u.pathname==='/api/source/appointments')return appointments();
 if(u.pathname==='/api/source/weather')return forecast(u.searchParams);
 if(u.pathname==='/api/source/premier-availability')return availability();
 if(u.pathname.startsWith('/api/source/prices/'))return footballFile(u.pathname.slice('/api/source/prices/'.length));
 if(u.pathname.startsWith('/api/source/'))return externalSource(u.pathname.slice(12));
 if(u.pathname.startsWith('/api/')){let path=u.pathname.slice(5);if(!/^sports\/(soccer|basketball|tennis|football)\/[a-z0-9._-]{1,70}\/(scoreboard|summary|injuries|teams\/\d{1,12}\/(schedule|roster))$/.test(path))return reply({},404);
 const compact=path.endsWith('/summary')&&u.searchParams.get('view')==='scout';if(compact)u.searchParams.delete('view');
 for(let [k,v] of u.searchParams)if(!['dates','limit','season','event'].includes(k)||!(k==='dates'?/^\d{8}(-\d{8})?$/.test(v):/^\d{1,12}$/.test(v)))return reply({},400);
 try{let r=await fetch('https://site.api.espn.com/apis/site/v2/'+path+u.search,{signal:AbortSignal.timeout(10000)});if(!r.ok)return reply({},502);
 if(compact){
  const d=await r.json();
  if(path.startsWith('sports/basketball/')||path.startsWith('sports/football/')){
   const competition=d.header?.competitions?.[0];
   const competitors=(competition?.competitors||[]).map(t=>({id:t.id??t.team?.id,linescores:t.linescores}));
   const teams=(d.boxscore?.teams||[]).map(t=>({
    team:{id:t.team?.id,abbreviation:t.team?.abbreviation},
    statistics:(t.statistics||[]).map(({name,value,displayValue})=>({name,value,displayValue}))
   }));
   const players=(d.boxscore?.players||[]).map(t=>({team:{id:t.team?.id},statistics:(t.statistics||[]).map(g=>({
    name:g.name,labels:g.labels,athletes:(g.athletes||[]).map(p=>({
     athlete:{id:p.athlete?.id,displayName:p.athlete?.displayName,headshot:p.athlete?.headshot},
     starter:p.starter,didNotPlay:p.didNotPlay,stats:p.stats
    }))
   }))}));
   return reply({header:{competitions:[{status:competition?.status,competitors}]},boxscore:{players,teams}});
  }
  const players=(d.rosters||[]).map(g=>({team:{id:g.team?.id},roster:(g.roster||[]).map(p=>({athlete:{id:p.athlete?.id,displayName:p.athlete?.displayName},starter:p.starter,subbedIn:p.subbedIn,stats:(p.stats||[]).filter(x=>['appearances','totalShots','shotsOnTarget','totalGoals','goalAssists'].includes(x.name)).map(x=>({name:x.name,value:x.value??x.displayValue}))}))}));
  const match=d.header?.competitions?.[0];
  const competitors=(match?.competitors||[]).map(t=>({id:t.id??t.team?.id,linescores:t.linescores}));
  return reply({header:{competitions:[{status:match?.status,competitors}]},boxscore:{teams:(d.boxscore?.teams||[]).map(t=>({team:{id:t.team?.id},statistics:(t.statistics||[]).map(x=>({name:x.name,value:x.value??x.displayValue}))}))},rosters:players});
 }
 return new Response(r.body,{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})}catch{return reply({},503)}}
 const asset=assets[u.pathname==='/'?'index.html':u.pathname.slice(1)];if(!Array.isArray(asset))return new Response(null,{status:404});
 return new Response(asset[2]?Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0)):asset[1],{headers:{'Content-Type':asset[0],'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
}};
