'use strict';
// Daily bars are ordered by exchange date. Signals use closes, orders fill at the next open.
const Engine = (() => {
const custom=typeof module!=='undefined'?require('./conditions'):Conditions;
const validPrice = x => Number.isFinite(x) && x>0 && x<1e10;
function yahoo(payload,symbol,now=Date.now(),includeCurrent=false){
  const r=payload?.chart?.result?.[0], m=r?.meta, q=r?.indicators?.quote?.[0];
  if(!m||!q||m.symbol!==symbol||m.currency!=='USD'||!['EQUITY','ETF'].includes(m.instrumentType)||m.exchangeTimezoneName!=='America/New_York')
    throw Error('No supported US stock or ETF found for '+symbol+'. Check the ticker or import a CSV.');
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(now);
  let bars=[];
  r.timestamp.forEach((t,i)=>{
    // US regular market timestamps are on the same UTC and NY calendar date.
    const d=new Date(t*1000).toISOString().slice(0,10);
    if(d>today || (d===today && !includeCurrent && !(m.currentTradingPeriod?.regular?.end*1000<=now))) return;
    if(!validPrice(q.open[i]) || !validPrice(q.close[i]))return;
    // Suppress float32 representation noise in daily prices, preserving split fractions.
    const clean=v=>+v.toFixed(v>=10?4:v>=1?5:7);
    const o=clean(q.open[i]), c=clean(q.close[i]);
    if(!o||!c) return;
    if(bars.at(-1)?.d===d) bars.pop();
    if(bars.at(-1)?.d>d)throw Error('Invalid price history.');
    const h=q.high?.[i],l=q.low?.[i];
    const range=validPrice(h)&&validPrice(l)&&h>=l?{h:clean(h),l:clean(l)}:{};
    const v=q.volume?.[i];
    bars.push({d,o,c,...range,...(Number.isFinite(v)&&v>=0?{v}:{})});
  });
  if(bars.length<2) throw Error('Too few daily prices to test.');
  return {symbol,name:m.longName||m.shortName||symbol,bars,source:'Yahoo Finance'};
}
function csv(text,symbol){
  const lines=text.trim().split(/\r?\n/).filter(l=>l.trim());
  const fields=line=>line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(s=>s.trim().replace(/^"|"$/g,'').trim());
  const h=fields(lines.shift()||'').map(s=>s.toLowerCase());
  const [di,oi,ci]=['date','open','close'].map(k=>h.indexOf(k));
  const hi=h.indexOf('high'),li=h.indexOf('low'),vi=h.indexOf('volume');
  if((hi<0)!==(li<0))throw Error('Supply both High and Low, or omit both.');
  if(Math.min(di,oi,ci)<0) throw Error('CSV needs Date, Open and Close headers.');
  if(lines.length<2||lines.length>30000)throw Error('Use between 2 and 30,000 daily rows.');
  const seen=new Set();
  const bars=lines.map((line,i)=>{
    if(line.length>1000) throw Error('CSV row too long.');
    const f=fields(line), d=f[di], num=k=>Number(f[k]?.replace(/[$,]/g,'')),o=num(oi),c=num(ci);
    if(!/^\d{4}-\d\d-\d\d$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d||!validPrice(o)||!validPrice(c)||seen.has(d))
      throw Error('Check CSV row '+(i+2)+'. Use unique YYYY-MM-DD dates and positive prices.');
    seen.add(d);
    const volume={};
    if(vi>=0&&f[vi]){
      const v=num(vi);
      if(!Number.isFinite(v)||v<0)throw Error('Check Volume on CSV row '+(i+2)+'.');
      volume.v=v;
    }
    if(hi>=0){
      const high=num(hi),low=num(li);
      if(!validPrice(high)||!validPrice(low)||high<Math.max(o,c)||low>Math.min(o,c))throw Error('Check High and Low on CSV row '+(i+2)+'.');
      return {d,o,c,h:high,l:low,...volume};
    }
    return {d,o,c,...volume};
  }).sort((a,b)=>a.d.localeCompare(b.d));
  return {symbol,name:'Imported history',source:'CSV',bars};
}
const common={cash:10000,cost:0,stop:false,loss:12,prior:false,low:28,high:35,days:2,from:40,to:50,streak:3,window:20,drop:15,lookback:20,mode:'range',unit:'$',price:50,gain:10,limit:40,period:'2Y'};
const presets=[
  {...common,prior:true,symbol:'IREN',preset:0},
  {...common,low:175,high:185,days:5,unit:'%',price:190,gain:5,limit:10,symbol:'NVDA',preset:1},
  {...common,mode:'drop',unit:'%',days:1,limit:20,symbol:'IREN',preset:2}
];
// Section 4.2 of Zarattini, Aziz & Barbon (2025). Test the last setup day.
function quietDay(bars,i,pattern){
  if(!pattern)return true;
  const today=bars[i];
  if(pattern==='Triangle')return i>=2 && today.h<Math.min(bars[i-1].h,bars[i-2].h) &&
      today.l>Math.max(bars[i-1].l,bars[i-2].l);
  const n=pattern==='NR4'?4:7;
  if(i<n-1)return false;
  for(let j=i-n+1;j<i;j++){
    if(today.h-today.l>bars[j].h-bars[j].l+1e-10)return false;
  }
  return true;
}
// Closing-time version of the paper's gap-adjusted upper boundary.
// Only strictly earlier sessions enter the estimate of typical movement.
function upperBand(bars,i,scale=1){
  if(i<14)return null;
  let movement=0;
  for(let j=i-14;j<i;j++)movement+=Math.abs(bars[j].c/bars[j].o-1);
  return Math.max(bars[i].o,bars[i-1].c)*(1+scale*movement/14);
}
// Swing tests start flat. Earlier prices only warm the indicators.
const isSwing=p=>['rsi','channel','cross'].includes(p.mode);
const names=['IREN rebound','NVDA consolidation','Percentage pullback','RSI pullback','Channel breakout','Moving average cross'];
const swingBase={...common,days:1,unit:'%',signalExit:true,stop:true,prior:false,
  symbol:'IREN',horizons:[10,21,42],targetOn:false};
presets.push(
  {...swingBase,preset:3,mode:'rsi',trend:200,rsiDays:2,oversold:10,recovery:5,limit:10,gain:6,loss:6},
  {...swingBase,preset:4,mode:'channel',channel:20,trail:10,trend:50,limit:21,gain:10,loss:8},
  {...swingBase,preset:5,mode:'cross',fast:10,slow:50,limit:42,gain:15,loss:10}
);
function allocation(p,balance){
  if(p.sizeMode==='usd')return Math.min(p.amount,balance);
  if(p.sizeMode==='pct')return balance*(p.percent/100);
  return balance;
}
function rsiSeries(rows,n){
  const out=Array(rows.length).fill(null);
  let up=0,down=0;
  for(let i=1;i<rows.length;i++){
    const ch=rows[i].c-rows[i-1].c;
    if(i<=n){
      up+=Math.max(ch,0)/n;down+=Math.max(-ch,0)/n;
      if(i<n)continue;
    }else{
      up=(up*(n-1)+Math.max(ch,0))/n;down=(down*(n-1)+Math.max(-ch,0))/n;
    }
    out[i]=up+down===0?50:100*up/(up+down);
  }
  return out;
}
// Exclude today's high and low from the channel.
function priorExtreme(rows,n,key){
  const queue=[],out=[],direction=key==='h'?1:-1;
  let head=0,missing=-1;
  for(let i=0;i<rows.length;i++){
    while(head<queue.length&&queue[head]<i-n)head++;
    out.push(i>=n&&missing<i-n?rows[queue[head]][key]:null);
    const v=rows[i][key];
    if(!validPrice(v)){missing=i;continue}
    while(queue.length>head&&direction*(rows[queue.at(-1)][key]-v)<=0)queue.pop();
    queue.push(i);
  }
  return out;
}
function swingSignals(bars,p,history){
  const offset=history.findIndex(b=>b.d===bars[0].d);
  if(offset<0)throw Error('Missing indicator history.');
  const rows=history.slice(0,offset+bars.length);
  const avg=n=>averagePrices(rows,rows,n);
  const trend=p.mode==='cross'?avg(p.slow):avg(p.trend);
  const fast=p.mode==='rsi'?rsiSeries(rows,p.rsiDays):p.mode==='cross'?avg(p.fast):priorExtreme(rows,p.channel,'h');
  const exit=p.mode==='rsi'?avg(p.recovery):p.mode==='cross'?trend:priorExtreme(rows,p.trail,'l');
  return bars.map(({c},idx)=>{
    const i=idx+offset,t=trend[i],a=fast[i],b=exit[i];
    const ready=t!=null&&a!=null&&(!p.signalExit||b!=null)&&(p.mode!=='cross'||trend[i-1]!=null);
    let buy,sell;
    if(p.mode==='rsi'){
      buy=c>t&&a<p.oversold;sell=c>b;
    }else if(p.mode==='channel'){
      buy=c>t&&c>a;sell=c<b;
    }else{
      buy=fast[i-1]<=trend[i-1]&&a>t;sell=a<=t;
    }
    return {ready,buy:ready&&buy,sell:ready&&sell,trend:t,fast:a,exit:b};
  });
}
function checkSwing(p){
  const keys=p.mode==='cross'?['fast','slow']:p.mode==='rsi'?['trend','rsiDays',...(p.signalExit?['recovery']:[])]:['trend','channel',...(p.signalExit?['trail']:[])];
  if(keys.some(k=>!Number.isInteger(p[k])||p[k]<1||p[k]>1000))return 'Use 1–1,000 whole trading days for indicator windows.';
  if(p.mode==='cross'&&p.fast>=p.slow)return 'The fast average must be shorter than the slow one.';
  if(p.mode==='rsi'&&!(p.oversold>0&&p.oversold<100&&p.rsiDays>=2))return 'Use at least 2 RSI days and a threshold between 0 and 100.';
  return '';
}

function validate(p){
  if(p.mode==='custom'){const issue=custom.validate(p);if(issue)return issue}
  if(p.sizeMode==='usd'&&(!Number.isFinite(p.amount)||p.amount<=0))return 'Enter a positive dollar amount per trade.';
  if(p.sizeMode==='pct'&&!(p.percent>0&&p.percent<=100))return 'Use more than 0% and at most 100% per trade.';
  if(isSwing(p)&&checkSwing(p))return checkSwing(p);
  if(p.quiet&&!['NR4','NR7','Triangle'].includes(p.quiet))return 'Select a valid quiet-day rule.';
  if(p.confirm&&(!Number.isInteger(p.wait)||p.wait<1||p.wait>250||!Number.isFinite(p.scale)||p.scale<=0||p.scale>10))return 'Use 1–250 sessions and a positive strength multiplier up to 10.';
  const nums=['cash','cost','days',...(p.mode==='custom'&&p.timeOn===false?[]:['limit']),...(p.targetOn===false?[]:[p.unit==='$'?'price':'gain']),...(isSwing(p)||p.mode==='custom'?[]:p.mode==='range'?['low','high',...(p.prior?['from','to','window','streak']:[])]:['drop','lookback']),...(p.stop?['loss']:[])];
  if(nums.some(k=>!Number.isFinite(p[k])||p[k]<(k==='cost'?0:0.00001)||p[k]>1e10))return 'Enter a positive number in each field. Trading costs can be zero.';
  if(nums.some(k=>['days','limit','lookback','window','streak'].includes(k)&&(!Number.isInteger(p[k])||p[k]>30000))) return 'Use whole trading days from 1 to 30,000.';
  if(p.mode==='range'){
    if(p.low>p.high)return 'The lower buy price must be at or below the upper price.';
    if(p.prior && (p.from>p.to||p.streak>p.window))return 'Check the earlier range and fit its consecutive days within the lookback.';
    if(p.targetOn!==false&&p.unit==='$'&&p.price<=p.high)return 'Choose a target above the buy range.';
  } else if(p.mode==='drop'&&p.drop>=100) return 'Use a drop below 100%.';
  if(p.stop&&p.loss>=100)return 'Use a stop below 100%.';
  if(p.cost>=100)return 'Trading cost per order must be below 100%.';
  return '';
}
function select(bars,p){
  if(p.period==='Custom')return bars.filter(b=>b.d>=p.start && b.d<=p.end);
  if(p.period==='All')return bars;
  const date=new Date(bars.at(-1).d), day=date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()-(p.period==='6M'?6:12*parseInt(p.period)));
  const month=date.getUTCMonth();
  date.setUTCDate(day);
  if(date.getUTCMonth()!==month)date.setUTCDate(0);
  const start=date.toISOString().slice(0,10);
  return bars.filter(b=>b.d>=start);
}
function run(bars,p,history=bars){
  const error=validate(p);
  if(error)throw Error(error);
  if(bars.length<2)throw Error('Select at least two trading days.');
  if(p.quiet&&bars.some(b=>!validPrice(b.h)||!validPrice(b.l)||b.h<b.l))
    throw Error('This quiet-day rule needs daily highs and lows. Refresh the ticker, import a CSV with High and Low, or switch off the quiet-day filter.');
  if(p.mode==='channel'&&bars.some(b=>!validPrice(b.h)||!validPrice(b.l)))throw Error('Channel breakouts require High and Low. Refresh prices or import them with the CSV.');
  const built=p.mode==='custom';
  const signals=built?custom.signals(bars,p,history,rsiSeries):isSwing(p)?swingSignals(bars,p,history):null;
  const initial=allocation(p,p.cash);
  let setup=-1,armed=-1,trigger=null,expired=0;
  const trades=[],equity=[],hold=[],levels=[],priorEnds=[],queue=[];
  let head=0,priorRun=0,consecutive=0,cash=p.cash,peak=cash,drawdown=0,position=null,buy=false,sell='',wins=0;
  const fee=1-p.cost/100;
  for(let i=0;i<bars.length;i++){
    const {o,c}=bars[i];
    if(sell){
      const proceeds=position.shares*o*fee;
      cash=position.idle+proceeds;
      Object.assign(position,{exit:i,reason:sell,exitPrice:o,ret:proceeds/position.spent-1,value:cash});
      if(proceeds>position.spent*(1+1e-12)) wins++;
      trades.push(position);
      position=null;sell='';
    }
    if(buy){
      const spent=allocation(p,cash);
      position={entry:i,setup,trigger,entryPrice:o,basis:cash,spent,idle:cash-spent,shares:spent*fee/o,target:p.targetOn===false?null:p.unit==='$'?p.price:o*(1+p.gain/100),min:Infinity,max:-Infinity};
      buy=false;
    }
    const total=position?position.idle+position.shares*c:cash;
    if(!Number.isFinite(total)||total<1e-20)throw Error('Account value is outside the simulation range. Check your prices and costs.');
    equity.push(total);
    hold.push((p.cash-initial)+initial*fee*c/bars[0].o*(i===bars.length-1?fee:1));
    peak=Math.max(peak,total);
    drawdown=Math.min(drawdown,total/peak-1);
    if(p.mode==='drop')while(head<queue.length&&queue[head]<i-p.lookback)head++;
    const threshold=p.mode==='drop'&&i>=p.lookback?bars[queue[head]].c*(1-p.drop/100):null;
    levels.push(built?null:signals?(p.mode==='channel'?signals[i].fast:signals[i].trend):threshold);
    while(queue.length>head&&bars[queue.at(-1)].c<=c)queue.pop();
    queue.push(i);
    priorRun=c>=p.from&&c<=p.to?priorRun+1:0;
    priorEnds.push(priorRun>=p.streak?i:(priorEnds.at(-1)??-1));
    if(position){
      const r=c/position.entryPrice-1;
      position.min=Math.min(position.min,r);
      position.max=Math.max(position.max,r);
      if(position.target!=null&&c>=position.target-1e-10)sell='Target';
      else if(p.stop && c<=position.entryPrice*(1-p.loss/100)+1e-10)sell='Stop';
      else if(built&&p.trailing&&c<=position.entryPrice*(1+Math.max(0,position.max))*(1-p.trailPct/100)+1e-10)sell='Trailing';
      else if(built&&signals[i].sell)sell='Rules';
      else if(p.signalExit&&signals?.[i].sell)sell=p.mode==='rsi'?'Recovery':p.mode==='channel'?'Channel':'Crossover';
      else if((!built||p.timeOn!==false)&&i-position.entry+1>=p.limit)sell='Time limit';
      consecutive=0;
    } else {
      if(signals){
        consecutive=signals[i].buy?consecutive+1:0;
        if(consecutive>=(built?p.days:1)){setup=i;buy=true;consecutive=0}
        continue;
      }
      if(armed>=0){
        const band=upperBand(bars,i,p.scale);
        // The setup expires when the absolute target has already been reached.
        if(p.targetOn!==false&&p.unit==='$'&&c>=p.price){
          expired++;armed=-1;
        }else if(band!==null&&c>Math.max(band,bars[armed].c)+1e-10){
          setup=armed;trigger=Math.max(band,bars[armed].c);
          buy=true;armed=-1;
        }else if(i-armed>=p.wait){
          expired++;armed=-1;
        }
        // Waiting sessions cannot extend the deadline or be double-counted.
        continue;
      }
      const match=p.mode==='range'?c>=p.low&&c<=p.high:threshold!==null&&c<=threshold+1e-10;
      consecutive=match?consecutive+1:0;
      if(consecutive>=p.days){
        const first=i-p.days+1;
        const previous=priorEnds[first-1]??-1;
        if(p.mode==='drop'||!p.prior||(previous>=0&&previous-p.streak+1>=first-p.window)){
          if(!quietDay(bars,i,p.quiet))continue;
          if(p.confirm)armed=i;
          else {setup=i;trigger=null;buy=true}
          consecutive=0;
        }
      }
    }
  }
  const closed=trades.length;
  if(position)trades.push({...position,exit:bars.length-1,reason:'Open',exitPrice:bars.at(-1).c,ret:position.shares*bars.at(-1).c/position.spent-1,value:equity.at(-1)});
  return {equity,hold,initial,signals,levels,trades,closed,wins,drawdown,armed,expired,ret:equity.at(-1)/p.cash-1,benchmark:hold.at(-1)/p.cash-1,pending:buy?'Buy':sell};
}
// Descriptive only. Forward prices never feed the trading rules.
function afterEntry(bars,trades,days=[5,10,20]){
  return days.map(n=>{
    if(!Number.isInteger(n)||n<1||n>30000)throw Error('Use whole trading days from 1 to 30,000.');
    const last=bars.length-n;
    const returns=trades.map(t=>t.entry>last?null:bars[t.entry+n-1].c/t.entryPrice-1);
    const sorted=returns.filter(v=>v!==null).sort((a,b)=>a-b);
    const count=sorted.length, up=sorted.filter(v=>v>0).length;
    let marketUp=0;
    for(let i=0;i<=last;i++)if(bars[i+n-1].c>bars[i].o)marketUp++;
    const sum=sorted.reduce((a,b)=>a+b,0);
    return {
      days:n,returns,count,up,marketUp,marketCount:Math.max(0,last+1),
      median:count?(sorted[(count-1)>>1]+sorted[count>>1])/2:null,
      avg:count?sum/count:null,worst:sorted[0]??null,best:sorted.at(-1)??null,
      withoutBest:count>1?(sum-sorted.at(-1))/(count-1):null,
      withoutWorst:count>1?(sum-sorted[0])/(count-1):null
    };
  });
}
// Chart-only. Each moving window ends at the displayed session's close.
function averagePrices(history,visible,mode){
  if(!visible.length||mode==='off')return [];
  if(mode==='period'){
    const mean=visible.reduce((sum,b)=>sum+b.c,0)/visible.length;
    return visible.map(()=>mean);
  }
  const n=Number(mode);
  if(!Number.isInteger(n)||n<1)throw Error('Choose a positive number of trading days.');
  const start=history.findIndex(b=>b.d===visible[0].d);
  if(start<0)throw Error('Unknown start date');
  const result=[];
  let sum=0;
  const first=Math.max(0,start-n+1);
  for(let i=first;i<start+visible.length;i++){
    sum+=history[i].c;
    if(i-first>=n)sum-=history[i-n].c;
    if(i>=start)result.push(i-first+1<n?null:sum/n);
  }
  return result;
}
return {names,isSwing,allocation,rsiSeries,averagePrices,run,afterEntry,upperBand,quietDay,validate,yahoo,select,csv,presets};
})();
if(typeof module!=='undefined')module.exports=Engine;
