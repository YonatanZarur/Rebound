'use strict';
// Run with node swing-study.js. Uses the 12 bundled stocks as a selected sample.
const E=require('./Web/engine');
const tickers=['AAPL','AMD','AMZN','COIN','IREN','JPM','KO','MARA','META','MSFT','NVDA','TSLA'];
const histories=tickers.map(symbol=>E.yahoo(require('./Web/'+symbol+'.json'),symbol,Date.UTC(2026,11,26)).bars);
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const pct=v=>(100*v).toFixed(2)+'%';
for(const [start,end] of [['2023-01-01','2024-12-31'],['2025-01-01','2026-12-24']]){
  const dates=histories[0].filter(b=>b.d>=start&&b.d<=end).map(b=>b.d);
  console.log(dates[0],dates.at(-1));
  for(const i of [2,3,4,5]){
    const p={...E.presets[i],cash:10000,sizeMode:'usd',amount:1000,cost:0.05,period:'Custom',start,end};
    const trials=histories.map(h=>{
      const bars=E.select(h,p);
      if(bars.length!==dates.length||bars.some((b,j)=>b.d!==dates[j]))throw Error('Dates do not match.');
      return E.run(bars,p,h);
    });
    const trades=trials.flatMap(t=>t.trades.filter(x=>x.reason!=='Open'));
    let peak=10000,drawdown=0;
    for(let j=0;j<dates.length;j++){
      const equity=mean(trials.map(t=>t.equity[j]));
      peak=Math.max(peak,equity);drawdown=Math.min(drawdown,equity/peak-1);
    }
    if(i===2){
      let high=10000,worst=0,value=10000;
      for(let j=0;j<dates.length;j++){
        value=mean(trials.map(t=>t.hold[j]));
        high=Math.max(high,value);worst=Math.min(worst,value/high-1);
      }
      console.log('Buy and hold',pct(value/10000-1),pct(worst));
    }
    console.log(E.names[i],trades.length,pct(mean(trades.map(x=>Number(x.ret>1e-12)))),pct(mean(trades.map(x=>x.ret))),pct(mean(trials.map(t=>t.ret))),pct(drawdown),mean(trades.map(x=>x.exit-x.entry)).toFixed(1));
  }
}
