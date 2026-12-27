'use strict';
const MarketMath=(()=>{
  const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/New_York'});
  const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  function minutes(payload,symbol){
    const r=payload?.chart?.result?.[0],m=r?.meta,q=r?.indicators?.quote?.[0];
    if(!q||m?.symbol!==symbol||m.currency!=='USD'||m.exchangeTimezoneName!=='America/New_York'||m.dataGranularity!=='5m')throw Error('No 5-minute history available.');
    const rows=[],sessions=new Map();
    const periods=Array.isArray(m.tradingPeriods)?m.tradingPeriods.flat():[];
    for(const p of periods)if(p?.start&&p.end)sessions.set(new Date(p.start*1000).toISOString().slice(0,10),p);
    r.timestamp.forEach((t,i)=>{
      const o=q.open[i],c=q.close[i],h=q.high[i],l=q.low[i],v=q.volume?.[i];
      if(![o,h,l,c].every(x=>Number.isFinite(x)&&x>0))return;
      const date=new Date(t*1000),d=date.toISOString().slice(0,10);
      const session=sessions.get(d);
      if(session&&(t<session.start||t>=session.end))return;
      const [hours,minute]=clock.format(date).split(':').map(Number);
      const time=hours*60+minute;
      // Ignore provider quote stamps inserted after the final regular bar.
      if(time<570||time>=960||time%5||date.getUTCSeconds()||(i===r.timestamp.length-1&&v===0&&h===l))return;
      const row={d,time,o,c,h,l,v:v??undefined};
      const prior=rows.at(-1);
      if(prior?.d===d&&time>prior.time+5)row.gap=true;
      if(session&&t+300<Math.min(m.regularMarketTime,session.end)&&(!r.timestamp[i+1]||r.timestamp[i+1]>t+300||q.close[i+1]==null))row.gap=true;
      if(rows.at(-1)?.d===d&&rows.at(-1).time===time)rows.pop();
      rows.push(row);
    });
    if(!rows.length)throw Error('No intraday trades available.');
    return rows;
  }
  function group(rows,unit){
    if(unit==='D')return rows;
    const out=[];
    let previous,bar;
    for(const row of rows){
      let key,time;
      if(unit==='M')key=row.d.slice(0,7);
      else if(unit==='W'){
        const day=new Date(row.d);
        key=+day-((day.getUTCDay()+6)%7)*86400000;
      }else{
        time=570+Math.floor((row.time-570)/Number(unit))*Number(unit);
        key=row.d+'/'+time;
      }
      if(key!==previous){
        previous=key;bar={...row,time,start:row.d};out.push(bar);
      }else{
        bar.h=Math.max(row.h,bar.h);bar.l=Math.min(row.l,bar.l);
        bar.d=row.d;bar.c=row.c;
        if(row.gap)bar.gap=true;
        bar.v=bar.v==null||row.v==null?undefined:bar.v+row.v;
      }
    }
    return out;
  }
  function since(end,range){
    if(range==='All')return '';
    if(range==='YTD')return end.slice(0,4)+'-01-01';
    const dt=new Date(end),day=dt.getUTCDate();
    dt.setUTCDate(1);dt.setUTCMonth(dt.getUTCMonth()-parseInt(range)*(range.endsWith('Y')?12:1));
    const m=dt.getUTCMonth();dt.setUTCDate(day);
    if(dt.getUTCMonth()!==m)dt.setUTCDate(0);
    return dt.toISOString().slice(0,10);
  }
  function extent(rows,range){
    if(!rows.length)return 0;
    const end=rows.at(-1).d;
    const start=range.endsWith('D')?[...new Set(rows.map(b=>b.d))].slice(-parseInt(range))[0]:since(end,range);
    return rows.length-rows.findIndex(b=>b.d>=start);
  }
  function averages(rows,n){
    if(!n)return [];
    let sum=0;
    return rows.map(({c},i)=>{
      sum+=c;if(i>=n)sum-=rows[i-n].c;
      return i+1<n?null:sum/n;
    });
  }
  const currencies={
    'DXY':{symbol:'DX-Y.NYB',ticker:'DX-Y.NYB',name:'US Dollar Index',note:'DXY rises when the dollar gains against its basket.'},
    'EUR/USD':{symbol:'FX-EURUSD',ticker:'EURUSD=X',name:'Euro / US dollar',note:'A rising EUR/USD means a stronger euro against the dollar.'},
    'GBP/USD':{symbol:'FX-GBPUSD',ticker:'GBPUSD=X',name:'Pound / US dollar',note:'A rising GBP/USD means a stronger pound against the dollar.'},
    'USD/JPY':{symbol:'FX-USDJPY',ticker:'JPY=X',name:'US dollar / yen',note:'A rising USD/JPY means a stronger dollar against the yen.'}
  };
  function currencyName(text){
    const value=text.trim().toUpperCase();
    return Object.keys(currencies).find(k=>value===k||value===k.replace('/','')||value===currencies[k].ticker);
  }
  function dollarIndex(payload,now){return currencyBars(payload,'DXY',now)}
  function currencyBars(payload,key,now=Date.now()){
    const spec=currencies[key],index=key==='DXY';
    const raw=payload?.chart?.result?.[0],meta=raw?.meta,close=raw?.indicators?.quote?.[0]?.close;
    if(!spec||meta?.symbol!==spec.ticker||meta.instrumentType!==(index?'INDEX':'CURRENCY')||
       meta.dataGranularity!=='1d'||!Array.isArray(close)||!Array.isArray(raw.timestamp)||
       (!index&&(meta.currency!==key.slice(-3)||meta.exchangeTimezoneName!=='Europe/London')))
      throw Error('Could not read '+(spec?.name||'currency')+' history.');
    // Use the feed's local session date, including during daylight saving time.
    const session=new Intl.DateTimeFormat('sv-SE',{timeZone:index?'America/New_York':'Europe/London'});
    const today=session.format(now);
    const unique=new Map();
    raw.timestamp.forEach((t,i)=>{
      if(!Number.isFinite(t)||!Number.isFinite(close[i])||close[i]<=0)return;
      const d=session.format(t*1000);
      if(d<today&&(![0,6].includes(new Date(d).getUTCDay())))unique.set(d,close[i]);
    });
    const bars=Array.from(unique,([d,c])=>({d,c})).sort((a,b)=>a.d.localeCompare(b.d));
    if(bars.length<3)throw Error('Too few '+spec.name+' closes.');
    return bars;
  }
  function compare(left,right,range){
    const prices=new Map(right.map(b=>[b.d,b.c]));
    const both=left.filter(b=>prices.has(b.d));
    const shared=both.slice(-extent(both,range));
    if(shared.length<3)throw Error('Too few matching dates. Choose a longer period or another stock.');
    const a=shared.map(b=>b.c),b=shared.map(b=>prices.get(b.d));
    const changes=xs=>xs.slice(1).map((x,i)=>x/xs[i]-1);
    const first=changes(a),second=changes(b);
    const score=pearson(first,second);
    if(score===null)throw Error('Correlation needs variation in both series.');
    function bucket(direction){
      const values=first.filter((_,i)=>direction*second[i]>0);
      return {count:values.length,avg:values.length?values.reduce((s,v)=>s+v,0)/values.length:null};
    }
    return {score,first,second,dates:shared.map(row=>row.d),up:bucket(1),down:bucket(-1),
      series:[a,b].map(xs=>xs.map(v=>v/xs[0]-1))};
  }
  function pearson(x,y){
    if(x.length!==y.length||x.length<2)return null;
    const mean=a=>a.reduce((sum,v)=>sum+v,0)/a.length;
    const mx=mean(x),my=mean(y);
    let xx=0,yy=0,xy=0;
    for(let i=0;i<x.length;i++){
      const u=x[i]-mx,v=y[i]-my;
      xx+=u*u;yy+=v*v;xy+=u*v;
    }
    if(Math.min(xx,yy)<1e-24)return null;
    return Math.min(1,Math.max(-1,xy/Math.sqrt(xx*yy)));
  }
  function direction(r){
    if(r==null)return 'Unavailable';
    if(Math.abs(r)<.005)return 'Near zero';
    return (r>0?'Positive':'Negative')+' · '+(Math.abs(r)<.3?'weak':Math.abs(r)<.7?'moderate':'strong');
  }
  // A positive delay pairs first[t] with second[t + delay]. Each slice has its own mean.
  function timing(pair,delay){
    const n=pair.first.length-Math.abs(delay);
    if(!Number.isInteger(delay)||n<2)return null;
    const x=pair.first.slice(Math.max(0,-delay),Math.max(0,-delay)+n);
    const y=pair.second.slice(Math.max(0,delay),Math.max(0,delay)+n);
    let same=0,opposite=0;
    for(let i=0;i<n;i++){
      if(x[i]*y[i]>0)same++;
      if(x[i]*y[i]<0)opposite++;
    }
    const [lead,follow]=delay<0?[y,x]:[x,y];
    function conditional(sign){
      const group=follow.filter((_,i)=>lead[i]*sign>0);
      return {count:group.length,mean:group.length?group.reduce((a,b)=>a+b,0)/group.length:null};
    }
    return {delay,n,score:pearson(x,y),same,opposite,flat:n-same-opposite,up:conditional(1),down:conditional(-1)};
  }
  function rolling(pair,size){
    if(!Number.isInteger(size)||size<2)return [];
    const values=[];
    for(let end=size;end<=pair.first.length;end++){
      values.push({date:pair.dates[end],score:pearson(pair.first.slice(end-size,end),pair.second.slice(end-size,end))});
    }
    return values;
  }
  return {direction,timing,rolling,currencies,currencyName,currencyBars,dollarIndex,minutes,group,since,extent,averages,compare,clock,hhmm};
})();
if(typeof module!=='undefined')module.exports=MarketMath;
