'use strict';
const Momentum=(()=>{
const defaults={symbol:'SPY',cash:100000,budget:0,days:14,width:1,fee:0.0045,side:'both',size:'fixed',stop:'vwap'};
function parse(payload,symbol,now=Date.now()){
  const obj=payload.chart?.result?.[0],m=obj?.meta,q=obj?.indicators?.quote?.[0];
  if(!q||m.symbol!==symbol||m.currency!=='USD'||m.exchangeTimezoneName!=='America/New_York'||m.dataGranularity!=='5m')throw Error('Use a US stock or ETF with five-minute data.');
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const groups=new Map();
  obj.timestamp.forEach((t,i)=>{
    const date=new Date(t*1000),key=date.toISOString().slice(0,10);
    const [h,min]=time.format(date).split(':').map(Number),j=(h*60+min-570)/5;
    if(!Number.isInteger(j)||j<0||j>=78)return;
    if(!groups.has(key))groups.set(key,{date:key,bars:Array(78).fill(null)});
    const [o,hi,lo,c,v]=['open','high','low','close','volume'].map(k=>q[k][i]);
    if(t*1000+300000<=now&&[o,hi,lo,c].every(x=>Number.isFinite(x)&&x>0)&&Number.isFinite(v)&&v>=0)
      groups.get(key).bars[j]={o,hi,lo,c,v};
  });
  const sessions=[];
  let previous=null;
  for(const g of groups.values()){
    const prior=previous;
    previous=g.bars[77]?.c??null;
    if(!g.bars.every(Boolean)||!g.bars.some(b=>b.v))continue;
    const open=g.bars[0].o;
    let value=0,volume=0;
    for(const b of g.bars){
      volume+=b.v;value+=b.v*(b.hi+b.lo+b.c)/3;
      b.vwap=volume?value/volume:null;
      b.move=Math.abs(b.c/open-1);
    }
    sessions.push({...g,open,prior,close:previous});
  }
  return {sessions,skipped:groups.size-sessions.length};
}
function time(minutes){return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')}
function archive(input){
  const sessions=input.records.map(([date,rows])=>{
    let pv=0,v=0;
    const open=rows[0][0]/1000;
    const bars=rows.map(([o,c,h,l,vol])=>{
      pv+=vol*(h+l+c)/3000;v+=vol;
      return {o:o/1000,c:c/1000,move:Math.abs(c/1000/open-1),vwap:v?pv/v:null};
    });
    return {date,open,bars,close:bars[77].c};
  });
  return {sessions,missing:input.missing,partial:input.partial,start:input.start};
}
function run(sessions,p,from=null){
  const n=p.days;
  if(p.budget!=null&&(!Number.isFinite(p.budget)||p.budget<0||p.budget>1e9))throw Error('Set the trade cap between $0 and $1 billion. Zero disables the cap.');
  if(!Number.isInteger(n)||n<2||n>50||!(p.width>0&&p.width<=10)||!(p.cash>0&&p.cash<=1e9)||!(p.fee>=0&&p.fee<=5))throw Error('Use 2–50 sessions, width above 0 up to 10, positive cash up to $1 billion and costs from $0 to $5.');
  const start=Math.max(n+(p.size==='dynamic'?1:0),from?sessions.findIndex(d=>d.date>=from):0);
  if(sessions.length<=start)throw Error('Not enough full sessions. Shorten the lookback or choose a more liquid ticker.');
  let equity=p.cash,peak=equity,dd=0;
  const trades=[],days=[];
  for(let i=start;i<sessions.length;i++){
    const d=sessions[i],prev=d.prior??sessions[i-1].close;
    let leverage=1;
    if(p.size==='dynamic'){
      const ret=[];
      for(let j=i-n;j<i;j++)ret.push(sessions[j].close/sessions[j-1].close-1);
      const avg=ret.reduce((a,b)=>a+b,0)/n;
      const sd=Math.sqrt(ret.reduce((a,b)=>a+(b-avg)**2,0)/(n-1));
      leverage=Math.min(4,.02/sd);
    }
    const qty=Math.floor(equity*leverage/d.open);
    let pos=null;
    const trace=[],orders=[];
    function exit(price,at,reason){
      const profit=(price-pos.price)*pos.dir*pos.qty-2*p.fee*pos.qty;
      equity+=profit;
      const t={...pos,exit:price,end:at,reason,profit};
      orders.push(t);trades.push(t);pos=null;
      if(equity<=0)throw Error('Account depleted. Reduce leverage or fees.');
    }
    for(let k=0;k<78;k++){
      const bar=d.bars[k];
      let sum=0;
      for(let j=i-n;j<i;j++)sum+=sessions[j].bars[k].move;
      const w=p.width*sum/n,upper=Math.max(d.open,prev)*(1+w),lower=Math.min(d.open,prev)*(1-w);
      trace.push({...bar,upper,lower});
      const at=570+(k+1)*5;
      if(k===77){if(pos)exit(bar.c,at,'Close');continue}
      if(at%30)continue;
      const fill=d.bars[k+1].o,signal=bar.c>upper?1:bar.c<lower?-1:0;
      if(pos){
        const dir=pos.dir;
        const boundary=p.stop==='opposite'?(dir===1?lower:upper):(dir===1?upper:lower);
        const bandExit=dir*(bar.c-boundary)<0;
        const volumeExit=p.stop==='vwap'&&bar.vwap!==null&&dir*(bar.c-bar.vwap)<0;
        if(bandExit||volumeExit){
          exit(fill,at,bandExit?'Band':'VWAP');
          if(signal!==-dir)continue;
        }
      }
      const shares=p.budget?Math.min(qty,Math.floor(Math.min(p.budget,equity*leverage)/fill)):qty;
      if(!pos&&shares>0&&signal&&(p.side==='both'||(p.side==='long'?signal===1:signal===-1)))
        pos={date:d.date,dir:signal,price:fill,at,qty:shares};
    }
    peak=Math.max(peak,equity);dd=Math.min(dd,equity/peak-1);
    days.push({date:d.date,hold:p.cash*d.close/sessions[start].open,trace,orders,equity,leverage,qty});
  }
  return {days,trades,dd,equity,ret:equity/p.cash-1,hold:sessions.at(-1).close/sessions[start].open-1};
}
return {parse,run,time,defaults,archive};
})();
if(typeof module!=='undefined')module.exports=Momentum;
