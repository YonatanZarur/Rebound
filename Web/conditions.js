'use strict';
// Pure daily condition definitions shared by the editor and backtester.
const Conditions=(()=>{
  const cmp={lt:'below',gt:'above',le:'at or below',ge:'at or above',up:'crosses above',down:'crosses below'};
  const day=(n,label='Days',min=1)=>[label,n,min,1000,true];
  const threshold=(v,label='Level',min=0,max=100)=>[label,v,min,max,false];
  const def=(title,help,fields,buy='gt',sell='lt',ops=cmp)=>({title,help,fields,buy,sell,ops});
  const catalog={
    rsi:def('RSI','Wilder’s RSI measures recent gains versus losses from 0 to 100. Lower readings indicate recent weakness.',{n:day(14,'Period',2),x:threshold(30)},'lt','gt'),
    sma:def('Price vs SMA','Compare the close to a simple average of closing prices. An offset of 3% raises the comparison line by 3%.',{n:day(50),x:threshold(0,'Offset %',-99,1000)}),
    ema:def('Price vs EMA','An exponential moving average gives more weight to recent closes. A negative offset lowers the comparison line.',{n:day(20),x:threshold(0,'Offset %',-99,1000)}),
    drop:def('Pullback from high','Dip from the highest close in the previous N sessions. A 15% dip from $100 means $85 or less.',{n:day(20),x:threshold(15,'Drop %',0,99.99)},'ge','le',{ge:'at least',le:'at most'}),
    range:def('Price range','Every close for the selected number of consecutive sessions must be in the range, including the endpoints.',{x:threshold(28,'Low $',.000001,1e10),y:threshold(35,'High $',.000001,1e10),n:day(2,'In a row')},null,null,null),
    price:def('Closing price','Compare the closing price to a fixed dollar level. A cross needs a move through the threshold today.',{x:threshold(50,'Price $',.000001,1e10)},'le','ge'),
    pair:def('Moving averages','Compare a fast simple moving average to a slower one. Crosses only fire on the day the relationship changes.',{n:day(10,'Fast'),m:day(50,'Slow')},'up','down'),
    channel:def('Price channel','Check for a close beyond the highest high or lowest low of the prior sessions. Today is excluded.',{n:day(20)},'gt','lt',{gt:'above prior high',lt:'below prior low'}),
    macd:def('MACD','Compare the fast EMA minus the slow EMA with its signal EMA. Crosses only count on the crossover day.',{n:day(12,'Fast'),m:day(26,'Slow'),s:day(9,'Signal')},'up','down',{up:'crosses above signal',down:'crosses below signal',gt:'above signal',lt:'below signal'}),
    bands:def('Bollinger Bands','The bands are a simple average plus or minus a multiple of the population standard deviation of closing prices.',{n:day(20,'Days',2),x:threshold(2,'Std dev',.01,100)},'lt','gt',{lt:'below lower',gt:'above upper',up:'reclaims lower',down:'loses upper'}),
    change:def('Price change','Percentage change from the close N sessions ago. Use a negative percentage to look for a decline.',{n:day(5),x:threshold(3,'Change %',-100,1e6)}),
    volume:def('Relative volume','Today’s volume divided by average volume over the prior sessions. A multiple of 1.5 means 50% above normal.',{n:day(20),x:threshold(1.5,'Multiple ×',0,1e6)},'ge','ge'),
    stochastic:def('Stochastic %K','The close’s position in the recent high-low range. Zero is the low and 100 is the high. Uses fast %K without smoothing.',{n:day(14),x:threshold(20)},'lt','gt'),
    atr:def('ATR as % of price','Wilder average true range divided by the close. True range includes gaps from the previous close.',{n:day(14),x:threshold(4,'ATR %',0,1000)},'lt','gt'),
    earlier:def('Earlier range','Find a streak of closes in this range within the lookback. Skip the most recent sessions to separate it from a current dip.',{x:threshold(40,'Low $',.000001,1e10),y:threshold(50,'High $',.000001,1e10),n:day(3,'Streak'),m:day(20,'Lookback'),s:day(2,'Skip')},null,null,null)
  };
  function make(key,side,values={}){
    const d=catalog[key];
    const rule={key,op:d[side],...Object.fromEntries(Object.entries(d.fields).map(([k,a])=>[k,a[1]]))};
    if(side==='sell')Object.assign(rule,({rsi:{x:70},stochastic:{x:80},change:{x:-3},drop:{x:5},channel:{n:10}})[key]);
    return {...rule,...values};
  }
  function describe(r){
    const d=catalog[r.key],op=d.ops?.[r.op]||'',n=r.n,x=r.x;
    switch(r.key){
      case 'range':return '$'+x+'–$'+r.y+' for '+n+'d';
      case 'earlier':return '$'+x+'–$'+r.y+' for '+n+'d in prior '+r.m+'d, skip '+r.s+'d';
      case 'price':return 'Close '+op+' $'+x;
      case 'sma':case 'ema':return 'Close '+op+' '+r.key.toUpperCase()+' '+n+(x?' '+(x>0?'+':'')+x+'%':'');
      case 'drop':return 'Drop '+op+' '+x+'% from '+n+'d high';
      case 'pair':return 'SMA '+n+' '+op+' SMA '+r.m;
      case 'channel':return 'Close '+op+' ('+n+'d)';
      case 'macd':return 'MACD ('+[n,r.m,r.s].join('/')+') '+op;
      case 'bands':return 'Price '+op+' band ('+n+'d, '+x+'σ)';
      case 'volume':return 'Volume '+op+' '+x+'× '+n+'d avg';
      case 'change':return n+'d change '+op+' '+x+'%';
      case 'atr':return 'ATR ('+n+') '+op+' '+x+'%';
      default:return d.title+' ('+n+') '+op+' '+x;
    }
  }
  function validate(p){
    if(!p.rules?.buy?.items?.length)return 'Check at least one buy condition.';
    for(const side of ['buy','sell']){
      const g=p.rules[side];
      if(!['all','any'].includes(g?.join)||!Array.isArray(g.items))return 'Check how conditions are combined.';
      for(const r of g.items){
        const d=catalog[r.key];
        if(!d||d.ops&&!Object.hasOwn(d.ops,r.op))return 'Select a valid comparison.';
        for(const [k,[label,,min,max,whole]] of Object.entries(d.fields)){
          if(!Number.isFinite(r[k])||r[k]<min||r[k]>max||whole&&!Number.isInteger(r[k]))
            return (side==='buy'?'Buy':'Sell')+' · '+d.title+' · '+label+' must be '+(whole?'a whole number ':'')+'between '+min+' and '+max+'.';
        }
        if(['pair','macd'].includes(r.key)&&r.n>=r.m)return 'Fast must be shorter than slow.';
        if(['range','earlier'].includes(r.key)&&r.x>r.y)return 'The low price cannot exceed the high price.';
        if(r.key==='earlier'&&r.n>r.m)return 'The earlier streak must fit inside its lookback.';
      }
    }
    if(p.trailing&&!(p.trailPct>0&&p.trailPct<100))return 'Use a trailing stop between 0 and 100%.';
    if(!p.rules.sell.items.length&&!p.targetOn&&!p.stop&&!p.trailing&&p.timeOn===false)return 'Choose a sell condition or enable an exit limit.';
    return '';
  }
  function moving(values,n,alpha=0){
    let sum=0,len=0,prev=null;
    return values.map((v,i)=>{
      if(!Number.isFinite(v)){sum=len=0;prev=null;return null}
      if(alpha&&prev!=null)return prev+=alpha*(v-prev);
      sum+=v;len++;
      if(len>n)sum-=values[i-n];
      if(len<n)return null;
      return prev=sum/n;
    });
  }
  function extreme(a,n,dir){
    let head=0,missing=-1;
    const queue=[];
    return a.map((v,i)=>{
      if(head<queue.length&&queue[head]<=i-n)head++;
      if(!Number.isFinite(v)){missing=i;return null}
      while(queue.length>head&&dir*(a[queue.at(-1)]-v)<=0)queue.pop();
      queue.push(i);
      return i>=n-1&&missing<=i-n?a[queue[head]]:null;
    });
  }
  function compile(r,rows,close,rsi){
    const {key,n,x,op}=r,ema=(v,k)=>moving(v,k,2/(k+1));
    let a=close,b=null;
    const adjusted=v=>v==null?null:v*(1+x/100);
    switch(key){
      case 'sma':case 'ema':b=(key==='sma'?moving(close,n):ema(close,n)).map(adjusted);break;
      case 'pair':a=moving(close,n);b=moving(close,r.m);break;
      case 'rsi':a=rsi(rows,n);break;
      case 'price':break;
      case 'change':a=close.map((v,i)=>i>=n?(v/close[i-n]-1)*100:null);break;
      case 'drop':{
        const peak=extreme(close,n,1);
        a=close.map((v,i)=>peak[i-1]?(1-v/peak[i-1])*100:null);break;
      }
      case 'channel':{
        const h=op==='gt';
        const line=extreme(rows.map(t=>h?t.h:t.l),n,h?1:-1);
        b=close.map((v,i)=>line[i-1]);break;
      }
      case 'macd':{
        const slow=ema(close,r.m);
        a=ema(close,n).map((v,i)=>slow[i]==null?null:v-slow[i]);
        b=ema(a,r.s);break;
      }
      case 'bands':{
        const mean=moving(close,n),sq=moving(close.map(v=>v*v),n);
        b=mean.map((v,i)=>v==null?null:v+(['lt','up'].includes(op)?-1:1)*x*Math.sqrt(Math.max(0,sq[i]-v*v)));break;
      }
      case 'volume':{
        const vol=rows.map(t=>t.v),avg=moving(vol,n);
        a=vol.map((v,i)=>avg[i-1]>0&&Number.isFinite(v)?v/avg[i-1]:null);break;
      }
      case 'stochastic':{
        const high=extreme(rows.map(t=>t.h),n,1),low=extreme(rows.map(t=>t.l),n,-1);
        a=close.map((v,i)=>high[i]!=null&&low[i]!=null&&high[i]>low[i]?100*(v-low[i])/(high[i]-low[i]):null);break;
      }
      case 'atr':{
        const tr=rows.map(({h,l},i)=>Number.isFinite(h)&&Number.isFinite(l)?Math.max(h,close[i-1]??h)-Math.min(l,close[i-1]??l):null);
        a=moving(tr,n,1/n).map((v,i)=>v==null?null:100*v/close[i]);break;
      }
      case 'range':case 'earlier':{
        let streak=0,end=-Infinity;
        const last=close.map((v,i)=>{
          streak=v>=x&&v<=r.y?streak+1:0;
          if(streak>=n)end=i;
          return end;
        });
        return i=>key==='range'?(i<n-1?null:last[i]===i):(i<r.s+n-1?null:last[i-r.s]>=i-r.s-r.m+n);
      }
      default:throw Error('Unknown indicator.');
    }
    const diff=i=>{
      const level=b?b[i]:x;
      if(!Number.isFinite(a[i])||!Number.isFinite(level))return null;
      const delta=a[i]-level;
      return Math.abs(delta)<1e-10?0:delta;
    };
    return i=>{
      const v=diff(i);if(v==null)return null;
      if(op==='gt')return v>0;if(op==='lt')return v<0;
      if(op==='ge')return v>=0;if(op==='le')return v<=0;
      const prior=diff(i-1);
      return prior==null?null:op==='up'?prior<=0&&v>0:prior>=0&&v<0;
    };
  }
  function signals(bars,p,history,rsi){
    const start=history.findIndex(b=>b.d===bars[0].d);
    if(start<0)throw Error('Missing price history.');
    const rows=history.slice(0,start+bars.length),close=rows.map(b=>b.c);
    const groups={};
    for(const side of ['buy','sell']){
      const g=p.rules[side],rules=g.items.map(r=>{
        if(r.key==='volume'&&bars.some(b=>!Number.isFinite(b.v)))throw Error('Relative volume needs Volume on every test date. Refresh prices or import a CSV with Volume.');
        if(['channel','atr','stochastic'].includes(r.key)&&bars.some(b=>!Number.isFinite(b.h)||!Number.isFinite(b.l)))throw Error(catalog[r.key].title+' needs High and Low. Refresh prices or add both CSV columns.');
        return compile(r,rows,close,rsi);
      });
      groups[side]=i=>{
        if(!rules.length)return {ok:false,ready:true,hits:[]};
        const hits=[];let available=0;
        rules.forEach((fn,j)=>{const pass=fn(i);if(pass!=null)available++;if(pass)hits.push(j)});
        const all=g.join==='all';
        return {ok:all?hits.length===rules.length:hits.length>0,ready:all?available===rules.length:available>0,hits};
      };
    }
    return bars.map((bar,i)=>{
      const buy=groups.buy(start+i),sell=groups.sell(start+i);
      return {ready:buy.ready,buy:buy.ok,sell:sell.ok,buyHits:buy.hits,sellHits:sell.hits};
    });
  }
  return {catalog,make,describe,validate,signals};
})();
if(typeof module!=='undefined')module.exports=Conditions;
