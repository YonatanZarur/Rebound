const test = require('node:test');
const assert = require('node:assert/strict');
const E=require('./Web/engine');
const rules={...E.presets[0],days:2,prior:false,low:9,high:11,price:15,cash:100};
const bars=arr=>arr.map((k,i)=>({d:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),o:k[0]??k,c:k[1]??k}));
const run=(a,overrides={})=>E.run(bars(a),{...rules,...overrides});
const approx=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
test('consecutive closing prices and next-open execution',()=>{
  const z=run([9,13,9,11,[12,15],[18,10]]);
  assert.equal(z.trades.length,1);
  const t=z.trades[0];assert.deepEqual([t.entry,t.exit,t.reason],[4,5,'Target']);
  approx(z.ret,.5);approx(z.benchmark,10/9-1);
});
test('prior streak must fit before buy streak, with exact window edges',()=>{
  const p={prior:true,streak:2,from:14,to:16,window:3};
  assert.equal(run([14,15,13,10,9,12],p).trades.length,1);
  assert.equal(run([14,15,13,13,10,9,12],p).trades.length,0);
  assert.equal(run([14,12,15,10,9,12],p).trades.length,0);
});
test('stop fills after gap, drawdown includes closing cash',()=>{
  const z=run([10,10,[10,9],[7,15]],{loss:10,stop:true});
  approx(z.drawdown,-.3);approx(z.ret,-.3);assert.equal(z.trades[0].reason,'Stop');
});
test('open equity is marked to last close with no premature sale',()=>{
  const z=run([10,10,[10,11],[11,15]],{cost:1});
  assert.equal(z.closed,0);assert.equal(z.pending,'Target');assert.equal(z.trades[0].reason,'Open');
  approx(z.ret,.485);approx(z.benchmark,.99*1.5*.99-1);
  const q=run([10,10]);assert.equal(q.pending,'Buy');assert.equal(q.trades.length,0);
});
test('holding limit, compounding, fractional shares and trading costs',()=>{
  const z=run([10,10,10,[12,10],10,10,12],{cost:1,limit:1});
  assert.equal(z.closed,2);
  approx(z.equity.at(-1),100*(1.2*.99*.99)**2);
});
test('rolling peak excludes current day and uses full window',()=>{
  const z=run([20,15,18,14,11,9,8],{mode:'drop',lookback:2,drop:20});
  assert.deepEqual(z.levels,[null,null,16,14.4,14.4,11.200000000000001,8.8]);
  assert.equal(z.trades[0].entry,5);
});
test('random series matches independent rolling-window reference',()=>{
  let seed=251;
  for(let k=1;k<=80;k++){
    const a=Array.from({length:180},()=>1+((seed=seed*16807%2147483647)%30));
    const z=run(a,{mode:'drop',lookback:k,drop:10});
    for(let i=k;i<a.length;i++)approx(z.levels[i],Math.max(...a.slice(i-k,i))*.9);
  }
});
test('bad inputs and duplicate CSV dates rejected, imported prices sorted',()=>{
  assert.throws(()=>run([10,12],{days:1.5}));
  assert.throws(()=>run([10,12],{low:20}));
  assert.throws(()=>run([10,12],{stop:true,loss:110}));
  const csv='Date,Close,Open\n2025-03-31,10,11\n2025-03-30,12,13';
  assert.equal(E.csv(csv,'A').bars[0].o,13);
  assert.throws(()=>E.csv(csv+'\n2025-03-30,12,13','A'));
  assert.throws(()=>E.csv(csv.replace('03-31','02-31'),'A'));
});
test('date filters and no signals carried across start date',()=>{
  const b=E.select(bars([10,10,12,16]),{period:'Custom',start:'2024-01-02',end:'2024-01-04'});
  assert.equal(E.run(b,rules).trades.length,0);
});
for(const p of E.presets.slice(0,2))test(p.symbol+' bundled data and reference trades',()=>{
  const d=E.yahoo(require('./Web/'+p.symbol+'.json'),p.symbol,Date.UTC(2027,0,1));
  const b=E.select(d.bars,p),z=E.run(b,p);
  assert.equal(d.bars.length,1255);
  assert.equal(d.bars.at(-1).d,'2026-12-24');
  assert.equal(z.closed,p.symbol==='IREN'?3:6);
  assert.equal(z.wins,p.symbol==='IREN'?2:4);
  if(p.symbol==='IREN'){
    assert.deepEqual(z.trades.map(t=>b[t.entry].d),['2026-04-01','2026-07-20','2026-10-14']);
    approx(z.ret,(53.24/35.07)*(42.55/36.392)*(13.835/33.465)-1);
  }
});
test('inactive fields do not change range tests and fractional fills are preserved',()=>{
  const z=run([10,10,[9.765,11],[11,13]],{lookback:0});
  assert.equal(z.trades[0].entryPrice,9.765);
  approx(z.trades[0].min,11/9.765-1);
});
test('an unfinished market session is removed during download',()=>{
  const day=s=>Date.parse('2026-07-0'+s+'T13:30:00Z')/1000;
  const data={chart:{result:[{meta:{symbol:'X',currency:'USD',instrumentType:'EQUITY',exchangeTimezoneName:'America/New_York',currentTradingPeriod:{regular:{end:day(3)+23400}}},timestamp:[day(1),day(2),day(3)],indicators:{quote:[{open:[10,9,7],close:[10,9,8]}]}}]}};
  assert.equal(E.yahoo(data,'X',day(3)*1000+1000).bars.length,2);
  assert.equal(E.yahoo(data,'X',(day(3)+24000)*1000).bars.length,3);
});
test('after entry starts at the fill open, counts that session and follows through early exits',()=>{
  const b=bars([10,10,[12,15],[16,18],6]);
  const r=E.run(b,{...rules,cost:1});
  assert.equal(r.trades[0].exit,3);
  const snapshot=JSON.stringify(r);
  const [a,z,c]=E.afterEntry(b,r.trades,[1,2,3]);
  approx(a.returns[0],.25);approx(z.avg,.5);approx(c.avg,-.5);
  assert.equal(a.withoutBest,null);
  assert.equal(JSON.stringify(r),snapshot);
});
test('full windows only, including the final session and open trades',()=>{
  const b=bars([10,10,10,11,12]);
  const entries=[{entry:2,entryPrice:10,reason:'Open'},{entry:3,entryPrice:11}];
  const [a,z]=E.afterEntry(b,entries,[3,6]);
  assert.equal(a.count,1);assert.equal(a.up,1);assert.equal(a.returns[1],null);
  approx(a.median,.2);
  assert.equal(a.marketCount,3);assert.equal(a.marketUp,2);
  assert.deepEqual(z.returns,[null,null]);assert.equal(z.marketCount,0);
  assert.equal(z.avg,null);assert.equal(z.up,0);
});
test('median, ties and outlier removal use all eligible observations',()=>{
  const b=bars([[100,200],[100,80],[100,100],[100,115],[100,90]]);
  const entries=b.map((v,i)=>({entry:i,entryPrice:v.o}));
  const [s]=E.afterEntry(b,entries,[1]);
  approx(s.avg,.17);approx(s.median,0);approx(s.withoutWorst,1.05/4);approx(s.withoutBest,-.15/4);
  assert.equal(s.up,2);assert.equal(s.marketUp,2);assert.equal(s.count,5);
  const [even]=E.afterEntry(b,entries.slice(0,4),[1]);
  approx(even.median,.075);
  assert.throws(()=>E.afterEntry(b,entries,[0]));
});
test('NVDA after entry matches independently counted five- and ten-day outcomes',()=>{
  const p=E.presets[1];
  const b=E.select(E.yahoo(require('./Web/NVDA.json'),'NVDA',Date.UTC(2027,0,1)).bars,p);
  const stats=E.afterEntry(b,E.run(b,p).trades);
  assert.deepEqual(stats.map(s=>[s.up,s.count,s.marketUp,s.marketCount]),[[5,6,259,498],[4,6,250,493],[4,6,268,483]]);
});
test('each generated field has its own ID',()=>{
  const html=require('node:fs').readFileSync(__dirname+'/Web/index.html','utf8');
  const ids=Array.from(html.matchAll(/\s(?:id|data-field)="([^"]+)"/g),m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
});
test('quiet days use intraday highs and lows, full windows and inclusive ties',()=>{
  const b=[7,9,8,5,4,6,4].map(range=>({h:100+range,l:100}));
  assert.equal(E.quietDay(b,2,'NR4'),false);
  assert.equal(E.quietDay(b,3,'NR4'),true);
  assert.equal(E.quietDay(b,5,'NR4'),false);
  assert.equal(E.quietDay(b,5,'NR7'),false);
  assert.equal(E.quietDay(b,6,'NR7'),true);
  b[0].h=101;
  assert.equal(E.quietDay(b,6,'NR4'),true);
  assert.equal(E.quietDay(b,6,'NR7'),false);
});
test('triangle is strictly inside both prior ranges',()=>{
  const b=[{l:8,h:13},{l:7,h:12},{l:9,h:11}];
  assert.equal(E.quietDay(b,2,'Triangle'),true);
  b[2].l=8;
  assert.equal(E.quietDay(b,2,'Triangle'),false);
  b[2]={l:9,h:12};
  assert.equal(E.quietDay(b,2,'Triangle'),false);
});
test('Yahoo and CSV highs and lows preserved, older CSV still works without filters',()=>{
  const a=E.csv('Date,Open,High,Low,Close\n2026-04-01,10,12,9,10\n2026-04-02,10,15,8,13','X');
  assert.equal(a.bars[0].h,12);assert.equal(a.bars[1].l,8);
  assert.throws(()=>E.csv('Date,Open,High,Low,Close\n2026-04-01,10,7,9,10\n2026-04-02,10,15,8,13','X'));
  assert.throws(()=>run([10,10,10,10],{quiet:'NR4'}),/highs and lows/);
  assert.equal(run([10,10,10,10]).trades.length,1);
  const y=E.yahoo(require('./Web/IREN.json'),'IREN',Date.UTC(2027,0,1));
  assert.ok(y.bars.every(b=>b.h>=b.l&&b.l>0));
});
test('upper boundary excludes current and future moves, adjusts for both gap directions',()=>{
  const a=bars(Array.from({length:14},(_,i)=>[100,i%2?102:98]).concat([[90,999],[1000,1000]]));
  assert.equal(E.upperBand(a,13),null);
  approx(E.upperBand(a,14),102*1.02);
  a[14]={o:110,c:92};approx(E.upperBand(a,14,1.5),110*1.03);
});
const waiting={confirm:true,scale:1,wait:2,unit:'%',gain:10};
const baseDays=[...Array(12).fill(20),10,10];
test('later strength buys at following open even outside buy zone, on last eligible day',()=>{
  const z=run([...baseDays,10,[10,11],[12,12],[12,14],15],waiting);
  const t=z.trades[0];
  assert.deepEqual([t.setup,t.entry,t.entryPrice,t.trigger,t.reason,t.exit],[13,16,12,10,'Target',18]);
  assert.equal(z.expired,0);
});
test('a late breakout cannot retroactively fill, no open means pending only',()=>{
  const timed=run([...baseDays,10,10,12,13],waiting);
  assert.equal(timed.expired,1);assert.equal(timed.trades.length,0);
  const last=run([...baseDays,[10,11]],waiting);
  assert.equal(last.trades.length,0);assert.equal(last.pending,'Buy');
  assert.equal(run(baseDays,waiting).armed,13);
  assert.equal(run([...baseDays,[10,16],17],{...waiting,unit:'$'}).trades.length,0);
  assert.equal(run([...baseDays,8,[8,9],12],waiting).trades.length,0);
  assert.equal(run([10,10,12,13],waiting).trades.length,0);
});
test('quiet-day checks happen on setup, independently of subsequent momentum',()=>{
  const b=bars([...baseDays,[10,11],12]).map((v,i)=>({...v,h:i===13?11:24,l:8}));
  assert.equal(E.run(b,{...rules,...waiting,quiet:'NR4'}).trades[0].entry,15);
  b[13].h=30;
  assert.equal(E.run(b,{...rules,...waiting,quiet:'NR4'}).trades.length,0);
  assert.equal(E.run(b,{...rules,...waiting}).trades.length,1);
});
test('IREN early April and October setups under one-year rules',()=>{
  const p={...E.presets[0],low:30,days:3,price:55,period:'1Y'};
  const b=E.select(E.yahoo(require('./Web/IREN.json'),'IREN',Date.UTC(2027,0,1)).bars,p);
  const base=E.run(b,p),nr4=E.run(b,{...p,quiet:'NR4'}),confirm=E.run(b,{...p,confirm:true,wait:5,scale:1});
  assert.deepEqual(base.trades.map(t=>b[t.entry].d),['2026-04-02','2026-10-15']);
  assert.equal(nr4.closed,1);assert.equal(nr4.trades[0].entry,base.trades[0].entry);
  assert.equal(confirm.expired,2);assert.equal(confirm.closed,0);
});
test('all twelve offline examples have usable five-year histories',()=>{
  for(const symbol of ['IREN','NVDA','AMD','TSLA','MARA','AAPL','MSFT','AMZN','META','COIN','JPM','KO']){
    const d=E.yahoo(require('./Web/'+symbol+'.json'),symbol,Date.UTC(2027,0,1));
    assert.equal(d.bars.length,1255);
    assert.equal(d.bars.at(-1).d,'2026-12-24');
    assert.ok(d.bars.every((b,i)=>b.h>=b.l&&b.l>0&&(!i||b.d>d.bars[i-1].d)));
    const z=E.run(E.select(d.bars,E.presets[2]),E.presets[2]);
    assert.ok(Number.isFinite(z.ret));
  }
});
test('historical averages use full windows and only preceding prices plus current close',()=>{
  const b=bars([[50,2],4,6,8,100]);
  assert.deepEqual(E.averagePrices(b,b,'3'),[null,null,4,6,38]);
  assert.deepEqual(E.averagePrices(b,b.slice(2,4),'3'),[4,6]);
  assert.deepEqual(E.averagePrices(b,b.slice(2,4),'period'),[7,7]);
  assert.deepEqual(E.averagePrices(b,b,'off'),[]);
  assert.deepEqual(E.averagePrices(b,b,'20'),[null,null,null,null,null]);
});
const M=require('./Web/momentum');
const sample=M.parse(require('./Web/spy-intraday.json'),'SPY',Date.UTC(2027,0,1));
test('SPY intraday skips partial days and uses 14 warmup sessions',()=>{
  assert.equal(sample.skipped,2);
  const z=M.run(sample.sessions,M.defaults);
  assert.equal(z.days.length,44);assert.equal(z.days[0].date,'2026-10-21');
  assert.equal(z.trades.length,44);
  assert.ok(z.trades.every(t=>t.at>=600&&t.end<=960&&t.at<t.end&&t.at%30===0&&t.end%30===0));
  approx(z.equity,100000+z.trades.reduce((s,t)=>s+t.profit,0));
});
function session(dir=0){
  const bars=Array.from({length:78},(_,i)=>{
    const c=100+(i<5?0:dir*2);
    return {c,o:i===6?100+dir*3:100,vwap:100,move:Math.abs(c/100-1)};
  });
  return {bars,prior:100,open:100,close:bars.at(-1).c};
}
test('first check at 10 fills from next bar, no overnight exposure, round trip costs',()=>{
  for(const dir of [1,-1]){
    const z=M.run([session(),session(),session(dir)],{...M.defaults,days:2,cash:1000,fee:.01});
    assert.equal(z.trades.length,1);
    const t=z.trades[0];
    assert.deepEqual([t.at,t.price,t.end,t.reason,t.dir],[600,100+3*dir,960,'Close',dir]);
    approx(t.profit,-10.2);
  }
});
test('VWAP exit, direction restrictions and same-clock prior windows',()=>{
  const d=session(1);d.bars[11].vwap=103;
  const p={...M.defaults,days:2};
  const b=[session(),session(),d];
  assert.equal(M.run(b,p).trades[0].reason,'VWAP');
  assert.equal(M.run(b,{...p,side:'short'}).trades.length,0);
  assert.equal(M.run(b,{...p,stop:'current'}).trades[0].end,960);
  b[0].bars[5].move=.06;
  const z=M.run(b,p);approx(z.days[0].trace[5].upper,103);
  assert.equal(z.trades[0].at,630);
});
test('risk sizing caps exposure and uses only prior returns',()=>{
 const z=M.run([session(),session(),session(),session(-1)],{...M.defaults,size:'dynamic',days:2});
 assert.equal(z.days[0].leverage,4);
 assert.throws(()=>M.run([session()],M.defaults));
});
test('QQQ archive uses earlier sessions only for warmup and reconciles equity',()=>{
 const raw=require('node:fs').readFileSync(__dirname+'/Web/qqq-history.js','utf8');
 const a=M.archive(JSON.parse(raw.split('=')[1]));
 const z=M.run(a.sessions,{...M.defaults,cash:5000,symbol:'QQQ'},a.start);
 assert.ok(z.days.length>=700);
 assert.ok(z.days[0].date>=a.start);
 approx(z.equity,5000+z.trades.reduce((s,t)=>s+t.profit,0));
 approx(z.days.at(-1).hold,5000*(1+z.hold));
 assert.ok(z.days.every(d=>d.equity>0&&d.hold>0));
});

const marketMath=require('./Web/market-engine');
test('chart can include an unfinished day while daily strategies cannot',()=>{
  const raw=structuredClone(require('./Web/NVDA.json'));
  const result=raw.chart.result[0],last=result.timestamp.at(-1),now=(last+30)*1000;
  result.meta.currentTradingPeriod.regular.end=last+3600;
  const visible=E.yahoo(raw,'NVDA',now,true),completed=E.yahoo(raw,'NVDA',now);
  assert.equal(visible.bars.length,completed.bars.length+1);
  assert.equal(visible.bars.at(-1).v,result.indicators.quote[0].volume.at(-1));
});
test('CSV supports optional volume and missing highs without inventing ranges',()=>{
  const d=E.csv('Date,Open,Close,Volume\n2024-01-01,3,5,"4,200"\n2024-01-02,3,4,','X-CSV');
  assert.equal(d.bars[0].v,4200);assert.equal(d.bars[1].v,undefined);
  assert.equal(d.bars[0].h,undefined);
});
test('week and month buckets retain first open, extremes, last close and summed volume',()=>{
  const rows=['2024-12-30','2024-12-31','2025-01-02','2025-01-06'].map((d,i)=>({d,o:10+i,h:21+i,l:9-i,c:11+i,v:10+i}));
  const grouped=marketMath.group(rows,'W');
  assert.equal(grouped.length,2);
  const {o,h,l,c,v}=grouped[0];
  assert.deepEqual([o,h,l,c,v],[10,23,7,13,33]);
  assert.equal(marketMath.group(rows,'M')[0].c,12);
  assert.deepEqual(marketMath.averages(rows,3),[null,null,12,13]);
});
test('intraday buckets align to New York open and exclude the early-close quote',()=>{
  const rows=marketMath.minutes(require('./Web/spy-intraday.json'),'SPY');
  assert.ok(rows.length>3000);
  assert.equal(rows.at(-1).d,'2026-12-24');
  assert.ok(rows.at(-1).time<780);assert.equal(rows.at(-1).gap,true);
  const hourly=marketMath.group(rows,'60');
  assert.equal(hourly[0].time,570);
  assert.ok(hourly.every(row=>row.time%60===30));
  assert.equal(marketMath.extent(hourly,'1D'),4);
  assert.equal(marketMath.extent(hourly,'5D'),32);
});
test('calendar spans handle leap years and month ends',()=>{
  assert.equal(marketMath.since('2024-03-31','1M'),'2024-02-29');
  assert.equal(marketMath.since('2024-02-29','1Y'),'2023-02-28');
  assert.equal(marketMath.since('2026-12-24','YTD'),'2026-01-01');
});
test('correlation intersects dates before computing returns',()=>{
  const left=bars([100,110,999,99,118.8]);
  const right=bars([100,90,99,79.2]);
  right[2].d=left[3].d;right[3].d=left[4].d;
  const result=marketMath.compare(left,right,'1Y');
  assert.equal(result.dates.length,4);
  approx(result.score,-1);approx(result.series[0].at(-1),.188);
  approx(marketMath.compare(left,left,'1Y').score,1);
  assert.throws(()=>marketMath.compare(left,bars([3,3,3,3]),'1Y'),/variation/);
  assert.throws(()=>marketMath.compare(left,bars([2,3]),'1Y'),/matching/);
});

test('fixed budget preserves idle cash, charges both costs, and applies the same initial budget to hold',()=>{
  const z=run([10,10,[10,16],[15,15]],{sizeMode:'usd',amount:40,cost:1});
  const t=z.trades[0];
  approx(t.spent,40);approx(t.shares,3.96);approx(t.idle,60);
  approx(t.value,60+3.96*15*.99);approx(t.ret,1.5*.99*.99-1);
  approx(z.ret,t.ret*.4);approx(z.benchmark,z.ret);approx(z.equity[2],60+3.96*16);
});
test('budget caps at cash, percentages scale each entry and open P/L excludes a future fee',()=>{
  const p=run([10,10,[10,15],[20,10],10,[10,11]],{sizeMode:'pct',percent:25});
  assert.equal(p.trades.length,2);approx(p.trades[1].spent,31.25);approx(p.trades[1].ret,.10);approx(p.equity.at(-1),128.125);
  const f=run([10,10,[10,8],[7,10],10,[10,11]],{sizeMode:'usd',amount:90,stop:true,loss:10});
  approx(f.trades[1].spent,73);approx(f.trades[1].idle,0);approx(f.drawdown,-.27);
  assert.throws(()=>run([10,10],{sizeMode:'pct',percent:101}),/100%/);
  assert.throws(()=>run([10,10],{sizeMode:'usd',amount:0}),/dollar/);
});
test('Wilder RSI seeds with mean changes, then smooths',()=>{
  const a=E.rsiSeries(bars([10,11,10,12,11]),2);
  assert.deepEqual(a.slice(0,3),[null,null,50]);approx(a[3],100*1.25/1.5);approx(a[4],50);
  assert.equal(E.rsiSeries(bars([4,4,4]),2)[2],50);
});
test('RSI setup can warm from earlier dates, but only trades inside dates',()=>{
  const h=bars([1,2,3,8,7,5.5,8,10,11]);
  const p={...E.presets[3],trend:6,oversold:50,recovery:2,stop:false};
  const z=E.run(h.slice(5),p,h);
  assert.deepEqual(z.trades.map(t=>[t.entry,t.exit,t.reason]),[[1,2,'Recovery']]);
  assert.equal(E.run(h.slice(5),p).trades.length,0);
});
test('channel compares against prior highs/lows and exits at next open',()=>{
  const h=bars([9,10,11,12,8,7]).map(b=>({...b,h:b.c+.5,l:b.c-.5}));
  const p={...E.presets[4],trend:2,channel:2,trail:2,stop:false};
  const z=E.run(h,p);
  assert.deepEqual(z.levels,[null,null,10.5,11.5,12.5,12.5]);
  assert.deepEqual(z.trades.map(t=>[t.entry,t.exit,t.reason]),[[3,5,'Channel']]);
  assert.throws(()=>E.run(bars([1,2,3]),p),/High and Low/);
});
test('crossover needs a fresh cross, the optional time-only exit waits for the right opening',()=>{
  const h=bars([6,5,4,8,9,4,3,4,4,4]);
  const p={...E.presets[5],fast:2,slow:3,stop:false};
  const t=E.run(h,p).trades[0];assert.deepEqual([t.entry,t.exit,t.reason],[4,6,'Crossover']);
  const later=E.run(h,{...p,signalExit:false,limit:4}).trades[0];
  assert.deepEqual([later.exit,later.reason],[8,'Time limit']);
  assert.throws(()=>E.run(h,{...p,slow:2}),/shorter/);
  assert.equal(E.run(bars([1,2,3,4,5,6,7]),p).trades.length,0);
});
test('optional targets and stops remain next-open orders on swing entries',()=>{
  const h=bars([6,5,4,8,[10,12],9,7]);
  const p={...E.presets[5],fast:2,slow:3,targetOn:true,gain:10};
  const t=E.run(h,p).trades[0];
  assert.equal(t.reason,'Target');approx(t.target,11);approx(t.ret,-.1);
  const z=E.run(bars([6,5,4,8,[10,8],7]),p);
  assert.equal(z.trades[0].reason,'Stop');approx(z.ret,-.3);
});
test('all swing families are unchanged by future prices, with both fixed and variable sizing',()=>{
  const h=E.yahoo(require('./Web/NVDA.json'),'NVDA').bars;
  for(const p of E.presets.slice(3))for(const sizeMode of ['pct','usd']){
    const q={...p,cost:.05,sizeMode,amount:1250,percent:15};
    const a=E.run(h.slice(250,900),q,h),b=E.run(h.slice(250),q,h);
    assert.deepEqual(b.equity.slice(0,650),a.equity);
    assert.ok(a.closed>0);
    approx(a.equity.at(-1),q.cash+a.trades.reduce((s,t)=>s+t.spent*t.ret,0));
  }
});
test('intraday budget uses actual fill and whole shares, including below-one-share skips',()=>{
  const h=[session(),session(),session(1)];
  const p={...M.defaults,days:2,cash:1000,budget:205,fee:.01};
  const z=M.run(h,p);
  assert.equal(z.trades[0].qty,1);approx(z.trades[0].profit,-1.02);
  assert.equal(M.run(h,{...p,budget:99}).trades.length,0);
  assert.throws(()=>M.run(h,{...p,budget:-1}),/trade cap/);
});

const C=require('./Web/conditions');
const buyRule=(k,f)=>C.make(k,'buy',f);
const sellRule=(k,f)=>C.make(k,'sell',f);
function customRules(buy,sell=[],extra={}){
  return {...E.presets[2],preset:6,mode:'custom',days:1,targetOn:false,timeOn:true,limit:21,
    rules:{buy:{join:'all',items:buy},sell:{join:'any',items:sell}},...extra};
}
test('builder validates empty groups, parameters and independent exits',()=>{
  const a=buyRule('rsi');
  assert.match(E.validate(customRules([])),/buy condition/);
  assert.match(E.validate(customRules([a],[],{timeOn:false})),/sell condition/);
  assert.match(E.validate(customRules([buyRule('macd',{n:50})])),/Fast/);
  assert.match(E.validate(customRules([buyRule('earlier',{m:2})])),/lookback/);
  assert.match(E.validate(customRules([buyRule('rsi',{x:105})])),/Level/);
  assert.match(E.validate(customRules([a],[],{trailing:true,trailPct:100})),/trailing/);
  assert.equal(E.validate(customRules([a],[],{timeOn:false,stop:true})), '');
});
test('all vs any on both sides, same-close thresholds and next-open fills',()=>{
  const h=bars([10,9,8,[7,10],[12,12],[14,13]]);
  const q=customRules([buyRule('price',{x:9}),buyRule('price',{x:8})],[sellRule('price',{x:10}),sellRule('price',{x:12})],{timeOn:false});
  const a=E.run(h,q).trades[0];
  assert.deepEqual([a.entry,a.exit,a.entryPrice,a.exitPrice,a.reason],[3,4,7,12,'Rules']);
  q.rules.buy.join='any';q.rules.sell.join='all';
  const b=E.run(h,q);
  assert.deepEqual([b.trades[0].entry,b.trades[0].exit],[2,5]);
  assert.deepEqual(b.signals[1].buyHits,[0]);assert.deepEqual(b.signals[4].sellHits,[0,1]);
});
test('custom rules can exactly express consecutive dip and earlier range',()=>{
  const q=customRules([buyRule('range'),buyRule('earlier')],[sellRule('price')],{limit:40});
  const h=bars([41,42,44,38,31,30,32,38,51,49]);
  const t=E.run(h,q).trades[0];
  assert.deepEqual([t.entry,t.exit,t.entryPrice,t.exitPrice],[6,9,32,49]);
  assert.equal(E.run(bars([41,42,38,44,31,30,32]),q).trades.length,0);
});
test('custom buy streak and trailing stop use only completed closes',()=>{
  const q=customRules([buyRule('price',{x:10})],[],{days:2,trailing:true,trailPct:10,timeOn:false});
  const z=E.run(bars([9,12,10,10,[10,12],15,13.5,11]),q);
  const t=z.trades[0];assert.deepEqual([t.entry,t.exit,t.reason],[4,7,'Trailing']);
  approx(t.ret,.1);
});
test('crossings need earlier valid observations, no stale repeats, and no forced last-day fills',()=>{
  const q=customRules([buyRule('sma',{n:2,op:'up'})]);
  const z=E.run(bars([12,11,12,13,14,13,12,13]),q);
  assert.deepEqual(z.signals.map(s=>s.buy),[false,false,true,false,false,false,false,true]);
  assert.equal(E.run(bars([12,11,12]),q).pending,'Buy');
});
test('volume excludes the current day, breakout excludes current high, and missing OHLCV fails clearly',()=>{
  const h=bars([8,9,12,13]).map((b,i)=>({...b,h:b.c+1,l:b.c-1,v:[100,200,300,40][i]}));
  const q=customRules([buyRule('volume',{n:2,x:2}),buyRule('channel',{n:2})]);
  const z=E.run(h,q);assert.equal(z.trades[0].entry,3);
  assert.throws(()=>E.run(bars([10,11]),q),/Volume/);
  assert.throws(()=>E.run(bars([10,11]),customRules([buyRule('atr')])),/High and Low/);
});
test('indicator checks for EMA, MACD, percentage change, ATR, stochastic and Bollinger bands',()=>{
  const h=bars([10,10,10,16,15]).map(b=>({...b,h:b.c+1,l:b.c-1}));
  const matches=(key,props)=>E.run(h,customRules([buyRule(key,props)])).signals[3].buy;
  assert.ok(matches('ema',{n:3,x:20}));assert.ok(!matches('ema',{n:3,x:25}));
  assert.ok(matches('macd',{n:2,m:3,s:2,op:'gt'}));
  assert.ok(matches('change',{n:2,x:60,op:'ge'}));
  assert.ok(matches('atr',{n:2,x:28,op:'gt'}));assert.ok(!matches('atr',{n:2,x:29,op:'gt'}));
  assert.ok(matches('stochastic',{n:3,x:87.5,op:'ge'}));
  assert.ok(matches('bands',{n:3,x:1,op:'gt'}));assert.ok(!matches('bands',{n:3,x:2,op:'gt'}));
});
test('all checklist indicators can warm up, serialize and run without future leakage',()=>{
  const h=E.yahoo(require('./Web/IREN.json'),'IREN').bars;
  for(const key of Object.keys(C.catalog)){
    const q=JSON.parse(JSON.stringify(customRules([buyRule(key)],[sellRule(key)],{sizeMode:'usd',amount:750,cost:.05})));
    const z=E.run(h.slice(251,705),q,h);
    const full=E.run(h.slice(251),q,h);
    assert.deepEqual(z.equity,full.equity.slice(0,z.equity.length),key);
    assert.ok(z.signals.some(s=>s.ready),key);
    approx(z.equity.at(-1),q.cash+z.trades.reduce((s,t)=>s+t.ret*t.spent,0));
  }
});

test('DXY requires daily index history and keeps completed New York dates only',()=>{
  const raw={meta:{symbol:'DX-Y.NYB',instrumentType:'INDEX',dataGranularity:'1d'},
    timestamp:[3,1,2,4,5,6,3].map(d=>Date.UTC(2024,0,d,12)/1000),
    indicators:{quote:[{close:[99,101,102,null,0,103,100]}]}};
  const read=()=>marketMath.dollarIndex({chart:{result:[raw]}},Date.UTC(2024,0,7,2));
  assert.deepEqual(read(),[{d:'2024-01-01',c:101},{d:'2024-01-02',c:102},{d:'2024-01-03',c:100}]);
  raw.meta.dataGranularity='1wk';
  assert.throws(read,/Dollar Index/);
  raw.meta.dataGranularity='1d';
  raw.meta.symbol='NVDA';
  assert.throws(read,/Dollar Index/);
});
test('DXY groups stock returns by direction between shared closes, ignoring flat moves in averages',()=>{
  const stock=bars([100,110,999,99,198,207.9]);
  const index=bars([100,101,88,100,100,101]).filter((_,i)=>i!==2);
  const result=marketMath.compare(stock,index,'1Y');
  assert.equal(result.dates.length,5);
  assert.equal(result.up.count,2);approx(result.up.avg,.075);
  assert.equal(result.down.count,1);approx(result.down.avg,-.1);
  const rising=marketMath.compare(stock,bars([99,100,101,105,106,109]),'1Y');
  assert.deepEqual(rising.down,{count:0,avg:null});
});
test('bundled DXY history supports offline IREN and NVDA comparisons',()=>{
  const now=Date.UTC(2027,0,1);
  const index=marketMath.dollarIndex(require('./Web/DX-Y.NYB.json'),now);
  for(const symbol of ['NVDA','IREN']){
    const stock=E.yahoo(require('./Web/'+symbol+'.json'),symbol,now).bars;
    const r=marketMath.compare(stock,index,'1Y');
    assert.equal(r.dates.at(-1),'2026-12-24');
    assert.ok(r.up.count+r.down.count>230);
    assert.ok(Math.abs(r.score)<=1);
    assert.ok(Number.isFinite(r.up.avg)&&Number.isFinite(r.down.avg));
  }
});

test('FX bars use the London feed date across summer time and reject partial or missing sessions',()=>{
  const raw={meta:{symbol:'EURUSD=X',currency:'USD',instrumentType:'CURRENCY',exchangeTimezoneName:'Europe/London',dataGranularity:'1d'},
    timestamp:[1,2,3,4,5,6,7].map(d=>Date.UTC(2024,6,d-1,23)/1000),
    indicators:{quote:[{close:[1.1,null,1.13,1.14,1.15,1.16,1.17]}]}};
  const read=(key='EUR/USD',now=Date.UTC(2024,6,5,1))=>marketMath.currencyBars({chart:{result:[raw]}},key,now);
  assert.deepEqual(read(),[{d:'2024-07-01',c:1.1},{d:'2024-07-03',c:1.13},{d:'2024-07-04',c:1.14}]);
  assert.equal(read('EUR/USD',Date.UTC(2024,6,8)).length,4);
  assert.throws(()=>read('GBP/USD'),/Pound/);
  raw.meta.dataGranularity='1wk';
  assert.throws(()=>read(),/Euro/);
  raw.meta.dataGranularity='1d';raw.meta.currency='EUR';
  assert.throws(()=>read(),/Euro/);
});
test('currency aliases distinguish direct dollar quotes, yen and the dollar index',()=>{
  for(const [name,expected] of [['eurusd','EUR/USD'],['GBP/USD','GBP/USD'],['JPY=X','USD/JPY'],['USDJPY','USD/JPY'],['DX-Y.NYB','DXY'],['IREN',undefined]])
    assert.equal(marketMath.currencyName(name),expected);
});
test('all bundled FX, dollar index and stock combinations match shared dates and reverse correctly',()=>{
  const m=marketMath,now=Date.UTC(2027,0,1),series=[];
  for(const [key,c] of Object.entries(m.currencies)){
    const rows=m.currencyBars(require('./Web/'+c.symbol+'.json'),key,now);
    assert.ok(rows.length>1200);
    series.push(rows);
  }
  for(const name of ['IREN','NVDA'])series.push(E.yahoo(require('./Web/'+name+'.json'),name,now).bars);
  for(const [i,a] of series.entries())for(const b of series.slice(i+1)){
    for(const range of ['1M','3M','6M','1Y','2Y','5Y']){
      const r=m.compare(a,b,range),reverse=m.compare(b,a,range);
      approx(r.score,reverse.score);
      assert.ok(Math.abs(r.score)<=1);
      assert.deepEqual(r.dates,reverse.dates);
      assert.equal(r.dates.at(-1),'2026-12-24');
      assert.ok(r.dates.length>15);
      assert.deepEqual(r.series,reverse.series.reverse());
      assert.ok(r.up.count+r.down.count<r.dates.length);
    }
  }
});

test('timing identifies a known delay and keeps aligned session counts in either direction',()=>{
  const first=[.01,-.07,.06,.02,-.02,.08,.04];
  const second=[.06,-.04,...first.slice(0,-2).map(x=>-x)];
  const pair={first,second};
  const t=marketMath.timing(pair,2);
  approx(t.score,-1);assert.equal(t.n,5);
  assert.equal(t.opposite,5);assert.equal(t.same,0);
  assert.equal(t.up.count,3);approx(t.up.mean,-.03);
  assert.equal(t.down.count,2);approx(t.down.mean,.045);
  const reverse=marketMath.timing({first:second,second:first},-2);
  approx(reverse.score,t.score);assert.deepEqual(reverse.up,t.up);
  assert.ok(Math.abs(marketMath.timing(pair,-2).score)<.99);
  assert.equal(marketMath.timing(pair,6),null);
});
test('same-session score, flat counts and conditional averages agree with main comparison',()=>{
  const pair=marketMath.compare(bars([10,11,11,10,11]),bars([10,12,9,9,8]),'All');
  const t=marketMath.timing(pair,0);
  approx(t.score,pair.score);assert.deepEqual([t.same,t.opposite,t.flat],[1,1,2]);
  const reversed=marketMath.timing({first:pair.second,second:pair.first},0);
  approx(reversed.up.mean,pair.up.avg);approx(reversed.down.mean,pair.down.avg);
});
test('rolling correlations use only trailing returns, line up with end dates and skip flat windows',()=>{
  const pair={first:[0,0,1,2,3],second:[1,2,3,2,1],dates:['a','b','c','d','e','f']};
  const r=marketMath.rolling(pair,2);
  assert.equal(r.length,4);assert.equal(r[0].score,null);
  assert.equal(r[1].date,'d');approx(r[1].score,1);approx(r.at(-1).score,-1);
  assert.deepEqual(marketMath.rolling(pair,6),[]);
  assert.equal(marketMath.timing(pair,3).score,null);
});
test('correlation direction labels distinguish magnitude from sign',()=>{
  for(const [x,label] of [[0,'Near zero'],[-.12,'Negative · weak'],[.3,'Positive · moderate'],[-.7,'Negative · strong'],[null,'Unavailable']])
    assert.equal(marketMath.direction(x),label);
});

test('stock news separates direct and related articles and drops unrelated, expired and unsafe links',()=>{
  const {classify}=require('./Web/news');
  const item={title:'Market summary',providerPublishTime:1770000000,link:'https://finance.yahoo.com/news/test',relatedTickers:['NVDA','AMD']};
  const rows=classify([item,{...item,title:'Nvidia earnings'},{...item,relatedTickers:['NVDA']},{...item,relatedTickers:['AMD']},{...item,providerPublishTime:1},{...item,link:'https://finance.yahoo.com.example.org/'}],'NVDA','NVIDIA Corporation',1770000010000);
  assert.deepEqual(rows.map(x=>x.direct),[false,true,false]);
});


test('company news requires an explicit title match even if the publisher tags a single ticker',()=>{
  const {classify}=require('./Web/news');
  function check(symbol,name,title,relatedTickers=[symbol]){
    return classify([{title,relatedTickers,link:'https://finance.yahoo.com/news/item',providerPublishTime:1770000000}],
                    symbol,name,1770000010000)[0]?.direct;
  }
  assert.equal(check('KO','The Coca-Cola Company','The economy slows'),false);
  assert.equal(check('KO','The Coca-Cola Company','Coca-Cola expands overseas'),true);
  assert.equal(check('KO','The Coca-Cola Company','NYSE earnings (KO)'),true);
  assert.equal(check('COIN','Coinbase Global, Inc.','Which coin will double next?'),false);
  assert.equal(check('COIN','Coinbase Global, Inc.','Coinbase makes a deal'),true);
  assert.equal(check('AMD','Advanced Micro Devices, Inc.','Advanced AI research advances'),false);
  assert.equal(check('AMD','Advanced Micro Devices, Inc.','AMD reports results'),true);
  assert.equal(check('IREN','IREN Limited','Market rallies after Fed minutes'),false);
  assert.equal(check('NVDA','NVIDIA Corporation','NVDA earnings',[]),true);
  assert.equal(check('NVDA','NVIDIA Corporation','NVDAX Fund',[]),undefined);
  assert.equal(check('NVDA','NVIDIA Corporation','Market summary',['SPY']),undefined);
  assert.equal(check('JPM','JPMorgan Chase & Co.','JP Morgan announces buyback'),true);
});
test('watchlist combines direct ticker matches, keeps indirect symbols separate and removes tracking duplicates',()=>{
  const {groupStories}=require('./Web/news');
  const base={url:'https://finance.yahoo.com/news/item',time:22};
  const rows=[{...base,symbol:'KO',direct:false},{...base,symbol:'NVDA',direct:true},
    {...base,url:base.url+'?ref=feed',symbol:'AMD',direct:true},{...base,symbol:'NVDA',direct:true}];
  const all=groupStories(rows);
  assert.equal(all.direct.length,1);assert.equal(all.related.length,0);
  assert.deepEqual(all.direct[0].symbols,['NVDA','AMD']);
  const ko=groupStories(rows.filter(row=>row.symbol==='KO'));
  assert.equal(ko.direct.length,0);assert.deepEqual(ko.related[0].symbols,['KO']);
});
