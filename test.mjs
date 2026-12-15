import assert from 'node:assert/strict';
import {decimal,stats,model,evaluate,samples} from './web/model.mjs';
assert.equal(decimal(-200),1.5);assert.equal(decimal(150),2.5);assert.equal(decimal(null),null);
assert.equal(stats([1,2,3,4]).median,2.5);
let a=Array.from({length:8},(_,i)=>({a:2*(i%3),b:i%2}));
for(let sport of ['soccer','basketball']){let p=model(sport,a,a);assert.ok(Math.abs(p.reduce((x,y)=>x+y)-1)<1e-9);assert.ok(Math.abs(p[0]-p.at(-1))<1e-9)}
assert.equal(model('tennis',a,a),null);assert.equal(model('soccer',[],a),null);
assert.equal(evaluate([.5,.5],[2,2])[0].ev,0);
const c={status:{type:{completed:true}},competitors:[{id:'1',score:{value:2}},{id:'2',score:{value:1}}]};
assert.equal(samples({events:[{date:'2026-11-30',competitions:[c]},{date:'2026-11-28',competitions:[c]}]},'1','2026-11-29').length,1);
console.log('Pruebas de cuotas, muestras temporales y modelos aprobadas.');
import {nflProjection,addDays} from './web/model.mjs';
import {matchReport} from './web/report.mjs';
const sample=a.map(t=>({...t,a:t.a+20,b:t.b+18}));
const nfl=nflProjection(sample,sample);
assert.ok(nfl.tie>0&&nfl.tie<1);
assert.ok(Math.abs(nfl.conditional[0]-.5)<1e-9);
assert.equal(nfl.margin,0);
assert.equal(nflProjection([],sample),null);
assert.equal(addDays('2026-11-30',6),'2026-12-06');
assert.ok(matchReport({sport:'football',teams:[{name:'A'},{name:'B'}],offers:[]},[sample,sample],5).some(x=>x.includes('Proyección de puntos')));
import {compareMarkets,totalResult} from './web/markets.mjs';
import {extractGame,summarize} from './web/football.mjs';
const marketEvent={sport:'soccer',teams:[{name:'Local'},{name:'Visitante'}],offers:[{book:'Casa de prueba',prices:[null,null,null],totalMarket:{line:2.5,prices:[2,2]}}]};
const values=Array.from({length:10},()=>({a:1,b:1}));
const prices=compareMarkets(marketEvent,[values,values],10);
assert.equal(prices.length,2);
const under=prices.find(p=>p.i%2===1);
assert.ok(under.backed);assert.ok(totalResult(under.i,2));assert.ok(!totalResult(under.i,3));
assert.equal(compareMarkets(marketEvent,[[],values],10).length,0);
const small=summarize([{one:{metrics:{totalShots:0},players:[]},two:{metrics:{},players:[]}},null],'one');
assert.equal(small.figures.find(x=>x.key==='totalShots').avg,0);
assert.equal(small.figures.find(x=>x.key==='totalShots').allowed,null);
assert.equal(extractGame({}),null);
import {extractPlayers,evaluateLine} from './web/basketball.mjs';
const game={header:{competitions:[{status:{type:{completed:true}}}]},boxscore:{players:[{team:{id:'12'},statistics:[{labels:['3PT','MIN','REB','PTS','AST'],athletes:[
 {athlete:{id:'100',displayName:'Test'},stats:['2-5','30:30','4','20','7'],starter:true},
 {athlete:{id:'101'},stats:['0-0','0','0','0','0'],didNotPlay:true}
]}]}]}};
const playing=extractPlayers(game)['12'];
assert.equal(playing.length,1);assert.equal(playing[0].min,30.5);assert.equal(playing[0].pra,31);assert.equal(playing[0].three,2);
assert.equal(evaluateLine([...playing,{pts:null},{pts:0}], 'pts',19.5).n,2);
assert.equal(evaluateLine(playing,'pts',19.5).k,1);
import {matchupTrends,historyRows} from './web/matchup.mjs';
const makeHistory=(own,allowed)=>Array.from({length:10},(_,i)=>({own:{totalShots:own},allowed:{totalShots:allowed},home:i%2===0}));
const fixture=matchupTrends([makeHistory(17,7),makeHistory(7,17)]);
assert.equal(fixture.find(x=>x.side===0).line,16.5);
assert.equal(fixture.find(x=>x.side===1).line,6.5);
assert.equal(matchupTrends([makeHistory(17,7),makeHistory(7,4)]).some(x=>x.side===0),false);
assert.equal(matchupTrends([makeHistory(17,7),[]]).length,0);
const baseRecord={game:{id:'21',date:'2026-11-05T00:00Z'},data:{a:{metrics:{totalShots:0}},b:{metrics:{totalShots:7}}}};
const filtered=historyRows([baseRecord,baseRecord,{...baseRecord,game:{id:'22',date:'2027-01-01T00:00Z'}}],'a','2026-12-02T00:00Z');
assert.equal(filtered.length,1);assert.equal(filtered[0].own.totalShots,0);assert.equal(filtered[0].allowed.totalShots,7);
import {facts,contextView,reasoning} from './web/briefing.mjs';
const contextEvent={sport:'soccer',teams:[{id:'10',name:'A'},{id:'20',name:'B'}]};
const brief=facts(contextEvent,{gameInfo:{officials:[{displayName:'Ref A'}]},rosters:[{team:{id:'10'},roster:[{starter:true,athlete:{displayName:'Player A'}}]}],header:{competitions:[{isFinal:true}]}});
assert.equal(brief.stakes,'Final');assert.deepEqual(brief.refs,['Ref A']);assert.deepEqual(brief.teams[0].starters,['Player A']);assert.ok(contextView(brief,contextEvent).includes('Titulares pendientes'));
assert.ok(reasoning({i:0,e:contextEvent},[[{a:2,b:0}],[{a:2,b:0}]],10,brief).evidence.includes('B: 0 de 1 derrotas'));
assert.ok(!compareMarkets({...marketEvent,offers:[{book:'Test',prices:[8,8,8]}]},[values,values],10).some(x=>x.backed));
import {csvRows,matchRow,quotes,consensus,historical} from './web/pricefiles.mjs';
import {earlyLines} from './web/advance.mjs';
const mapped={sport:'soccer',slug:'eng.1',date:'2026-12-02T19:30:00Z',teams:[{name:'Manchester City'},{name:'Leeds United'}]};
const fixtureRows=csvRows('Div,Date,HomeTeam,AwayTeam,Referee,B365H,B365D,B365A\r\nE0,02/12/2026,Man City,Leeds,"C Kavanagh",1.62,4.20,5.00\r\n');
assert.equal(matchRow(fixtureRows,mapped).Referee,'C Kavanagh');
assert.equal(matchRow(fixtureRows,{...mapped,teams:[...mapped.teams].reverse()}),null);
assert.deepEqual(quotes(fixtureRows[0])[0].prices,[1.62,4.2,5]);
assert.equal(consensus([{book:'A',prices:[2]},{book:'B',prices:[1.6]},{book:'C',prices:[1.8]}],0,'A'),(1.6+1.8)/2);
assert.equal(earlyLines(mapped,[[],[]],10).length,0);
const ahead=earlyLines(mapped,[Array(10).fill({a:2,b:0}),Array(10).fill({a:0,b:2})],10);
assert.ok(ahead.some(x=>x.enough&&x.label.includes('Manchester City')));
assert.ok(!ahead.some(x=>x.enough&&x.floor>2.4));

import {mergeGames,csvGames} from './web/coverage.mjs';
import {matchMarkets,marketView} from './web/totals.mjs';
{
 const e={date:'2026-12-02T20:00:00Z',slug:'eng.1',teams:[{name:'Manchester City'},{name:'Leeds United'}]};
 const csv={Div:'E0',Date:'01/12/2026',HomeTeam:'Man City',AwayTeam:'Leeds',FTHG:'2',FTAG:'0',HY:'1',AY:'2',HC:'4',AC:''};
 const a=csvGames([csv,{...csv,Date:'02/12/2026'}],e,0);
 assert.equal(a.length,1);assert.equal(a[0].totals.yellow,3);assert.equal(a[0].totals.corners,undefined);
 const merged=mergeGames([{...a[0],id:'123',totals:undefined}],a);
 assert.equal(merged.length,1);assert.equal(merged[0].totals.yellow,3);assert.equal(merged[0].id,'123');
 const b=csvGames([csv],e,1);assert.equal(b[0].a,0);
 const sets=[Array(10).fill(a[0]),Array(10).fill(b[0])];
 const t=matchMarkets(sets,10);
 assert.equal(t.find(x=>x.key==='yellow').eligible,true);
 assert.deepEqual(t.find(x=>x.key==='corners').counts,[0,0]);
 assert.equal(t.find(x=>x.key==='both').title,'Ambos marcan · no');
 assert.ok(marketView({...e,state:'pre',date:'2099-01-01'},sets,10).includes('data-total-offer'));
}
import {board,lineAlerts,priceReport} from './web/booklines.mjs';
{
 const offers=board({'B365>2.5':'2.20','B365<2.5':'1.8','P>2.5':'2','P<2.5':'1.85','BW>2.5':'2.01','BW<2.5':'1.84'});
 const best=lineAlerts(offers).find(r=>r.key==='t2.5/0');assert.equal(best.alert,true);assert.equal(best.count,3);
 offers[2].totalMarket.line=3.5;assert.equal(lineAlerts(offers).find(r=>r.key==='t2.5/0').alert,false);
 assert.ok(priceReport({sport:'soccer',teams:[{name:'Local'},{name:'Visita'}]},[[],[]],10,offers,'archivo').includes('Faltan tres casas'));
 const custom=matchMarkets([Array(10).fill({a:2,b:1}),Array(10).fill({a:0,b:1})],10,{key:'goals',line:2.5,over:false})[0];
 assert.deepEqual(custom.hits,[0,10]);assert.equal(custom.eligible,false);
}

import {validateLeague} from './web/validation.mjs';
{
 const row={Div:'E0',HomeTeam:'A',AwayTeam:'B',FTHG:'1',FTAG:'0',B365H:'2',B365D:'3',B365A:'4'};
 const rows=Array.from({length:7},(_,i)=>({...row,Date:'0'+(i+1)+'/10/2026'}));
 const base=validateLeague(rows,'E0','2026-10-07',5);
 assert.equal(base.count,1);
 assert.ok(base.model>=0&&base.market<2);
 assert.deepEqual(validateLeague([...rows,rows[5]],'E0','2026-10-07',5),base);
 rows[6].FTAG='7';assert.deepEqual(validateLeague(rows,'E0','2026-10-07',5),base);
 const other={date:'2026-10-01',home:true,rival:'B',a:1,b:0};
 assert.equal(mergeGames([other],[{...other,rival:'C',totals:{corners:2}}]).length,2);
}
{
 const {default:worker}=await import('./worker.mjs');
 const {csvCell,mergeRecords}=await import('./web/historial.mjs');
 const prefixes=[],items=new Map();
 const bucket={
  async head(){return {uploaded:new Date()}},
  async list({prefix}){prefixes.push(prefix);return {objects:[...items.values()].filter(o=>o.key.startsWith(prefix))}},
  async get(key){return items.get(key)},
  async put(key,data,options){
   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(items.has(key))return null;
   const row={key,json:async()=>JSON.parse(data),customMetadata:options.customMetadata};
   items.set(key,row);return row;
  }
 };
 const env={BUCKET:bucket},origin='https://test.invalid';
 const call=(user,route,init={})=>worker.fetch(new Request(origin+route,{...init,headers:{
  'oai-authenticated-user-id':user,Origin:origin,...init.headers
 }}),env);
 const scope=async user=>(await call(user,'/api/access')).headers.get('X-JC-Scope');
 const a=await scope('alpha'),b=await scope('beta');
 assert.match(a,/^[a-f0-9]{64}$/);
 assert.notEqual(a,b);
 assert.equal(a,await scope('alpha'));
 const load=(user,marker)=>call(user,'/api/ledger',{headers:{'X-JC-Scope':marker}});
 const send=(value,other={},user='alpha',marker=a)=>call(user,'/api/ledger',{method:'POST',headers:{
  'X-JC-Scope':marker,'Content-Type':'application/json',...other
 },body:typeof value==='string'?value:JSON.stringify(value)});
 const pick={sport:'soccer',index:1,id:'fm-17',stamp:'2026-12-15T00:00:00.000Z',match:'Equipo A vs. Equipo B',price:1.5,choice:'Empate',book:'Muestra',p:0.6,result:null};
 assert.equal((await call('alpha','/api/ledger')).status,403);
 assert.equal((await call('alpha','/api/ledger',{headers:{'X-Pick-Device':'a'.repeat(64)}})).status,403);
 assert.equal((await load('beta',a)).status,403);
 assert.equal((await send(pick,{},'beta',a)).status,403);
 assert.equal(prefixes.length,0);
 assert.equal((await send(pick,{Origin:'https://other.invalid'})).status,403);
 assert.equal((await send(pick,{'Sec-Fetch-Site':'same-site'})).status,403);
 assert.equal((await send(pick,{'Content-Type':'text/plain'})).status,415);
 assert.equal((await send('a'.repeat(3200))).status,413);
 assert.equal((await send({})).status,400);
 for(const bad of [{price:'1.5'},{p:'0.7'},{id:['a']},{book:4},{choice:'x'.repeat(181)},{result:5},{stamp:1}]){
  assert.equal((await send({...pick,...bad})).status,400);
 }
 assert.equal(items.size,0);
 assert.equal((await send({...pick,other:'omitted'})).status,200);
 assert.deepEqual(await (await load('alpha',a)).json(),[pick]);
 assert.deepEqual(await (await load('beta',b)).json(),[]);
 assert.notEqual(prefixes[0],prefixes[1]);
 assert.equal((await send({...pick,price:2,result:1})).status,200);
 assert.equal((await send({...pick,result:-1})).status,200);
 const history=await (await load('alpha',a)).json();
 assert.equal(prefixes[0],prefixes[2]);
 assert.deepEqual(history,[{...pick,result:.5}]);
 assert.deepEqual(await (await load('beta',b)).json(),[]);
 const local=[{...pick}];mergeRecords(local,history);mergeRecords(local,history);
 assert.equal(local.length,1);assert.equal(local[0].result,.5);
 assert.equal(csvCell(' =dato'),'"\' =dato"');assert.equal(csvCell('A "B"'),'"A ""B"""');assert.equal(csvCell(-1),'"-1"');
 assert.equal((await call('alpha','/api/regional-lines',{method:'POST'})).status,405);
 assert.equal((await call('alpha','/acceso',{method:'POST',body:'unexpected'})).status,400);
 const profile=await call('alpha','/acceso');
 assert.equal(profile.headers.get('X-Content-Type-Options'),'nosniff');
 assert.match(profile.headers.get('Content-Security-Policy'),/object-src 'none'/);
 assert.doesNotMatch(profile.headers.get('Content-Security-Policy').match(/script-src [^;]+/)[0],/unsafe-inline|'unsafe-eval'/);
 assert.match(profile.headers.get('Cache-Control'),/private, no-store/);
 assert.equal(profile.headers.get('Referrer-Policy'),'same-origin');
 assert.match((await profile.text()),/Compartir app/);
 const error=await worker.fetch(new Request(origin+'/api/ledger',{headers:{'oai-authenticated-user-id':'alpha','X-JC-Scope':a}}),
  {BUCKET:{head:bucket.head,list(){throw Error('private diagnostic')}}});
 assert.equal(error.status,503);assert.doesNotMatch(await error.text(),/diagnostic/);
 for(let n=0;n<61;n++)await send(pick,{},'beta',b);
 const limited=await send(pick,{},'beta',b);
 assert.equal(limited.status,429);assert.equal(limited.headers.get('Retry-After'),'60');
 assert.equal((await load('beta',b)).status,200);
 const delta=await scope('delta');
 await send({...pick,vip:true},{},'delta',delta);
 assert.equal((await (await load('delta',delta)).json())[0].vip,true);
 await send({...pick,result:-1},{},'delta',delta);
 const [settledVip]=await (await load('delta',delta)).json();
 assert.equal(settledVip.vip,true);assert.equal(settledVip.result,-1);
 console.log('Privacidad · historial separado por cuenta, cambio de sesión, escritura, errores y exportación verificados.');
}

import {archiveRows,feed,formView} from './web/field.mjs';
{
 const e={date:'2026-12-04',sport:'soccer',slug:'fifa.worldq.conmebol',teams:[{name:'Bolivia'},{name:'Brazil'}]};
 assert.equal(feed(e),'international');assert.equal(feed({...e,slug:'fifa.friendly.w'}),null);
 const game={date:'2026-12-01',home_team:'Brazil',away_team:'Bolivia',home_score:'0',away_score:'0',neutral:'TRUE',tournament:'Friendly'};
 const results=archiveRows(e,[game,{...game,date:e.date},{...game,home_score:''}],feed(e));
 assert.equal(results[0].length,1);assert.equal(results[0][0].neutral,true);
 assert.ok(formView(e,results).includes('Brazil'));assert.ok(!formView(e,results).includes('por partido (n='));
}
import {strongLines} from './web/strong.mjs';
{
 const e={sport:'soccer',teams:[{name:'A'},{name:'B'}]}, logs=Array.from({length:11},(_,i)=>({date:'2026-10-'+String(20-i).padStart(2,'0'),rival:'X',a:i<8?2:0,b:1,totals:{corners:i<9?11:5}}));
 const lines=strongLines(e,[logs,[]]);
 assert.equal(lines.find(x=>x.label==='Victoria').hits,8);
 assert.equal(lines.find(x=>x.label==='Córners').hits,9);
 assert.equal(strongLines(e,[logs.slice(0,9),[]]).length,0);
 const missing=logs.map((g,i)=>i===4?{...g,totals:{}}:g);
 assert.ok(!strongLines(e,[missing,[]]).some(x=>x.label==='Córners'));
 assert.equal(strongLines(e,[logs.map((g,i)=>({...g,a:i<7?2:0})),[]]).some(x=>x.label==='Victoria'),false);
 const player={name:'P',team:'B',logs:logs.slice(0,10).map((g,i)=>({...g,pts:i<9?32:3}))};
 assert.equal(strongLines({...e,sport:'basketball'},[[],[]],[player]).find(x=>x.label==='Puntos').hits,9);
}

import {parseMarket,describe,queryReport} from './web/query.mjs';
{
 const e={sport:'soccer',state:'pre',date:'2099-01-01',teams:[{name:'Galatasaray',short:'GAL'},{name:'Çaykur Rizespor',short:'RIZ'}]};
 const q=parseMarket('Galatasaray remate a puerta 7.5 cuota 1,85',e);
 assert.deepEqual([q.side,q.key,q.line,q.price,q.over],[0,'target',7.5,1.85,true]);
 assert.equal(parseMarket('Rizespor menos de 7,5 tiros a portería',e).side,1);
 assert.equal(parseMarket('partido córners menos de 9.5',e).over,false);
 assert.throws(()=>parseMarket('Inter remates a puerta 7.5',e));
 const series=[0,1].map(i=>Array.from({length:10},(_,k)=>({date:'2026-11-20',rival:'Otro',home:!i,totals:{target:13},forTeam:{target:i?4:k<8?8:6}})));
 assert.deepEqual(describe(q,series).map(x=>x.h),[8,10]);
 assert.ok(queryReport(e,q,series,null).includes('Sí tiene respaldo'));
 series[1][0].totals={};assert.ok(queryReport(e,q,series,null).includes('Evidencia incompleta'));
}

import {playing as stillPlaying,fraction,liveLines} from './web/desks.mjs';
import {screen as vipScreen,selectPicks as selectVip} from './web/vip-engine.mjs';
const valued=(event,series,players)=>vipScreen(event,series,players).candidates.filter(x=>x.tier==='value');
{
 const e={sport:'soccer',teams:[{name:'Galatasaray',score:'1'},{name:'Rizespor',score:'0'}],offers:[],state:'in',detail:"42'",displayClock:"42'"};
 assert.equal(parseMarket('tu crees q el Galatasaray haga ocho tiros al arco hoy?',e).line,7.5);
 assert.equal(parseMarket('Galatasaray mas de 8 remates',e).line,8.5);
 assert.equal(parseMarket('Galatasaray remates a puerta',e).suggested,true);
 assert.equal(parseMarket('Menos de tres goles en el partido?',e).line,2.5);
 assert.equal(fraction(e),42/90);assert.equal(stillPlaying({...e,detail:'Halftime'}),false);
 const g=[0,1].map(()=>Array.from({length:10},()=>({a:2,b:1})));
 const lines=liveLines(e,g);assert.ok(lines.length>=2);assert.ok(lines.every(p=>!p.value&&p.floor>1));
 const p=lines[0],offer={book:'Example',inPlay:false,totalMarket:{line:p.line,prices:[4,4]}};
 assert.ok(liveLines({...e,offers:[offer]},g).every(p=>!p.value));
 assert.ok(liveLines({...e,offers:[{...offer,inPlay:true}]},g).some(p=>p.value));
 assert.equal(vipScreen(e,g).candidates.length,0);
}

import {sportsEvents,unionRows} from './web/globalboard.mjs';
{
 const row={idEvent:'765',idLeague:'4358',strLeague:'Norway',strTimestamp:'2026-12-05T01:00:00',strHomeTeam:'Leeds United',strAwayTeam:'Hull City',intHomeScore:'0',intAwayScore:'1',strStatus:'2H'};
 const extra=sportsEvents([row],'2026-12-04');assert.equal(extra[0].state,'in');assert.equal(extra[0].id,'db-765');
 assert.equal(sportsEvents([row],'2026-12-05').length,0);
 const main={...extra[0],id:'123',external:false,teams:[{name:'Leeds'},{name:'Hull City'}]};
 assert.equal(unionRows([main,main],extra).length,1);
 assert.equal(unionRows([main],[{...extra[0],date:'2026-12-06T01:00:00Z'}]).length,2);
}

{
 const {shortlist}=await import('./web/individual.mjs');
 const event={sport:'soccer',state:'pre',date:new Date(Date.now()+86400000).toISOString(),teams:[{name:'Local'},{name:'Visita'}],offers:[]};
 const groups=[0,1].map(side=>Array.from({length:10},()=>({a:side?1:3,b:side?3:1})));
 const signals=shortlist(event,groups);
 if(signals.length<2||new Set(signals.map(x=>x.label)).size!==signals.length||valued(event,groups).length)throw Error('Seguimiento sin cuotas');
 const withPrices={...event,captureTime:new Date().toISOString(),offers:['A','B','C'].map((book,i)=>({book,prices:[i?1.45:1.55,5.5,8],totalMarket:{line:2.5,prices:[i?1.46:1.55,2.6]}}))};
 const history=groups.map(g=>[...g.slice(0,9),{a:0,b:0}]);
 const vip=valued(withPrices,history);
 if(vip.length!==2||!vip.every(x=>x.book.alert&&x.book.book==='A'))throw Error('Dos picks con precios comparables: '+JSON.stringify(vip.map(x=>[x.choice,x.v.expected,x.book.alert,x.book.book])));
 if(shortlist(event,groups.map(g=>g.slice(1))).length)throw Error('Historial incompleto');
}

{
 const {extraTennis,tennisDay}=await import('./web/tennis.mjs');
 const {rankLines}=await import('./web/trenddesk.mjs');
 const {strongLines}=await import('./web/strong.mjs');
 const timestamp=Date.parse('2026-12-05T02:00:00Z');
 const match={id:777,startTimestamp:timestamp/1000,homeTeam:{id:1,name:'Luz'},awayTeam:{id:2,name:'Sol'},tournament:{name:'ITF W15',category:{name:'ITF Women'}},status:{type:'inprogress'},homeScore:{period1:6},awayScore:{period1:3}};
 const rows=extraTennis({events:[match]},'2026-12-04','otros');
 if(rows.length!==1||rows[0].teams[0].sets[0]!==6||rows[0].state!=='in')throw Error('Tenis ITF en horario boliviano');
 const merged=await tennisDay('2026-12-04','all',async()=>{throw Error()},async()=>({events:[match]}));
 if(merged.rows.length!==1||!merged.coverage.includes('parcial'))throw Error('Tenis sin ESPN');
 const event={sport:'soccer',state:'pre',date:new Date(Date.now()+86400000).toISOString(),teams:[{name:'Local',score:1},{name:'Visita',score:0}],offers:[],displayClock:"50'"};
 const hist=[0,1].map(()=>Array.from({length:10},()=>({a:2,b:1,totals:{corners:9,yellow:5}})));
 const inventory=strongLines(event,hist,[],true);
 const offers=['Goles','Córners','Amarillas'].map((label,i)=>({market:inventory.findIndex(x=>x.label===label),book:['MiCasino.com','MetaBet','1xBet'][i],over:true,line:[2.5,8.5,4.5][i],price:1.7}));
 if(rankLines(event,hist,inventory,offers,Date.now()).length!==3||rankLines(event,hist,inventory,[{...offers[1],line:9.5}],Date.now()).length)throw Error('Evaluación de líneas exactas');
 const live={...event,state:'in'},market=[{category:'Partido',label:'Goles'}],offer=[{market:0,book:'MetaBet',over:false,line:3.5,price:2.1}];
 if(!rankLines(live,hist,market,offer,Date.now()).length||rankLines(live,hist,market,offer,Date.now()-91000).length)throw Error('Comparación en vivo y caducidad');
}
{
 const {vipEvidence,vipTargets}=await import('./web/vipcheck.mjs');
 const {strongLines}=await import('./web/strong.mjs');
 const {rankLines}=await import('./web/trenddesk.mjs');
 const e={state:'pre',sport:'soccer',date:new Date(Date.now()+3600000).toISOString(),teams:[{name:'A'},{name:'B'}],offers:[]};
 const groups=[0,1].map(()=>Array.from({length:10},()=>({a:1,b:1,totals:{corners:11,yellow:5,offsides:3}})));
 const inventory=strongLines(e,groups,[],true),targets=vipTargets(e,groups,strongLines(e,groups),inventory);
 assert.ok(targets.some(r=>r.label==='Córners'));
 assert.equal(vipEvidence([[false,false,...Array(8).fill(true)]]),null);
 const offer={book:'MetaBet',line:10.5,over:true,market:inventory.findIndex(x=>x.label==='Córners'),price:1.7};
 assert.equal(rankLines(e,groups,inventory,[offer],0,Date.now(),true).length,1);
 assert.equal(rankLines(e,groups,inventory,[{...offer,price:1.46}],0,Date.now(),true).length,0);
 const incomplete=inventory.filter(x=>!(x.label==='Córners'&&x.subject==='B'));
 assert.ok(!vipTargets(e,groups,strongLines(e,groups),incomplete).some(r=>r.label==='Córners'));
}
{
 const {readSignal,valueAt,marketSignal}=await import('./web/pulse.mjs');
 const now=Date.now(),at=new Date(now-2000).toISOString();
 const e={id:'4',sport:'basketball',teams:[{id:'a'},{id:'b'}],offers:[]};
 const c={id:'4',status:{period:4,type:{state:'in',name:'STATUS_IN_PROGRESS'}},competitors:[{id:'a',homeAway:'home',score:'80'},{id:'b',homeAway:'away',score:'99'}]};
 const play={id:'p',period:{number:4},homeScore:80,awayScore:99,wallclock:at,text:'Tiro de tres'};
 const d={header:{competitions:[c]},plays:[play],winprobability:[{playId:'p',homeWinPercentage:.06}]};
 assert.equal(readSignal(e,d,now).side,1);assert.ok(valueAt(.94,1.2));assert.ok(valueAt(.70,1.6));assert.ok(!valueAt(.94,1.1));
 assert.equal(readSignal(e,d,now+90000),null);assert.equal(readSignal(e,{...d,plays:[{...play,awayScore:96}]},now),null);
 assert.equal(readSignal(e,{...d,winprobability:[{playId:'old',homeWinPercentage:.99}]},now).side,-1);
 const o={book:'A',quoteTime:new Date(now).toISOString(),inPlay:true,prices:[1.04,21]};
 assert.equal(marketSignal({...e,offers:[o,o]},now-2000,now),null);
 assert.equal(marketSignal({...e,offers:[o,{...o,book:'B'}]},now-2000,now).side,0);
}
{
 const {snapshot,paceRead}=await import('./web/pace.mjs');
 const e={id:'pace1',sport:'soccer',teams:[{id:1},{id:2}]};
 const c={id:e.id,status:{period:2,displayClock:"60'",type:{state:'in'}},competitors:[{id:1,score:'1'},{id:2,score:'0'}]};
 const teams=[1,2].map(id=>({team:{id},statistics:[{name:'wonCorners',displayValue:'4'}]}));
 const d={header:{competitions:[c]},boxscore:{teams}};
 const a=snapshot(e,d,1000);assert.equal(a.rows[0].total,8);
 const line=paceRead(a,a.rows[0],9.5);assert.equal(line.need,2);assert.equal(line.remaining,30);assert.ok(line.p>.5&&line.p<.90);
 c.status.displayClock="65'";teams[0].statistics[0].displayValue='6';
 const b=snapshot(e,d,301000);assert.equal(paceRead(b,b.rows[0],11.5).delta,2);
 assert.equal(paceRead(b,b.rows[0],9.5),null);
 teams[1].statistics=[];assert.ok(!snapshot(e,d,302000).rows.some(r=>r.key==='wonCorners'));
 c.status.type.state='post';assert.equal(snapshot(e,d),null);
}

// A reader is halfway through B while A grows and a new game arrives before B in the feed.
{
 const {mergeCards}=await import('./web/reading.mjs');
 let scroll=130;
 globalThis.innerHeight=160;
 globalThis.window={scrollBy:({top})=>{scroll+=top}};
 const list={children:[],append(x){this.children.push(x)}};
 function card(key,height,editing=false){
  const self={dataset:{match:key},height,getBoundingClientRect(){const i=list.children.indexOf(self),top=list.children.slice(0,i).reduce((s,c)=>s+c.height,0)-scroll;return {top,bottom:top+height}},
   matches:()=>editing,querySelector:()=>null,remove(){list.children.splice(list.children.indexOf(self),1)},replaceWith(next){list.children.splice(list.children.indexOf(self),1,next)}};
  return self;
 }
 const reading=card('B',200,true);
 list.children=[card('A',100),reading,card('finished',180)];
 mergeCards(list,{children:[card('C',60),card('B',165),card('A',150)]});
 assert.deepEqual(list.children.map(c=>c.dataset.match),['A','B','C']);assert.equal(list.children[1],reading);
 assert.equal(reading.getBoundingClientRect().top,-30);assert.equal(scroll,180);
 delete globalThis.window;delete globalThis.innerHeight;
}
{
 const {currentOffers}=await import('./web/house.mjs');
 const now=Date.now(),event={sport:'soccer',offers:[]},price={provider:{name:'Casa'},isLive:true,lastUpdated:new Date(now).toISOString(),overUnder:2.5,overOdds:120,underOdds:-145};
 assert.equal(currentOffers(event,[price],now)[0].totalMarket.prices[0],2.2);
 assert.equal(currentOffers(event,[{...price,isLive:false},{...price,isSuspended:true},price],now+90001).length,0);
}

{
 const e={id:'m',sport:'soccer',state:'pre',date:new Date(Date.now()+86400000).toISOString(),captureTime:new Date().toISOString(),teams:[{name:'Local'},{name:'Visita'}],offers:[{book:'Casa',prices:[1.50,5.5,8],totalMarket:{line:2.5,prices:[1.50,2.6]}}]};
 const groups=[0,1].map(side=>Array.from({length:8},()=>({a:side?1:3,b:side?3:1})));
 const picks=valued(e,groups);assert.ok(picks.length);assert.deepEqual(picks[0].ev.sides.map(s=>s.n),[8,8]);
 assert.equal(valued(e,groups.map(s=>s.slice(1))).length,0);
 assert.ok(vipScreen(e,groups.map(s=>s.slice(1))).candidates.some(x=>x.tier==='review'&&x.v.reason==='sample'));
 assert.equal(valued(e,groups.map(s=>s.slice(0,4))).length,0);
 const other={...e,id:'other',teams:[{name:'Otro'},{name:'Rival'}],offers:[]};
 const pending=vipScreen(other,groups).candidates.find(p=>p.tier==='watch');assert.ok(pending?.minimum>=1.40);
 const ranked=selectVip([pending,...picks]);assert.equal(ranked[0],picks[0]);assert.equal(ranked.length,1);assert.equal(selectVip([pending,...picks],{tier:'watch'})[0],pending);
}

{
 const {fraction}=await import('./web/live.mjs');
 assert.equal(fraction({sport:'basketball',slug:'wnba',period:2,displayClock:'05:00',state:'in'}),.375);
 assert.equal(fraction({sport:'basketball',slug:'wnba',period:2,displayClock:'11:00',state:'in'}),null);
}
{
 const {timeBand,boardRange,extraFootball,sportsEvents,unionRows}=await import('./web/globalboard.mjs');
 const date='2026-12-07',teams=[{id:1,name:'Local'},{id:2,name:'Visitante'}],tournament={id:555,country:'Japón',name:'Copa'};
 const match=(id,iso)=>({id,startTimestamp:Date.parse(iso)/1000,status:'notstarted',teams,tournament});
 const incoming=[match(10,'2026-12-07T03:59Z'),match(11,'2026-12-07T04:00Z'),match(12,'2026-12-07T10:00Z'),match(13,'2026-12-08T03:59Z'),match(14,'2026-12-08T04:00Z')];
 const local=extraFootball(incoming,date);
 assert.deepEqual(local.map(e=>e.id),['sf-11','sf-12','sf-13']);
 assert.deepEqual(local.map(e=>timeBand(e.date)),[0,1,3]);
 assert.equal(boardRange('2027-01-01'),'20261231-20270102');
 const db=sportsEvents([{idEvent:15,idLeague:1,strLeague:'Copa',strHomeTeam:'Local',strAwayTeam:'Visitante',dateEvent:'2026-12-08',strTime:'03:59:00',strStatus:'NS'}],date);
 assert.equal(db.length,1);assert.equal(unionRows([],local.concat(db)).length,3);
 assert.equal(extraFootball([{...incoming[1],startTimeTBD:true}],date)[0].timePending,true);
}
{
 const {fotmobDay,openMatches}=await import('./web/calendars.mjs');
 const date='2026-12-06';
 const actual={matchID:84900,matchDateTimeUTC:'2026-12-06T15:30:00Z',leagueId:4939,leagueName:'3. Liga 2026/2027',team1:{teamName:'MSV Duisburg'},team2:{teamName:'SV Waldhof Mannheim'},matchIsFinished:true,matchResults:[{resultTypeID:1,pointsTeam1:1,pointsTeam2:0},{resultTypeID:2,pointsTeam1:3,pointsTeam2:1}]};
 const [match]=openMatches([actual],date);assert.equal(match.state,'post');assert.deepEqual(match.teams.map(t=>t.score),[3,1]);
 assert.equal(openMatches([actual],'2026-12-07').length,0);
 const fm=fotmobDay([{id:18,name:'Copa',matches:[{id:8,status:{utcTime:'2026-12-07T02:00:00Z',finished:true},home:{name:'Local',score:1},away:{name:'Visitante',score:0}}]}],date);
 assert.equal(fm[0].state,'post');assert.equal(fm[0].source,'FotMob');
 const [unscheduled]=sportsEvents([{idEvent:9,strHomeTeam:'A',strAwayTeam:'B',dateEvent:date}],date);
 assert.equal(unscheduled.timePending,true);assert.equal(unscheduled.state,'unknown');
}
{
 const {liveChoices}=await import('./web/trenddesk.mjs');
 const now=Date.now(), e={sport:'soccer',state:'in',teams:[{name:'A'},{name:'B'}],offers:[]};
 const sample={now,length:90,elapsed:60,rows:[{key:'wonCorners',label:'Córners',total:8},{key:'totalShots',label:'Remates',total:12},{key:'score',label:'Goles',total:3}]};
 const rows=liveChoices(e,[[],[]],sample,null,now);assert.equal(rows.length,3);assert.ok(rows.every(r=>!r.value&&!r.price));
 const price={book:'Casa',inPlay:true,quoteTime:new Date(now).toISOString(),totalMarket:{line:3.5,prices:[2.6,1.5]}};
 const priced=liveChoices({...e,offers:[price]},[[],[]],sample,null,now);
 assert.ok(priced.some(r=>r.value&&r.price===2.6&&r.title.includes('3.5')));
 assert.equal(liveChoices(e,[[],[]],sample,null,now+90000).length,0);
}
{
 const {pregameOffers,publishedRows}=await import('./web/house.mjs');
 const now=Date.now(),e={date:new Date(now+86400000).toISOString(),sport:'soccer',state:'pre',teams:[{name:'A'},{name:'B'}],offers:[]};
 const raw={provider:{name:'Casa de prueba'},overUnder:2.5,overOdds:-110,underOdds:100};
 const got=pregameOffers(e,[raw,{...raw,overOdds:120},{...raw,overUnder:3.5,isSuspended:true},{...raw,overUnder:4.5,isLive:true}],now);
 const rows=publishedRows({...e,offers:got});
 assert.equal(rows.length,2);assert.equal(rows[0].price,2.2);assert.match(rows[0].label,/2.5/);
 assert.equal(pregameOffers(e,[{...raw,lastUpdated:new Date(now-86400001).toISOString()}],now).length,0);
}
{
 const {forecasts}=await import('./web/forecasts.mjs');
 const e={sport:'soccer',state:'pre',teams:[{short:'A'},{short:'B'}]};
 const g=Array.from({length:10},(_,i)=>({a:i%2+1,b:1}));
 const rows=forecasts(e,[g,g]);assert.ok(rows.length>=3);assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
 assert.deepEqual(forecasts(e,[g,[]]),[]);
 const {rankLines}=await import('./web/trenddesk.mjs');
 const market={label:'Victoria',category:'Equipo',subject:'A',binary:true,logs:g.map((_,i)=>({value:Number(i<8)}))};
 const result=rankLines({...e,date:new Date(Date.now()+86400000).toISOString()},[g,g],[market],[{book:'Ejemplo',price:1.4,market:0,line:.5,over:true}],Date.now());
 assert.equal(result.length,1);assert.ok(result[0].edge<.08);
}
{
 const {publishedRows,pregameOffers}=await import('./web/house.mjs');
 const {pricedForm,handicapReturn}=await import('./web/forecasts.mjs');
 const {board}=await import('./web/booklines.mjs');
 const now=Date.now(),e={teams:[{name:'A',short:'A'},{name:'B',short:'B'}],state:'pre',sport:'soccer',date:new Date(now+86400000).toISOString()};
 const archive=board({AHh:'-0.25','1XBAHH':'1.90','1XBAHA':'2.02','1XBH':'2','1XBD':'3','1XBA':'4'}).map(o=>({...o,archive:true,quoteTime:new Date(now-36*3600000).toISOString()}));
 const quotes=publishedRows({...e,references:archive,offers:[{book:'1xBet',prices:[2.1,null,null]}]});
 assert.equal(quotes.filter(r=>r.label==='Resultado · A').length,1);
 assert.equal(quotes.find(r=>r.label==='Resultado · A').price,2.1);
 assert.equal(quotes.find(r=>r.label==='Hándicap · B +0.25').price,2.02);
 assert.equal(handicapReturn(0,-.25,2),-.5);assert.equal(handicapReturn(0,.25,2),.5);
 const groups=[Array(5).fill({a:2,b:0}),Array(5).fill({a:0,b:2})];
 assert.equal(pricedForm({...e,references:archive},groups)[0].book,'1xBet');
 assert.equal(pricedForm({...e,references:archive,selectedBook:'MetaBet'},groups).length,0);
 const prop={player:'Jugador',book:'1xBet',stat:'reb',line:7.5,prices:[1.85,1.90],quoteTime:new Date(now).toISOString()};
 assert.equal(publishedRows({...e,props:[prop]}).length,2);
 assert.equal(publishedRows({...e,props:[{...prop,quoteTime:new Date(now-3700000).toISOString()}]}).length,0);
 const lines=pregameOffers(e,[{provider:{name:'Casa'},pointSpread:{home:{current:{line:-2.5,odds:-110}},away:{current:{line:2.5,odds:-110}}}}]);
 assert.equal(publishedRows({...e,offers:lines}).length,2);
}
{
 const {nflRows}=await import('./web/multisport.mjs');
 const {archiveRows}=await import('./web/field.mjs');
 const {seasonHistory,recentTennis,tennisDay}=await import('./web/tennis.mjs');
 const {backup}=await import('./web/boardbackup.mjs');
 const {readFileSync}=await import('node:fs');
 const {csvRows}=await import('./web/pricefiles.mjs');
 const {csv}=JSON.parse(readFileSync(new URL('./web/nfl-season.json',import.meta.url)));
 const week=nflRows(csv,'2026-12-10','2026-12-16').filter(e=>e.date>='2026-12-10');
 assert.ok(week.length>=10);
 const entry=week[0];assert.ok(archiveRows(entry,csvRows(csv),'nfl').every(g=>g.length===10&&g.every(x=>Number.isFinite(x.a)&&x.date<entry.date)));
 const event=backup('tennis','all','2026-12-10','2026-12-10').rows[0];
 assert.equal(event.teams[0].score,3);
 const archive=[['20261101','M Kouame','P Basile','6-2 6-4','ATP',1]];
 const recent=await recentTennis(event,async()=>{throw Error()},async()=>({events:[]}),async()=>archive);
 assert.equal(recent[0][0].score,'6-2 6-4 (ganador primero)');
 assert.equal(seasonHistory(event,[['20261210','M Kouame','P Basile','6-2 6-4','ATP',1]])[0].length,0);
 const fields={idEvent:'1',strLeague:'Monastir Challenger',strHomeTeam:'A',strAwayTeam:'B',strTimestamp:'2026-12-10T10:00:00Z'};
 const listing=await tennisDay('2026-12-10','all',async()=>({events:[]}),async()=>({events:[]}),null,async()=>({events:[fields]}),async()=>({events:[{...fields,strStatus:'FT',intHomeScore:'2',intAwayScore:'1'}]}));
 assert.equal(listing.rows.length,1);assert.equal(listing.rows[0].state,'post');
 console.log('NFL · '+week.length+' partidos en la semana y diez antecedentes por equipo de '+entry.teams.map(t=>t.name).join('–')+'. Tenis · marcadores y antecedentes comprobados.');
}
{
 const {default:worker}=await import('./worker.mjs');
 let record=null,created=0;
 const bucket={head:async()=>record,put:async(k,v,o)=>{assert.equal(o.onlyIf.etagDoesNotMatch,'*');if(!record){record={uploaded:new Date()};created++}}};
 const call=(path,user,method='GET')=>worker.fetch(new Request('https://app.test'+path,{method,headers:{Origin:'https://app.test',...(user?{'oai-authenticated-user-id':user}:{})}}),{BUCKET:bucket});
 assert.equal((await call('/api/source/prices/fixtures')).status,401);
 assert.equal((await (await call('/api/access','a')).json()).state,'new');
 assert.equal((await call('/acceso','a','POST')).status,303);
 assert.equal((await (await call('/api/access','a')).json()).state,'active');
 assert.equal((await call('/ocr/worker.min.js')).status,401);
 assert.equal((await call('/ocr/other.js','a')).status,404);
 assert.equal((await call('/ocr/worker.min.js','a','POST')).status,405);
 await call('/acceso','a','POST');assert.equal(created,1);
 record.uploaded=new Date(Date.now()-48*3600000-1);assert.equal((await call('/api/source/prices/fixtures','a')).status,403);
 assert.match(await (await call('/','a')).text(),/terminó/);
}
{
 const {matchMarkets}=await import('./web/desk-analysis.mjs'),{respond}=await import('./web/chat.mjs');
 const now=Date.now(),e={state:'pre',date:new Date(now+86400000).toISOString(),captureTime:new Date(now).toISOString(),sport:'soccer',teams:[{name:'Barcelona',short:'BAR'},{name:'Valencia',short:'VAL'}],offers:[{book:'Casa',prices:[1.3,4,8],totalMarket:{line:2.5,prices:[1.7,2]}}],specials:[{book:'Casa',line:6.5,key:'corners',side:0,prices:[1.80,1.90],quoteTime:new Date(now).toISOString()}]};
 const groups=e.analysisSeries=[0,1].map(i=>Array.from({length:10},()=>({date:'2026-11-10',rival:'Otro',a:i?0:3,b:i?3:0,forTeam:{corners:i?2:8},totals:{corners:10}})));
 const rows=matchMarkets(e,groups);assert.equal(rows.length,3);assert.ok(rows.every(x=>x.price>=1.4||!x.eligible));
 const response=respond('Barcelona hace más de 6 córners',e);assert.equal(response.q.line,6.5);assert.match(response.html,/Casa · 1.80/);assert.match(response.html,/10\/10/);
 assert.match(respond('recomendación final',e).html,/Casa/);
}
{
  const {historyMarkets,initialSelection,evaluateTrend,quotesFor,sample:measure}=await import('./web/trend-data.mjs');
  const {respond}=await import('./web/chat.mjs');
  const now=Date.now(),stamp=new Date(now).toISOString();
  const game={sport:'basketball',teams:[{name:'Boston Celtics',short:'BOS'},{name:'San Antonio Spurs',short:'SA'}],
    state:'pre',date:new Date(now+86400000).toISOString(),captureTime:stamp};
  // Regression sample from the supplied card, most recent appearance first.
  const player={id:'50',team:'BOS',side:0,name:'Neemias Queta',logs:[8,10,12,12,12,11,21,6,15,17].map((pts,i)=>({
    pts,reb:5,rival:i===4?'SA':'ATL',min:21,date:'2026-11-'+(29-i),home:i%2===0
  }))};
  game.props=[{book:'Casa',quoteTime:stamp,player:player.name,stat:'pts',line:7.5,prices:[1.65,2.2]}];
  const rows=game.trendRows=historyMarkets(game,[[],[]],[player]);
  const row=rows.find(r=>r.key==='pts'),selection=game.trendSelection=initialSelection(game,row);
  const stats=evaluateTrend(game,row,selection);
  assert.equal(stats.own.hits,9);assert.equal(stats.own.mean,12.4);assert.equal(stats.direct.value,12);
  assert.equal(stats.quote.price,1.65);
  assert.equal(evaluateTrend(game,row,{...selection,over:false}).quote.price,2.2);
  assert.equal(evaluateTrend(game,row,{...selection,line:8.5}).quote,undefined);
  assert.equal(quotesFor({...game,selectedBook:'Otra'},row).length,0);
  assert.equal(quotesFor(game,row,now+121000).length,0);
  const first=respond('¿Queta llega al menos a 8 puntos?',game);
  assert.match(first.html,/9\/10/);assert.equal(first.q.line,7.5);
  const shot=respond('Queta más de 7,5 o 9,5 puntos',game);
  assert.deepEqual(shot.options.map(x=>[x.id,x.line]),[[row.id,7.5],[row.id,9.5]]);
  assert.equal(respond('¿Y sus rebotes?',game,first.q).q.id,rows.find(x=>x.key==='reb').id);
  assert.equal(respond('¿Qué jugadores me recomiendas?',game).q.id,row.id);
  assert.match(respond('¿Cuándo falló?',game,first.q).html,/Ver los fallos · 1/);
  assert.equal(quotesFor({...game,trendRows:[...rows,{...row,id:'otro-jugador-con-mismo-nombre'}]},row).length,0);
  const raised=respond('¿Y si sube la línea?',game,first.q);
  assert.match(raised.html,/8\/10/);assert.match(raised.html,/Valor pendiente/);
  const five=respond('¿Y en los últimos 5?',game,raised.q);
  assert.match(five.html,/4\/5/);assert.equal(five.q.line,8.5);
  assert.equal(respond('¿Y a cuota 1,90?',game,five.q).q.price,1.9);
  assert.equal(respond('Queta menos de 6 rebotes',game).q.over,false);
  assert.equal(measure(row.logs,{...selection,venue:'away'}).n,5);
  const partial=measure([{value:0},{value:null},{value:4},{}],{...selection,line:4,over:false});
  assert.deepEqual([partial.n,partial.hits,partial.pushes,partial.missing],[2,1,1,2]);
}
{
  const {previousRows}=await import('./web/past-games.mjs');
  const {historyMarkets,initialSelection,evaluateTrend}=await import('./web/trend-data.mjs');
  const {seasonHistory}=await import('./web/tennis.mjs');
  const {respond}=await import('./web/chat.mjs');
  const e={sport:'tennis',state:'pre',teams:[{name:'Eva Lopez'},{name:'Ana Perez'}],date:'2026-12-11T19:00:00Z'};
  const record=['20261014','Ana Perez','Eva Lopez','7-6(4) 6-3','WTA',1,7,2,1,3,4,3,8,6];
  const groups=e.tennisHistory=seasonHistory(e,[record,record]);
  assert.equal(groups[0].length,1);
  assert.deepEqual(groups.map(g=>[g[0].gamesWon,g[0].gamesLost,g[0].aces,g[0].breaks,g[0].tieBreak]),[[9,13,2,1,1],[13,9,7,2,1]]);
  e.trendRows=historyMarkets(e,groups);
  const aces=respond('Eva Lopez al menos 2 aces',e);
  assert.match(aces.html,/1\/1/);assert.equal(aces.q.line,1.5);
  assert.match(respond('¿Y la rival?',e,aces.q).html,/Ana Perez/);
  const r=e.trendRows.find(r=>r.key==='games');
  assert.equal(evaluateTrend(e,r,initialSelection(e,r)).own.mean,22);
  assert.deepEqual(respond('Más de 20,5 o 22,5 juegos del partido',e).options.map(x=>x.line),[20.5,22.5]);
  assert.match(respond('Compara líneas',e,aces.q).html,/Sin estimación/);
  const old={id:1,start:Date.parse('2026-11-01')/1000,teams:[{id:1,name:'Ana'},{id:2,name:'Eva'}],
    scores:[{current:2,period1:6,period2:7},{current:0,period1:4,period2:5}]};
  const past=previousRows(e,'sofa','2',[old,old,{...old,id:2,start:Date.parse(e.date)/1000},{...old,id:3,detail:'Retired'}]);
  assert.equal(past.length,1);assert.equal(past[0].gamesWon,9);
}
{
  const {boxTeams,withTeamStats,nflPlayers}=await import('./web/boxes.mjs');
  const {historyMarkets}=await import('./web/trend-data.mjs');
  const {respond}=await import('./web/chat.mjs');
  const team={id:'1',abbreviation:'LAR'};
  const box={header:{competitions:[{status:{type:{completed:true}},competitors:[{id:'1',linescores:[7,10,0,3].map(value=>({value}))}]}]},
    boxscore:{teams:[{team,statistics:[{name:'totalYards',displayValue:'337'}]},{team:{id:'2'},statistics:[{name:'totalYards',displayValue:'281'}]}],
      players:[{team,statistics:[{name:'passing',labels:['C/ATT','YDS','TD'],athletes:[{athlete:{id:'55',displayName:'Quarter Jones'},stats:['20/26','279','2']}]}]}]}};
  const parts=boxTeams(box,'football','nfl');
  const g=withTeamStats({a:20,b:17,rival:'NE'},parts,{short:'LA'});
  assert.equal(g.forTeam.half,17);assert.equal(g.totals.totalYards,618);
  const qb=nflPlayers(box)['1'][0];assert.equal(qb.completions,20);
  const e={sport:'football',state:'post',teams:[{name:'Rams',short:'LA'},{name:'Patriots',short:'NE'}]};
  e.trendRows=historyMarkets(e,[[g],[]],[{name:qb.name,team:'LA',logs:[{...qb,rival:'NE'}]}]);
  assert.match(respond('Jones más de 260 yardas de pase',e).html,/1\/1/);
  assert.ok(e.trendRows.some(r=>r.key==='half'&&r.side===0));
  const choices=respond('Jones más de 260,5 yardas de pase o más de 275,5',e);
  assert.deepEqual(choices.options.map(x=>x.line),[260.5,275.5]);
  assert.match(choices.html,/Sin estimación/);
}
console.log('Tendencias y chat · datos parciales, rivales, cuotas, cambios de línea y cuatro deportes verificados.');

{
 const {parseTicket,fixturesFor,priceValue,decodeMarket}=await import('./web/ticket-parse.mjs');
 const {assessLeg,ticketTotals,extraComparison}=await import('./web/ticket-model.mjs');
 const {historyMarkets}=await import('./web/trend-data.mjs');
 const {day}=await import('./web/model.mjs');
 const {ticketLookup}=await import('./web/ticket-data.mjs');
 const now=Date.now(),date=new Date(now+86400000).toISOString(),captureTime=new Date(now).toISOString();
 const text='Combinada · 2 selecciones\nBarcelona - Valencia\nMás dei,5 goles    1.85\nBoston Celtics vs San Antonio Spurs\nMas de 166.5 puntos    1,65\nCuota total   3.05\nSaldo 90,00\nGanancia posible 105.00';
 const ticket=parseTicket(text,day(date));
 assert.deepEqual(ticket,{legs:[{event:'Barcelona - Valencia',market:'Más de 1.5 goles',price:'1.85'},{event:'Boston Celtics vs San Antonio Spurs',market:'Mas de 166.5 puntos',price:'1.65'}],expected:2,total:'3.05'});
 const separate=parseTicket('Más de 2.5 goles 1.70\nBarcelona - Valencia\nGana Boston Celtics 2.00\nBoston Celtics - Toronto');
 assert.equal(separate.legs[1].event,'Boston Celtics - Toronto');
 const dated=parseTicket('Barcelona vs Valencia\nMañana 19:30\nTotal de goles\nMás de 1,5\n1,55\nImporte 99.00\nRetorno 153,45','2026-12-11');
 assert.deepEqual(dated.legs,[{event:'Barcelona vs Valencia',price:'1.55',market:'Total de goles Más de 1,5',date:'2026-12-12'}]);
 assert.equal(parseTicket('Barcelona vs Valencia\nMás de 2,5\nCuota total 1.63').legs[0].price,'1.63');
 assert.equal(parseTicket('Barcelona vs Valencia\nMenos de 2,50').legs[0].price,'');
 assert.equal(parseTicket('Barcelona vs Valencia\nMás de 2,5 goles@1.85').legs[0].price,'1.85');
 assert.equal(parseTicket('Barcelona vs Valencia\nTotal 1.5 Más 1,66\nTotal de la apuesta 10.00').legs.length,1);
 assert.equal(parseTicket('Barcelona vs Valencia\nTotal 1.5 Más 1,66\nTotal de la apuesta 10.00').legs[0].price,'1.66');
 assert.equal(parseTicket('Apuesta simple\nSaldo 3,45\nRetorno 5,67').legs.length,0);
 assert.equal(priceValue('1,85'),1.85);
 for(const v of ['1','0.9','-170','1..42','1.35 €','2e1',''])assert.equal(priceValue(v),null);
 const base={id:'x',date,captureTime,state:'pre',sport:'soccer',teams:[{name:'Barcelona',short:'BAR'},{name:'Valencia',short:'VAL'}],analysisSeries:[0,1].map(s=>Array.from({length:10},(_,i)=>({a:s?1:2,b:s?2:1,totals:{corners:10},forTeam:{corners:s?3:7},rival:'Rival '+i,sets:3,games:25,won:!s}))),offers:[{book:'Casa',totalMarket:{line:2.5,prices:[1.40,2]}}]};
 const other={...base,id:'y',teams:[{name:'Mallorca'},{name:'Barcelona'}]};
 assert.equal(fixturesFor('BAR vs VAL',[base,other])[0],base);
 assert.equal(fixturesFor('Barcelona',[base,other]).length,2);
 assert.equal(fixturesFor('Barcelona vs Espanyol',[base,other]).length,0);
 const rows=historyMarkets(base,base.analysisSeries);
 for(const [s,r,line] of [['Barcelona al menos 6 córners','Equipo-0-corners',5.5],['Doble oportunidad X2','Equipo-1-unbeaten',.5],['Gana Barcelona','Equipo-0-win',.5],['1X2 X','Partido-0-draw',.5],['Hándicap Barcelona -1.5','Equipo-0-margin',1.5],['Más de 1.5 goles','Partido-0-goals',1.5],['Menos de 10,5 córners','Partido-0-corners',10.5],['Ambos equipos marcan No','Partido-0-both',.5]]){
  const {q}=decodeMarket(base,rows,s);assert.equal(q.id,r,s);assert.equal(q.line,line,s);
 }
 assert.equal(decodeMarket(base,rows,'Ambos marcan No').q.over,false);
 assert.equal(decodeMarket(base,rows,'1X2 1',null,'Valencia - Barcelona').row.subject,'Valencia');
 assert.equal(decodeMarket(base,rows,'Doble oportunidad 1X',null,'Valencia - Barcelona').row.side,1);
 for(const s of ['Más de 1,75 goles','Hándicap asiático -1.25','Más de 1.5 tarjetas','James más de 1.5 goles','Goles','Gana Barcelona y más de 2.5 goles','Más de 2.5 goles del equipo'])assert.throws(()=>decodeMarket(base,rows,s),s);
 const a=assessLeg({market:'Más de 2,5 goles',price:'1,40'},base);
 assert.equal(a.p,11/12);assert.equal(a.ev,11/12*1.4-1);assert.equal(a.grade,'wait');assert.match(a.reason,/marcadores/);
 assert.ok(a.lines.some(s=>s.includes('Casa publicó')));
 const b=assessLeg({market:'Menos de 2,5 goles',price:'1,60'},other);
 assert.equal(b.grade,'remove');assert.equal(b.p,1/12);assert.ok(b.change);
 const both=ticketTotals([a,b]);assert.equal(both.p,a.p*b.p);assert.equal(both.ev,a.p*b.p*1.4*1.6-1);assert.equal(both.without.index,1);
 assert.equal(ticketTotals([a,b],'',0,0).without.p,b.p);
 assert.equal(ticketTotals([a,b],'2,24').price,2.24);
 assert.match(ticketTotals([a,b],'3.5').reason,/producto/);
 assert.match(ticketTotals([a,b],'',3).reason,/indica/);
 assert.match(ticketTotals([a,a]).reason,/mismo partido/);
 assert.equal(extraComparison([a],base),null);assert.equal(extraComparison([a],other),null);
 const reinforced={...other,analysisSeries:other.analysisSeries.map(xs=>xs.map(g=>({...g,a:g.a+2})))};
 assert.equal(assessLeg({market:'Más de 2,5 goles',price:'1,40'},reinforced).grade,'keep');
 const confirmed=assessLeg({market:'Más de 2,5 goles',price:'1,40'},{...base,analysisSeries:reinforced.analysisSeries});
 assert.equal(extraComparison([confirmed],reinforced)?.quote.book,'Casa');
 const missing=assessLeg({market:'Menos de 4.5 goles',price:''},base);
 assert.equal(missing.ev,undefined);assert.equal(ticketTotals([missing]).ev,null);
 assert.equal(assessLeg({market:'Más de 3 goles',price:'2'},base).p,undefined);
 assert.equal(assessLeg({market:'Más de 2.5 goles',price:'2'},{...base,state:'in'}).p,undefined);
 assert.equal(assessLeg({market:'Gana Barcelona',price:'2'},{...base,analysisSeries:base.analysisSeries.map(g=>g.slice(0,4))}).p,undefined);
 assert.equal(ticketTotals([a,assessLeg({market:'No existe'},null)]).p,undefined);
 const logs=base.analysisSeries[0].map((x,i)=>({...x,pts:i===3?6:12,min:24,passYds:260}));
 const player={id:'p',name:'Neemias Queta',team:'BOS',side:0,logs};
 const basket={...base,sport:'basketball',analysisPlayers:[player],offers:[],teams:[{name:'Boston Celtics'},{name:'San Antonio Spurs'}]};
 const leg={market:'Queta 8+ puntos',price:'1.75'};
 assert.equal(assessLeg(leg,basket).own.hits,9);
 assert.equal(assessLeg(leg,{...basket,analysisPlayers:[{...player,flag:true}]}).p,undefined);
 assert.equal(assessLeg({market:'Más de 22.5 juegos'},{...base,sport:'tennis'}).own.hits,10);
 assert.equal(assessLeg({market:'Queta más de 220.5 yardas de pase'},{...basket,sport:'football'}).own.hits,10);
 // Use an isolated fixture and fail if a slip or image crosses the network boundary.
 const original=globalThis.fetch,requests=[];
 try{
  globalThis.fetch=async (url,opts)=>{requests.push([String(url),opts]);return Response.json({offers:[],props:[],specials:[]})};
  const look=ticketLookup({board:()=>({events:[base],selected:base,currentDate:day(date),fresh:true,captured:captureTime}),
   fixtures:async sport=>({rows:sport==='basketball'?[basket]:[]})});
  const result=await look([...ticket.legs,{event:'DATO_PRIVADO',market:'PRUEBA PRIVADA',price:'1.837'}],()=>{},()=>true);
  assert.equal(result.length,3);assert.ok(result[0].p>0);assert.ok(result[1].p>0);assert.equal(result[2].p,undefined);
  assert.ok(requests.length);assert.ok(requests.every(([url,opts])=>!opts?.body&&!/PRIVAD|1\.837|166\.5|goles/.test(url)));
 }finally{globalThis.fetch=original}
 console.log('Mi boleto · lectura, cotización, cuatro deportes, alertas, simulación y privacidad verificadas.');
}
{
 const {spatialRows,inspectTicket,parseTicket,chooseScan}=await import('./web/ticket-layout.mjs');
 const {ticketLookup}=await import('./web/ticket-data.mjs');
 const {day}=await import('./web/model.mjs');
 const tsv=(x,y,w,t,conf=93,h=18)=>[5,1,1,1,1,1,x,y,w,h,conf,t].join('\t');
 // Column-major OCR, a separate numeric column and two prices emitted in reverse order.
 const page=[tsv(32,75,220,'Barcelona - Valencia'),tsv(32,110,155,'Total de goles'),tsv(32,144,161,'Más de 1,5'),
    tsv(32,229,246,'Boston Celtics vs San Antonio Spurs'),tsv(32,269,210,'Total de puntos'),tsv(32,309,228,'Más de 166,5'),
    tsv(655,270,60,'1,65'),tsv(655,111,60,'1.85'),tsv(41,370,111,'Cuota total'),tsv(659,370,55,'3.05'),
    tsv(41,411,143,'Importe'),tsv(655,413,85,'100,00'),tsv(41,456,155,'Retorno posible'),tsv(655,457,77,'305.00')];
 const rows=spatialRows(page.join('\n'),755,510);
 assert.equal(rows.length,9);
 assert.ok(rows[1].right&&rows[4].right);
 const a=inspectTicket(rows);
 assert.equal(a.total,'3.05');assert.equal(a.legs.length,2);
 assert.deepEqual(a.legs.map(l=>[l.event,l.market,l.price]),[['Barcelona - Valencia','Total de goles Más de 1,5','1.85'],['Boston Celtics vs San Antonio Spurs','Total de puntos Más de 166,5','1.65']]);
 assert.equal(a.legs[0].issues.length,0);
 assert.ok(a.legs[0].box.y1<a.legs[1].box.y0);
 const rect={x0:.02,x1:.91,y0:.25,y1:.5};
 const inside=inspectTicket(spatialRows(page.slice(0,3).concat(page[7]).join('\n'),755,510,rect));
 assert.ok(inside.legs[0].box.y0>.25&&inside.legs[0].box.y1<.5);
 const reversed=inspectTicket('2 selecciones\nMás de 1,5 1,85\nGoles totales\nBarcelona - Valencia\nMás de 166.5 1.65\nPuntos totales\nBoston Celtics vs San Antonio Spurs\nCuota total 3.05');
 assert.equal(reversed.order,'bottom');assert.deepEqual(reversed.legs.map(l=>l.price),['1.85','1.65']);
 assert.equal(reversed.legs[1].event,'Boston Celtics vs San Antonio Spurs');
 const unpriced=inspectTicket('Real Madrid - Celta\nMás de 2,5 goles\nBarcelona - Valencia\nMenos de 3,5 goles\n1.88\n1.72\nCuota total 3.23');
 assert.deepEqual(unpriced.unassigned,['1.88','1.72']);
 assert.equal(unpriced.legs.length,2);assert.ok(unpriced.legs.every(l=>l.price===''&&l.issues.length));
 const money=inspectTicket('Barcelona - Valencia\nMás de 1.5 goles 1.85\nImporte de apuesta\n10.00\nGanancia potencial\n18.50\nSaldo disponible\n127.90');
 assert.equal(money.legs.length,1);assert.equal(money.legs[0].price,'1.85');assert.equal(money.unassigned.length,0);
 const separated=parseTicket('Valencia - Getafe 1.75\nCelta - Girona 1.86\nGana Celta');
 assert.equal(separated.legs.length,2);assert.equal(separated.legs[0].market,'');assert.equal(separated.legs[1].price,'1.86');
 const wrapped=inspectTicket('Barcelona vs Valencia\nMás de\n1.5\n1.85\nFútbol. Italia. Serie A\nMilan - Juventus\nMenos de 3,5 goles 1.74');
 assert.equal(wrapped.legs[0].market,'Más de 1.5');assert.deepEqual(wrapped.legs.map(l=>l.price),['1.85','1.74']);
 const omitted=inspectTicket('Barcelona\nValencia\nMás de 1,5 goles 1.85\nBoston Celtics\nSan Antonio Spurs\nMás de 166.5 puntos 1.65');
 assert.equal(omitted.legs.length,2);assert.ok(omitted.legs.every(l=>l.issues.length));
 const board=[{teams:[{name:'FC Barcelona'},{name:'Valencia CF'}]}];
 const named=inspectTicket('Barcelona Valencia\nMás de 1,5 goles 1.85',day(Date.now()),'auto',board);
 assert.equal(named.legs[0].event,'FC Barcelona vs Valencia CF');assert.ok(named.legs[0].issues.length);
 const duplicates=inspectTicket('Barcelona vs Valencia\nMás de 1.5 goles 1.85\nBarcelona vs Valencia\nMás de 1.5 goles 1.85');
 assert.ok(duplicates.legs[1].issues.some(n=>n.includes('repetida')));
 const second=spatialRows(page.join('\n').replace('1.85','1.65').replace('1,5','7,5'),755,510);
 const both=chooseScan([{rows,confidence:95},{rows:second,confidence:74}]);
 assert.equal(both.legs[0].price,'1.85');assert.equal(both.legs[1].price,'1.65');
 assert.ok(both.legs[0].issues.some(n=>n.includes('cuota')));
 assert.ok(both.legs[0].issues.some(n=>n.includes('línea')));
 assert.equal(both.legs[1].issues.length,0);
 const dual=spatialRows([tsv(10,40,200,'Celta vs Cádiz'),tsv(530,40,248,'Barcelona vs Valencia'),
  tsv(18,77,150,'Gana Celta'),tsv(415,77,48,'2.18'),tsv(545,77,190,'Gana Valencia'),tsv(909,77,50,'3.12')].join('\n'),1000,150);
 const multi=inspectTicket(dual);
 assert.deepEqual(multi.legs.map(l=>[l.event,l.price]),[['Celta vs Cádiz','2.18'],['Barcelona vs Valencia','3.12']]);
 assert.ok(multi.legs.every(l=>l.issues.length>0));
 let queried=0;
 const lookup=ticketLookup({board:()=>({events:[],currentDate:day(Date.now())}),fixtures:async()=>{queried++;return {rows:[]}}});
 const answer=await lookup([{...a.legs[0],pending:true}],()=>{},()=>true);
 assert.equal(queried,0);assert.equal(answer[0].p,undefined);assert.match(answer[0].reason,/pendiente/);
 console.log('Lectura por zona · orden visual, columnas, cuotas sueltas, importe, duplicados y confirmación comprobados.');
}
{
 const {readOffer,fromFeed}=await import('./web/feed-odds.mjs');
 const {houseBoard,pregameOffers,publishedRows}=await import('./web/house.mjs');
 const {priceGroups,rowForTarget}=await import('./web/odds-desk.mjs');
 const {historyMarkets,quotesFor}=await import('./web/trend-data.mjs');
 const {respond}=await import('./web/chat.mjs');
 const {classify,modelState}=await import('./web/match-assistant.mjs');
 const {evidence,valuation}=await import('./web/line-evidence.mjs');
 const {assessLeg}=await import('./web/ticket-model.mjs');
 const now=Date.now(),iso=dt=>new Date(now+dt).toISOString();
 const event={id:'88101',event:'88101',slug:'esp.1',date:iso(7200000),captureTime:iso(0),state:'pre',sport:'soccer',teams:[{name:'Barcelona',short:'BAR'},{name:'Valencia',short:'VAL'}],offers:[]};
 const offer={provider:{name:'A'},homeTeamOdds:{moneyLine:-200,spreadOdds:-110},drawOdds:{moneyLine:320},awayTeamOdds:{moneyLine:400,spreadOdds:110},spread:-1.5,overUnder:2.5,overOdds:-110,underOdds:100};
 assert.equal(fromFeed({decimal:'1.74'}),1.74);
 assert.equal(fromFeed({american:'−125'}),1.8);
 assert.equal(fromFeed(0),null);assert.equal(fromFeed('2.00'),null);
 const first=readOffer(offer,'soccer');
 assert.deepEqual(first.prices,[1.5,4.2,5]);
 assert.equal(first.handicap.line,-1.5);
 assert.equal(first.totalMarket.line,2.5);
 assert.equal(readOffer({...offer,suspended:true},'soccer'),null);
 assert.equal(readOffer({...offer,provider:{name:'A - Live Odds'}},'soccer'),null);
 const close=(line,odds)=>({close:{line,odds}});
 const nba={provider:{name:'B'},total:{over:close('o233.5','-115'),under:close('u233.5','-105')},pointSpread:{home:close('-2.5','-116'),away:close('+2.5','-104')}};
 assert.equal(readOffer(nba,'basketball').handicap.line,-2.5);
 assert.equal(readOffer(nba,'basketball').totalMarket.line,233.5);
 assert.equal(readOffer({...nba,total:{...nba.total,under:close('u234.5','-108')}},'basketball').totalMarket,null);
 assert.equal(readOffer({...nba,pointSpread:{...nba.pointSpread,away:close('3.5','-108')}},'basketball').handicap,null);
 const specials=[['A',1.74],['B',1.78],['C',1.95]].map(([book,p])=>({book,key:'corners',side:0,line:4.5,prices:[p,1.79],quoteTime:iso(-10000)}));
 const e={...event,offers:pregameOffers(event,[offer]),specials};
 e.analysisSeries=[0,1].map(i=>Array.from({length:10},(_,k)=>({date:iso(-(k+1)*86400000),rival:'Rival',a:2-i,b:i+1,home:k%2===0,forTeam:{corners:i?3:k<7?7:4},totals:{corners:i?9:10}})));
 const rows=e.trendRows=historyMarkets(e,e.analysisSeries);
 const alert=priceGroups(e,now).find(g=>g.alert);
 assert.equal(alert.book,'C');assert.equal(alert.target.line,4.5);assert.equal(alert.median,1.76);
 const row=rowForTarget(rows,alert.target);
 assert.equal(row.id,'Equipo-0-corners');
 assert.ok(!priceGroups({...e,selectedBook:'C'},now).some(x=>x.alert));
 for(const change of [{side:1},{side:-1},{line:5.5},{key:'shots'},{quoteTime:iso(-1200000)},{quoteTime:iso(10000)},{book:'A.com'},{suspended:true}]){
  assert.ok(!priceGroups({...e,specials:[...specials.slice(0,2),{...specials[2],...change}]},now).some(x=>x.alert),JSON.stringify(change));
 }
 assert.equal(priceGroups(e,now+120000).length,0);
 assert.equal(priceGroups({...e,state:'in'},now).length,0);
 const old={...e,offers:e.offers.map(o=>({...o,seenAt:iso(-121000)})),specials:[]};
 assert.equal(priceGroups(old,now).length,0);assert.equal(quotesFor(old,rows[0],now).length,0);
 const archive=priceGroups({...e,offers:[],specials:[],references:e.offers.map(o=>({...o,archive:true,quoteTime:iso(-86400000)}))},now);
 assert.ok(archive.length&&archive.every(g=>g.archive&&!g.alert));
 const fakePrice={...e,specials:[{...specials[0],quoteTime:'invalid'}]};
 assert.equal(publishedRows(fakePrice).some(x=>x.target.key==='corners'),false);
 const q=respond('¿El Barcelona supera los 4 córners?',e);
 assert.equal(q.q.line,4.5);assert.match(q.html,/C · 1.95/);
 assert.match(q.html,/Cuota justa/);assert.match(q.html,/Valor esperado/);
 const v=valuation(e,row,q.q,evidence(e,row,q.q));
 const leg=assessLeg({market:'Barcelona más de 4.5 córners',link:q.q,price:1.95},e);
 assert.equal(leg.p,v.p);assert.equal(leg.ev,v.expected);
 const follow=respond('¿Y si sube a 2,10?',e,q.q);
 assert.equal(follow.q.price,2.10);assert.equal(follow.q.line,4.5);
 assert.equal(respond('¿Barcelona más de 4,5 córners a 1,90?',e).q.price,1.9);
 assert.equal(respond('¿Cuántos córners saca de local Barcelona?',e).q.venue,'home');
 assert.equal(respond('¿Qué le conviene al Barcelona para clasificar?',e).q,undefined);
 assert.match(respond('¿Qué equipo saca más córners?',e).html,/promedia/);
 assert.match(respond('¿Hay errores de cuota?',e).html,/desajuste/);
 assert.match(respond('¿Quién llega mejor?',e).html,/victorias/);
 assert.match(respond('¿Por qué podría fallar?',e,q.q).html,/La señal|observaciones|ventana reciente/);
 assert.match(respond('¿Cuál es la recomendación final?',e).html,/Cuota justa/);
 assert.equal(respond('¿Y si cambia la línea a 5,5?',e,follow.q).q.price,undefined);
 assert.equal(respond('¿Y el rival?',e,q.q).q.id,'Equipo-1-corners');
 assert.equal(classify('qué tal anda jugando de visitante'),'form');
 assert.equal(classify('cómo quedaron entre sí'),'heads');
 assert.equal(await modelState(),'unavailable');
 const original=globalThis.fetch;
 const previousWindow=globalThis.window;
 try{
  globalThis.window={};
  const sent=[];
  globalThis.fetch=async url=>{
   sent.push(url);
   if(url.startsWith('/'))return Response.json({}, {status:503});
   if(url.includes('/scoreboard?'))return Response.json({events:[{id:event.event,competitions:[{id:event.id,status:{type:{state:'pre'}},odds:[offer]}]}]});
   if(url.includes('/summary?'))return Response.json({header:{competitions:[{id:'another'}]},pickcenter:[{...offer,provider:{name:'Otro partido'}}]});
   if(url.includes('/odds?'))return Response.json({items:[{$ref:'https://example.invalid/odds/123'}]});
   return Response.json({...offer,provider:{name:'Respaldo'}});
  };
  const result=await houseBoard(event,[],true);
  assert.deepEqual([...new Set(result.offers.map(o=>o.book))],['A','Respaldo']);
  assert.ok(!sent.some(u=>u.includes('example.invalid')));
 }finally{globalThis.fetch=original;if(previousWindow)globalThis.window=previousWindow;else delete globalThis.window}
 console.log('Chat y precios · contexto, valor, comparación, caducidad, importación y respaldo verificados.');
}
{
 const {inspectTicket,parseTicket}=await import('./web/ticket-layout.mjs');
 const {textBands,restoreBands}=await import('./web/ticket-bands.mjs');
 const {decodeMarket}=await import('./web/ticket-parse.mjs');
 const game={sport:'soccer',teams:[{name:'Barcelona'},{name:'Valencia'}]};
 const twoRows=[0,1].map(side=>({category:'Equipo',key:'goals',label:'Goles del equipo',id:'side'+side,side,subject:game.teams[side].name}));
 assert.equal(decodeMarket(game,twoRows,'Total 1 (1,5) Más de',null,'Valencia - Barcelona').q.id,'side1');
 const wrapped=parseTicket('Barcelona\nvs\nValencia\n1X2. 1   1,45');
 assert.equal(wrapped.legs[0].price,'1.45');assert.equal(wrapped.legs[0].event,'Barcelona vs Valencia');
 const glued=inspectTicket('Barcelona - Valencia\nMás de 2.51.85');
 assert.equal(glued.legs[0].price,'1.85');assert.equal(glued.legs[0].market,'Más de 2.5');
 assert.ok(glued.legs[0].issues.length);
 const above=inspectTicket('Barcelona - Valencia\nTotal de goles 2,5\nMás de 2,5 x1,85');
 assert.equal(above.legs.length,1);assert.equal(above.legs[0].price,'1.85');
 assert.equal(above.legs[0].market,'Total de goles Más de 2,5');
 const mixed=inspectTicket(['Barcelona - Valencia','Más de 2.5 1.85','Menos de 4.5 1.66','Getafe - Girona'].map((text,i)=>({text,gap:i===2?3:.5,x0:0,x1:.9,y0:i*.2,y1:i*.2+.05})));
 assert.equal(mixed.order,'cards');assert.deepEqual(mixed.legs.map(l=>[l.event,l.price]),[['Barcelona - Valencia','1.85'],['Getafe - Girona','1.66']]);
 const badTotal=inspectTicket('Barcelona - Valencia\nMás de 2.5 1.85\nGetafe - Girona\nMenos de 4.5 1.66\nCuota total 6.80');
 assert.ok(badTotal.legs.every(l=>l.issues.some(i=>i.includes('producto'))));
 const counts=Array(75).fill(0);counts.fill(30,8,18);counts.fill(99,25,27);counts.fill(45,40,60);
 assert.deepEqual(textBands(counts,100),[{y:8,h:10},{y:40,h:20}]);
 const tsv=[5,1,1,1,1,1,30,24,40,20,92,'1.85'].join('\t');
 assert.deepEqual(restoreBands(tsv,[{left:5,offset:10,top:20,bottom:100,scale:2,y:200}]).split('\t').slice(6,10),['15','202','20','10']);
 console.log('Escáner · tarjetas mixtas, renglones, asociar cifras y validar el producto comprobados.');
}
{
 const {changes,recordPrices,priceHistory}=await import('./web/quote-history.mjs');
 const {optionQueries}=await import('./web/dialogue.mjs');
 const {quotesFor}=await import('./web/trend-data.mjs');
 const {priceGroups}=await import('./web/odds-desk.mjs');
 const {formChange}=await import('./web/chat-insights.mjs');
 const {planQuestion}=await import('./web/match-assistant.mjs');
 const {respond}=await import('./web/chat.mjs'); const {historyMarkets,initialSelection}=await import('./web/trend-data.mjs');
 const now=Date.now(),e={state:'pre',id:'11',sport:'soccer',teams:[{name:'Barcelona'},{name:'Valencia'}],date:new Date(now+86400000).toISOString(),captureTime:new Date(now).toISOString(),offers:[{book:'Pruebas',prices:[1.45,3.1,5.7],totalMarket:{line:2.5,prices:[1.65,2.1]}}],specials:[4.5,5.5].map((line,i)=>({key:'corners',line,side:0,book:'Ejemplo',prices:[1.65+i*.4,2.05-i*.4],quoteTime:new Date(now).toISOString()}))};
 e.analysisSeries=[0,1].map(side=>Array.from({length:10},(_,i)=>({home:!!(i%2),rival:'Equipo '+i,a:side?1:i%4,b:side?i%4:1,forTeam:{corners:side?4:i%6+3,yellow:2},totals:{corners:10,yellow:3}})))
 e.trendRows=historyMarkets(e,e.analysisSeries);e.trendSelection=initialSelection(e,e.trendRows.find(r=>r.key==='goals'&&r.category==='Partido'));
 const a=respond('Barça más de 4,5 córners',e);

 const ask=(s,q=a.q,options)=>respond(s,e,q,null,options);
 const pair=ask('¿Qué conviene más, Barcelona +4,5 córners a 1,70 o +5,5 a 2,05?');
 const options=optionQueries(pair);
 assert.deepEqual(options.map(q=>[q.id,q.line,q.over,q.price]),[['Equipo-0-corners',4.5,true,1.7],['Equipo-0-corners',5.5,true,2.05]]);
 assert.match(pair.html,/Valor esperado/);assert.match(pair.html,/Tu escenario/);
 assert.equal(ask('¿Y la segunda?',a.q,options).q.line,5.5);
 const partial=ask('¿Qué riesgo tiene la segunda?',a.q,options);
 assert.equal(partial.q.line,5.5);assert.equal(partial.q.price,2.05);
 assert.equal(ask('Explícame la opción 3',a.q,options).q,undefined);
 assert.match(ask('¿Y la segunda?').html,/Primero compara/);
 assert.match(ask('¿Cuál de las dos recomendarías?',a.q,options).html,/Comparación de líneas/);
 assert.deepEqual(ask('Compara 4,5 y 5,5').options.map(x=>x.line),[4.5,5.5]);
 assert.deepEqual(ask('Barça 4,5 vs 5,5 córners').options.map(x=>x.line),[4.5,5.5]);
 assert.deepEqual(ask('¿En casa vs de visitante?').options.map(x=>x.venue),['home','away']);
 assert.deepEqual(ask('Más de 4,5 o menos de 5,5 córners de Barcelona').options.map(x=>x.over),[true,false]);
 assert.deepEqual(ask('Barcelona más de 2,5 goles y Valencia gana').options.map(x=>x.id),['Equipo-0-goals','Equipo-1-win']);
 assert.match(ask('Barcelona más de 2,5 goles y Valencia gana').html,/por separado/);
 assert.match(ask('Barcelona más de 4,5 córners y hay lesionados').html,/Contexto del encuentro/);
 assert.equal(ask('¿Y si le bajo un córner?',options[0]).q.price,undefined);
 assert.equal(ask('¿Y si le bajo un córner?',options[0]).q.line,3.5);
 assert.equal(ask('¿Y si bajo un gol?').q,undefined);
 const money=ask('¿Y si la cuota sube de 1,70 a 1,90?');
 assert.deepEqual(money.options.map(x=>x.price),[1.70,1.90]);
 assert.match(money.html,/probabilidad estimada se mantiene/);
 assert.equal(ask('¿Si baja a 1,9?').q.price,1.9);
 assert.equal(ask('¿Con 6?',a.q).q.line,5.5);
 assert.equal(ask('Barcelona puede superar 5 córners').q.line,5.5);
 assert.equal(ask('¿Y el Valencia?').q.id,'Equipo-1-corners');
 assert.equal(ask('¿En los últimos cinco?').q.size,5);
 assert.match(ask('¿Cuándo falló?').html,/Ver los fallos · 4/);
 assert.match(ask('Muéstrame los aciertos').html,/Ver los aciertos · 6/);
 assert.match(ask('¿Qué cuota necesito?').html,/acierto.*fallo/);
 assert.match(ask('¿Qué es el valor esperado?').html,/por unidad/);
 assert.match(ask('Messi más de 2,5 goles').html,/No encuentro/);
 assert.match(ask('Picks de jugadores').html,/No hay estadísticas individuales/);
 assert.equal(ask('Barcelona gana al descanso').q,undefined);
 assert.equal(ask('Barcelona más de 2,5 tarjetas').clarify.length,2);
 assert.equal(ask(ask('Barcelona más de 2,5 tarjetas').clarify[0].question).q.id,'Equipo-0-yellow');
 assert.match(ask('¿Quién es el árbitro y hay bajas?').html,/designación.*bajas/);
 const row=e.trendRows.find(r=>r.id===a.q.id);
 const logs=[5,5,null,5,5,2,null,5,1,1].map((value,i)=>({value,rival:'<b>x</b>'}));
 const comp=formChange(e,{...row,logs},a.q);
 assert.equal(comp.change,.75);
 assert.match(comp.html,/4\/4/);assert.match(comp.html,/1\/4/);
 assert.match(comp.html,/&lt;b&gt;x/);
 assert.equal(formChange(e,{...row,logs:logs.slice(0,7)},a.q).change,null);
 assert.match(ask('5 vs 5').html,/Cinco anteriores/);
 const iso=delta=>new Date(now+delta).toISOString();
 const snap=(delta,price,variation={})=>({...e,captureTime:iso(delta),offers:[],specials:[{...e.specials[0],prices:[price,1.7],quoteTime:iso(delta),...variation}]});
 const first=snap(-50000,1.7),next=snap(-10000,1.85);
 const record=game=>recordPrices(game,priceGroups(game,now),now);
 record(first);assert.match(priceHistory(first,now),/Primera lectura/);
 record(next);record(next);
 const move=changes(next,now);
 assert.equal(move.items.length,1);assert.equal(move.items[0].before,1.7);assert.equal(move.items[0].price,1.85);
 assert.ok(Math.abs(move.items[0].delta-100*(1/1.85-1/1.7))<1e-9);
 assert.match(respond('¿Qué cuotas se movieron?',next).html,/1,70 → 1,85/);
 assert.equal(changes({...next,selectedBook:'Otra'},now).items.length,0);
 assert.equal(changes({...next,state:'in'},now).items.length,0);
 assert.equal(changes(next,now+120000).items.length,0);
 const movedLine=snap(-5000,1.6,{line:6.5});
 record(movedLine);assert.equal(changes(movedLine,now).items.length,0);
 const movedBook=snap(-3000,1.95,{line:6.5,book:'Otra'});
 record(movedBook);assert.equal(changes(movedBook,now).items.length,0);
 for(const change of [{isSuspended:true},{prices:[1.5,1.7,1.9]},{seenAt:iso(1000)},{suspended:true},{quoteTime:iso(-3600001)}]){
  const bad=snap(-5000,1.8,change);
  assert.equal(quotesFor(bad,row,now).length,0);
  assert.equal(priceGroups(bad,now).length,0);
 }
 assert.equal(quotesFor({...e,timePending:true},row,now).length,0);
 const win=e.trendRows.find(x=>x.key==='win');
 assert.equal(quotesFor({...e,offers:[{book:'Casa',prices:[1.55,2.1]}]},win,now).length,0);
 const old=globalThis.LanguageModel;
 let payload,destroyed=false;
 try{
  globalThis.LanguageModel={create:async()=>({prompt:async t=>{payload=JSON.parse(t);return '{"intent":"compareLines","key":"corners","subject":"anterior"}'},destroy:()=>{destroyed=true}})};
  const plan=await planQuestion('¿Otra línea?',e,a.q,new AbortController().signal,[{text:'Barça'}],options);
  assert.equal(plan.intent,'compareLines');assert.equal(payload.anterior.linea,4.5);assert.equal(payload.opciones.length,2);
  assert.deepEqual(payload.preguntas,['Barça']);assert.ok(destroyed);
 }finally{if(old===undefined)delete globalThis.LanguageModel;else globalThis.LanguageModel=old}
}
console.log('Chat del partido · preguntas dobles, seguimiento, precios, sedes, muestras y modelo local verificados.');
{
 // Simulated, deterministic inputs only. No network access or saved selections.
 const {cardText}=await import('./web/vip-card.mjs');
 const {nbaPrevious}=await import('./web/vip-data.mjs');
 const {day}=await import('./web/model.mjs');
 const {createScan,limitTime}=await import('./web/vip-scan.mjs');
 const now=Date.now(),stamp=(delta=0)=>new Date(now+delta).toISOString();
 const each=fn=>Array.from({length:6},(_,i)=>({...fn(i),date:stamp(-(i+1)*86400000),rival:'Rival '+i}));
 const event={id:'42',sport:'soccer',slug:'esp.1',state:'pre',league:'Liga prueba',date:stamp(3600000),captureTime:stamp(),
  teams:[{name:'Local'},{name:'Visita'}],offers:[{book:'Casa',prices:[1.9,3.2,4.5],source:'Prueba'}]};
 const series=[0,1].map(s=>each(i=>({a:s?1:i<4?2:0,b:s?i<4?2:0:1,
  forTeam:{corners:s?2:i<4?6:3},allowed:{corners:s?i<4?6:3:2}})));
 const home=vipScreen(event,series).candidates.find(x=>x.row.key==='win'&&x.row.side===0);
 assert.ok(home&&!home.v.eligible&&home.tier==='review');
 assert.equal(valued(event,series).length,0);
 assert.equal(selectVip([home]).length,0);
 assert.doesNotMatch(cardText(home),/data-save|data-slip|Valor VIP/);
 const full=fn=>Array.from({length:10},(_,i)=>({...fn(i),date:stamp(-(i+1)*86400000),rival:'Rival '+i}));
 const hit=i=>i<4||i>=6;
 const stable=[0,1].map(s=>full(i=>({a:s?1:hit(i)?3:0,b:s?hit(i)?3:0:1,
  forTeam:{corners:s?2:hit(i)?6:3},allowed:{corners:s?hit(i)?6:3:2}})));
 const strongHome=valued(event,stable).find(x=>x.row.key==='win'&&x.row.side===0);
 assert.ok(strongHome&&strongHome.v.eligible);
 assert.equal(strongHome.v.p,.75);assert.equal(strongHome.minimum,1.56);
 assert.match(cardText(strongHome),/Valor VIP/);
 assert.match(cardText(strongHome),/Retorno prudente/);
 assert.equal(home.v.p,.625);assert.equal(home.v.expected,.1875);
 assert.equal(home.ev.last.hits,4);assert.ok(home.minimum>=1.8);
 assert.match(cardText(home),/62,5 %/);assert.match(cardText(home),/4\/6 aciertos/);
 assert.match(cardText(home),/Último fallo/);assert.match(cardText(home),/1,90/);
 assert.equal(selectVip([home],{now:now+120001}).length,0);
 for(const changes of [{state:'in'},{state:'post'},{cached:true},{timePending:true},{date:stamp(-1)}]){
  assert.deepEqual(vipScreen({...event,...changes},series).candidates,[]);
 }
 const noValue=changes=>assert.equal(valued({...event,...changes},stable).length,0);
 noValue({captureTime:stamp(-120001)});noValue({captureTime:stamp(600000)});noValue({captureTime:undefined});
 for(const notUsable of [{inPlay:true},{suspended:true},{archive:true},{seenAt:stamp(-120001)},{quoteTime:stamp(-86400001)}])
  noValue({offers:[{...event.offers[0],...notUsable}]});
 for(const price of [1.39,1.55,3.5])noValue({offers:[{book:'Casa',prices:[price,null,null]}]});
 const gap=vipScreen({...event,offers:[{book:'Casa',prices:[3.5,null,null]}]},series);
 assert.ok(gap.candidates.some(x=>x.v.gap&&x.tier==='review'));
 const wrongTotals=vipScreen({...event,offers:[{book:'Casa',totalMarket:{line:2,prices:[1.9,2.1]}}]},series);
 assert.equal(wrongTotals.candidates.some(x=>x.tier==='value'),false);
 const partial=series.map(g=>[{},...g.slice(1,4)]);
 const short=vipScreen({...event,offers:[]},partial).candidates.find(x=>x.row.key==='win');
 assert.ok(short&&short.ev.stats.own.missing===1&&!short.v.p&&!short.book&&!short.minimum);
 assert.ok(!cardText(short).includes('NaN'));
 assert.equal(valued(event,series.map(g=>g.map((a,i)=>({...a,date:i>3?stamp(360000):a.date})))).length,0);
 const watched=vipScreen({...event,offers:[]},series);
 assert.ok(watched.candidates.length&&watched.candidates.every(x=>x.tier==='watch'&&!x.book&&!x.v.price&&x.minimum>=1.4));
 const offer={book:'Local <prueba>',side:0,line:4.5,prices:[1.9,1.85],quoteTime:stamp()};
 const special=valued({...event,offers:[],specials:[{...offer,key:'corners'}]},stable)[0];
 assert.ok(special.q.over&&special.q.line===4.5&&special.row.side===0);
 assert.equal(special.category,'team');assert.match(cardText(special),/Local &lt;prueba&gt;/);
 const hoops={...event,sport:'basketball',slug:'nba',league:'NBA',offers:[],teams:[{name:'Celtics',short:'BOS'},{name:'Spurs',short:'SAS'}],
  props:[{...offer,player:'Ana Ruiz',stat:'pts',line:14.5}]};
 const player={name:'Ana Ruiz',side:0,id:101,team:'BOS',logs:full(i=>({id:101,pts:hit(i)?18:8,min:29})),vipAvailable:true};
 const nba=valued(hoops,[[],[]],[player])[0];
 assert.equal(nba.category,'player');assert.equal(nba.q.line,14.5);assert.equal(nba.v.p,.75);
 assert.match(cardText(nba),/29 minutos/);
 for(const changes of [{name:'Otra'},{vipAvailable:false},{flag:'Out'}])assert.equal(valued(hoops,[[],[]],[{...player,...changes}]).length,0);
 assert.equal(valued(hoops,[[],[]],[player,{...player,id:102,team:'SAS',side:1}]).length,0);
 // El perfil reciente prevalece aunque la tasa total sugiera valor.
 const {vipBalance}=await import('./web/historial.mjs');
 const {recentHistory,qualified}=await import('./web/vip-engine.mjs');
 const {matchMarkets:priced}=await import('./web/desk-analysis.mjs');
 const {numbers}=await import('./web/analyst.mjs');
 const {totalResult}=await import('./web/markets.mjs');
 const balance=vipBalance([{vip:true,p:.75,result:.75},{vip:true,p:.65,result:-1},{vip:true,p:.7,result:0},{vip:true,p:.85,result:null},{p:.6,result:1}]);
 assert.deepEqual(balance,{saved:4,pending:1,voids:1,wins:1,losses:1,rate:.5,forecast:.7,net:-.25});
 assert.equal(vipBalance([{vip:true,p:.9,result:null}]).forecast,null);
 const visitor=valued({...event,offers:[{book:'Casa',prices:[4.5,3.2,1.9]}]},[stable[1],stable[0]])[0];
 assert.equal(visitor.index,2);assert.equal(visitor.row.side,1);assert.match(visitor.choice,/Visita/);
 const ah=valued({...event,offers:[{book:'Casa',handicap:{line:1.5,prices:[1.95,1.9]}}]},[stable[1],stable[0]])[0];
 assert.ok(ah&&ah.row.side===1&&ah.q.line===1.5&&ah.ev.stats.own.hits===8);
 assert.ok(ah.choice.includes('Visita')&&ah.choice.includes('-1,5'));
 const merged=recentHistory([{gameId:'4',date:stamp(-8000)},{gameId:'2',date:stamp(8000)},{gameId:'4',date:stamp(-7000)},{gameId:'1',date:stamp(-4000)}],now);
 assert.deepEqual(merged.map(m=>m.gameId),['1','4']);
 noValue({offers:[{...event.offers[0],quoteTime:stamp(-3600001)}]});
 const totals={...hoops,props:[],offers:[{book:'Casa',totalMarket:{line:220.5,prices:[1.90,1.95]}}]};
 const logs=cond=>[0,1].map(()=>full(i=>({a:cond(i)?120:99,b:110})));
 const falling=logs(i=>i<2||i>=5);
 const weak=vipScreen(totals,falling).candidates.find(x=>x.book);
 assert.ok(weak.q.over&&weak.v.expected>0&&weak.v.downside<-.28);
 assert.equal(weak.ev.last.hits,2);assert.equal(weak.v.reason,'recent');
 assert.equal(weak.tier,'review');assert.ok(!qualified(weak));
 assert.equal(selectVip([weak,...watched.candidates]).length,0);
 assert.ok(priced(totals,falling).every(x=>!x.eligible));
 const answer=numbers({...weak.e,vipView:weak.q},weak.row,weak.q,weak.ev);
 assert.match(answer,/Fuera de VIP.*últimos cinco.*−?28,1 %.*Valor esperado/);
 const conflict=logs(i=>![4,8,9].includes(i));
 conflict[0].forEach((m,i)=>m.home=[0,4,8,9].includes(i));
 assert.equal(vipScreen(totals,conflict).candidates.find(x=>x.book).v.reason,'venue');
 for(const over of [true,false]){
  const games=logs(i=>hit(i)===over);
  const x=valued(totals,games)[0];
  assert.ok(x&&x.v.eligible&&qualified(x));
  assert.equal(x.q.over,over);assert.equal(x.v.price,over?1.90:1.95);
  assert.equal(x.ev.stats.own.hits,8);assert.equal(x.q.line,220.5);
  assert.equal(x.v.expected,x.v.p*x.v.price-1);
  assert.equal(qualified({...x,q:{...x.q,over:!over}}),false);
  assert.equal(qualified(x,now+120001),false);
  assert.ok(x.choice.startsWith(over?'Más de 220,5':'Menos de 220,5'));
  assert.equal(totalResult(x.index,221),over);assert.equal(totalResult(x.index,220),!over);
  const y=priced(totals,games)[0];
  assert.equal(y.eligible,true);assert.equal(y.trend.over,over);assert.equal(y.price,x.v.price);
 }
 const lessMinutes={...player,logs:player.logs.map((z,i)=>({...z,min:i<3?12:z.min}))};
 assert.equal(vipScreen(hoops,[[],[]],[lessMinutes]).candidates.find(x=>x.book).v.reason,'minutes');
 const game={gameId:'nba42',gameDateTimeUTC:stamp(-200000),gameStatus:3,homeTeam:{teamTricode:'BOS',teamName:'Celtics',score:109},awayTeam:{teamTricode:'SAS',teamName:'Spurs',score:106}};
 const results=nbaPrevious(hoops,[game,game,{...game,gameId:'next',gameStatus:1},{...game,gameId:'zero',homeTeam:{...game.homeTeam,score:0}}]);
 assert.deepEqual(results.map(i=>i.map(x=>x.a)),[[109],[106]]);
 const atp={...event,sport:'tennis',slug:'atp',offers:[],league:'ATP',specials:[{...offer,key:'sets',side:-1,line:2.5}]};
 const sets=[0,1].map(()=>full(i=>({sets:hit(i)?3:2})));
 const tennis=valued(atp,sets)[0];
 assert.equal(tennis.category,'set');assert.equal(tennis.q.line,2.5);
 assert.ok(!vipScreen(atp,sets).candidates.some(x=>x.row.key==='win'));
 const nfl={...event,sport:'football',slug:'nfl',league:'NFL',offers:[{book:'Casa',totalMarket:{line:43.5,prices:[1.9,2.05]}}]};
 const football=valued(nfl,[0,1].map(()=>full(i=>({a:24,b:hit(i)?23:17}))))[0];
 assert.equal(football.category,'total');assert.equal(football.q.line,43.5);
 const all=[home,strongHome,special,tennis,nba,football,...watched.candidates];
 assert.equal(selectVip(all).length,4);assert.equal(selectVip(all,{category:'team'})[0],special);
 assert.equal(selectVip(all,{sport:'tennis'})[0],tennis);
 assert.equal(selectVip(all,{league:'NBA'})[0],nba);
 assert.equal(selectVip(all,{tier:'watch'})[0].tier,'watch');
 assert.equal(selectVip(all,{limit:2}).length,2);
 const pending=()=>new Promise(()=>{});
 await assert.rejects(limitTime(pending,5),/Tiempo agotado/);
 const date=day(event.date);
 let resolve,intermediate=false,after=0,late;
 const finished=()=>new Promise(r=>resolve=r);
 const ready=finished();
 const scan=createScan(date,{batch:2,parallel:2,boardMs:55,matchMs:35,
  fixtures:async(s,l,start,end,progress)=>{
   if(s==='football')return pending();
   if(s==='basketball')throw Error('No disponible');
   if(s==='tennis')return {rows:[atp]};
   const part={rows:[event,event,{...event,date:stamp(-86400000)}]};
   progress(part);
   return {rows:[...part.rows,...[1,2].map(i=>({...event,id:'more'+i,teams:[{name:'Otro '+i},event.teams[1]]}))]};
  },
  analyse:async(e,send,alive)=>{
   if(e.id==='more1'){late=()=>send(e,series,[]);return pending()}
   if(alive())send(e,e.sport==='tennis'?sets:series,[]);
  },
  notify:s=>{
   after++;
   if(s.pending.length&&s.results.length)intermediate=true;
   if(!s.busy)resolve(s);
  }
 });
 scan.start();const first=await ready;
 assert.ok(intermediate);assert.equal(first.jobs.length,4);assert.equal(first.finished,2);assert.equal(first.waiting,2);
 assert.ok(first.boards.get('football').error&&first.boards.get('basketball').error);
 const next=finished();scan.more();const last=await next;
 assert.equal(last.waiting,0);assert.equal(last.failed,1);assert.equal(last.finished,4);
 const before=after;late();assert.equal(after,before);
 scan.close();scan.more();assert.equal(after,before);
 let wakes=0,resume;
 const entered=new Promise(yes=>resume=yes);
 const stop=createScan(date,{fixtures:s=>({rows:s==='soccer'?[event]:[]}),analyse:(e,send)=>{late=()=>send(e,series,[]);resume();return pending()},notify:()=>wakes++});
 stop.start();await entered;stop.close();const silent=wakes;late();await Promise.resolve();assert.equal(wakes,silent);
 console.log('Picks VIP · cuatro deportes, precios, filtros, jugadores, caducidad, lotes, cancelación y respuestas parciales verificados.');
}
{
 // Synthetic request identities and an isolated bucket. No live logins or payments.
 const {default:worker}=await import('./worker.mjs');
 const {createHash}=await import('node:crypto');
 const ref=id=>createHash('sha256').update(id).digest('hex');
 const accountKey=id=>'accounts/'+ref(id)+'/trial';
 const old=new Date(Date.now()-72*3600000);
 const records=new Map(['creator','expired'].map(id=>[accountKey(id),{uploaded:old}]));
 const writes=[];
 const bucket={
  head:async key=>records.get(key)||null,
  put:async(key,value,opts)=>{
   assert.equal(opts.onlyIf.etagDoesNotMatch,'*');
   if(records.has(key))return null;
   writes.push(key);
   const entry={uploaded:new Date(),customMetadata:opts.customMetadata};
   records.set(key,entry);return entry;
  }
 };
 const invite='owner@example.test';
 const env={BUCKET:bucket,JC_OWNER_EMAIL:invite,JC_PAID_ACCOUNT_REFS:ref('subscriber')};
 const call=(path,id,mail,method='GET',cfg=env)=>worker.fetch(new Request('https://app.test'+path,
  {method,headers:{Origin:'https://app.test',...(id?{'oai-authenticated-user-id':id}:{}),...(mail?{'oai-authenticated-user-email':mail}:{})}}),cfg);
 const state=async(id,mail,cfg)=>(await (await call('/api/access',id,mail,'GET',cfg)).json()).state;
 assert.equal(await state(null,invite),'anonymous');
 assert.equal(await state('creator',null),'expired');
 assert.equal(await state('expired','client@example.test'),'expired');
 assert.equal(await state('new','reader@example.test'),'new');
 assert.equal(await state('subscriber','client@example.test'),'paid');
 assert.equal(writes.length,0);
 const login=await (await call('/')).text();
 assert.match(login,/signin-with-chatgpt\?return_to=%2F/);
 assert.doesNotMatch(login,/48 horas|owner@example|Empezar mis dos/);
 assert.match(login,/Datos ficticios/);
 assert.doesNotMatch(login,/Buscar clientes|data-copy|Deporte Total/);
 for(const id of ['new','expired','subscriber']){
  const view=await (await call('/acceso',id,'reader@example.test')).text();
  assert.doesNotMatch(view,/Buscar clientes|data-copy|Deporte Total/);
 }
 assert.match(login,/Dos días gratis al activar/);
 assert.equal((await call('/acceso',null,null,'POST')).headers.has('X-JC-Scope'),false);
 assert.deepEqual(await Promise.all([state('creator',invite.toUpperCase()),state('creator',invite)]),['owner','owner']);
 assert.equal(writes.length,1);assert.ok(writes[0].startsWith('access/creator/'));
 assert.ok(!writes[0].includes(invite));
 assert.equal(records.get(accountKey('creator')).uploaded,old);
 // A fresh worker, a new device or a changed contact address keeps the same ID.
 const fresh={...env,BUCKET:{...bucket}};
 assert.equal(await state('creator',null,fresh),'owner');
 assert.equal(await state('creator','updated@example.test',fresh),'owner');
 assert.equal(await state('expired',invite,fresh),'expired');
 assert.equal(await state('subscriber',invite),'paid');
 const profile=await call('/acceso','creator',invite);
 assert.match(profile.headers.get('Cache-Control'),/no-store/);
 const profileText=await profile.text();
 assert.match(profileText,/Buscar clientes/);assert.equal(profileText.match(/data-copy/g).length,5);
 assert.match(profileText,/Acceso de creador/);assert.match(profileText,/Abrir cartelera/);
 assert.doesNotMatch(profileText,/48 horas|vence|prueba gratuita|owner@example|Empezar mis dos/);
 assert.deepEqual(await (await call('/api/access','creator',invite)).json(),{state:'owner'});
 assert.equal((await call('/acceso','creator',invite,'POST')).status,303);
 assert.equal((await call('/ocr/other.js','creator',invite)).status,404);
 assert.equal((await call('/ocr/other.js','expired','client@example.test')).status,403);
 assert.equal((await call('/ocr/other.js',null,invite)).status,401);
 assert.equal(writes.length,1);
 assert.equal((await call('/acceso','new','reader@example.test','POST')).status,303);
 assert.equal(await state('new','reader@example.test'),'active');
 assert.equal(records.get(accountKey('new')).uploaded.getTime()+48*3600000,(await (await call('/api/access','new')).json()).until);
 assert.equal((await call('/acceso','expired','client@example.test','POST')).status,200);
 assert.equal(await state('expired','client@example.test'),'expired');
 assert.equal(writes.length,2);
 assert.equal(await state('creator',invite,{BUCKET:bucket}),'expired');
 assert.equal(await state('creator',invite,{...env,JC_OWNER_ACCOUNT_REF:'invalid'}),'expired');
 assert.equal(await state('creator',null,{JC_OWNER_ACCOUNT_REF:ref('creator')}),'owner');
 const broken={...env,BUCKET:{head:async()=>null,put:async()=>{throw Error('unavailable')}}};
 assert.equal(await state('unlinked',invite,broken),'error');
 assert.equal(await state('subscriber',invite,broken),'paid');
 console.log('Acceso · creador con prueba vencida, alta única, identidad estable, 48 horas de clientes, pago, sesión anónima y errores verificados.');
}
{
 const {inspectTicket,spatialRows,ticketPrice,chooseScan,parseTicket}=await import('./web/ticket-layout.mjs');
 const {symbolFilter}=await import('./web/ticket-bands.mjs');
 const {decodeMarket}=await import('./web/ticket-parse.mjs');
 const {ticketTotals}=await import('./web/ticket-model.mjs');
 // Two builders, five markets, two header prices. Team, player and corner
 // labels wrap on a narrow screen. The close buttons do not mean a draw.
 const slip=['Individual Múltiple Sistema','O BB 2/10 x','Norte vs. Central 1,36','Doble oportunidad x',
  'Empate o Central','Total de goles x','Más de 1.5','BB 3/10 ×','Deportivo Azul vs. 2.12',
  'Atlético Verde','Hándicap x','Atlético Verde (+1.5)','Remates [Álex Pérez (ATL)] y x','suplente',
  'Más de 1.5','Total de córners de Deportivo x','Azul','Más de 3.5','Ganar: BOB 120.00','Limpiar todo'];
 const text=slip.join('\n'),a=inspectTicket(text),legs=a.legs;
 assert.equal(legs.length,5);
 assert.deepEqual(legs.map(l=>l.event),[...Array(2).fill('Norte vs Central'),...Array(3).fill('Deportivo Azul vs Atlético Verde')]);
 assert.deepEqual(legs.map(l=>l.market),['Doble oportunidad · Empate o Central','Más de 1.5 goles','Hándicap Atlético Verde (+1.5)',
   'Remates [Álex Pérez (ATL)] y suplente · Más de 1.5','Más de 3.5 córners de Deportivo Azul']);
 assert.ok(legs.every(l=>!l.price));
 assert.deepEqual([...new Set(legs.map(l=>l.bundle))],[{price:'1.36',size:2},{price:'2.12',size:3}]);
 assert.equal(a.total,'');assert.equal(ticketPrice(legs).toFixed(2),'2.88');
 assert.equal(ticketPrice(parseTicket('2 partidos\n'+text).legs).toFixed(2),'2.88');
 assert.equal(inspectTicket('Combinada (2)\n'+text+'\nCuota total 2.88').notes.length,0);
 const alt=structuredClone(legs);alt[1].bundle.price='1,50';
 assert.equal(ticketPrice(alt).toFixed(2),'3.18');assert.equal(ticketPrice(legs).toFixed(2),'2.88');
 assert.equal(ticketPrice(legs.slice(1)),null);
 const partial=inspectTicket(slip.slice(0,15).join('\n'));
 assert.ok(partial.legs.at(-1).issues.some(msg=>msg.includes('3 selecciones')));
 assert.equal(ticketPrice(partial.legs),null);
 const lost=inspectTicket(text.replace('2.12','212'));
 assert.equal(lost.legs[2].event,legs[2].event);assert.equal(lost.legs[2].bundle.price,'');
 assert.ok(lost.legs[2].issues.some(msg=>msg.includes('sin decimal')));assert.equal(ticketPrice(lost.legs),null);
 assert.equal(ticketPrice(inspectTicket(text.replace('vs. 2.12','vs.\n2.12')).legs).toFixed(2),'2.88');
 const single=inspectTicket('BB 2/10\nNorte vs Central\nTotal de goles\nMás de 1,5\nHándicap\nNorte (-1.5)\nCuota total 2,57');
 assert.equal(ticketPrice(single.legs),2.57);assert.ok(single.legs.every(l=>!l.price));
 const priced=parseTicket('Norte vs Este\nMás de 1.5 goles 1,80\nMenos de 3.5 goles 1.60').legs;
 assert.deepEqual(priced.map(l=>l.price),['1.80','1.60']);assert.ok(priced.every(l=>!l.bundle));
 const side=parseTicket('O BB 2/10 x\nUnión vs. 1.82\nSur\n1X2\nUnión\nTotal de goles\nMás de 2.5');
 assert.deepEqual(side.legs.map(l=>l.market),['1X2 Unión','Más de 2.5 goles']);
 const tsv=(x,y,w,t,c=94)=>[5,1,1,1,1,1,x,y,w,16,c,t].join('\t');
 const tokens=slip.map((s,i)=>tsv(65,15+i*34,255,s)).concat(tsv(24,15+2*34,16,'MP',21));
 const image=new Uint8Array(520*720*4).fill(245);
 for(let y=83;y<99;y++)for(let x=24;x<40;x++)image.set([24,80,200,255],(y*520+x)*4);
 const filter=symbolFilter(image,520,720);
 const rows=spatialRows(tokens.join('\n'),520,720,undefined,filter);
 assert.equal(rows[2].text,slip[2]);
 assert.equal(filter({text:'1X2',x0:24,y0:83,x1:40,y1:99}),false);
 const other=rows.map(r=>({...r,text:r.text.replace('2.12','2.72')}));
 const best=chooseScan([{rows,confidence:95},{rows:other,confidence:65}]);
 assert.equal(ticketPrice(best.legs).toFixed(2),'2.88');assert.ok(best.legs[2].issues.some(s=>s.includes('2.72')));
 assert.ok(best.legs[1].box.y1<best.legs[2].box.y0);
 const results=legs.map((leg,i)=>({leg,key:i,p:.8,stress:.7}));
 assert.equal(ticketTotals(results,'2.88').p,undefined);assert.match(ticketTotals(results).reason,/conjunta/);
 assert.throws(()=>decodeMarket({sport:'soccer'},[],legs[3].market),/sustituto/);
 const e={sport:'soccer',teams:[{name:'Norte'},{name:'Central'}]};
 const unbeaten={category:'Equipo',key:'unbeaten',side:1,id:'x2'};
 assert.equal(decodeMarket(e,[unbeaten],legs[0].market).q.id,'x2');
 console.log('Escáner móvil · cinco mercados, dos cuotas conjuntas, iconos, renglones partidos y decimales dudosos verificados.');
}
{
 const {personalLedger}=await import('./web/historial.mjs');
 const original={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch};
 const status={},retry={addEventListener(){}},picks=[];
 let fail=true,saved=0;
 try{
  globalThis.window={addEventListener(){}};
  globalThis.document={getElementById:id=>id==='history-status'?status:retry};
  globalThis.fetch=async(url,opts)=>{
   assert.equal(url,'/api/ledger');
   assert.equal(opts.headers['X-JC-Scope'],'demo');
   if(fail)throw Error('offline');
   if(opts.method==='POST'){saved++;return Response.json({ok:true})}
   return Response.json([]);
  };
  const sync=personalLedger(picks,()=>{},'demo');
  await sync(true);
  assert.equal(retry.hidden,false);
  picks.push({result:null});
  await sync();
  assert.match(status.textContent,/sin guardar/);
  fail=false;
  await Promise.all([sync(),sync(),sync()]);
  assert.equal(saved,1);
  assert.equal(picks[0].synced,'null');
  assert.equal(retry.hidden,true);
  picks[0].result=-1;
  await sync();assert.equal(saved,2);
  assert.equal(picks[0].synced,'-1');
  console.log('Historial móvil · fallo de conexión, reintento y guardados simultáneos verificados.');
 }finally{
  for(const [key,value] of Object.entries(original))if(value===undefined)delete globalThis[key];else globalThis[key]=value;
 }
}
