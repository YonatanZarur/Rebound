'use strict';
window.market=(()=>{
  const M=MarketMath,up='#09896e',down='#d65955',blue='#6573c6',ink='#536b68';
  const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
  const number=v=>Number.isFinite(v)?compact.format(v):'—';
  const dollars=v=>Number.isFinite(v)?(v>=1?usd(v):price(v)):'—';
  const canvas=$('priceCanvas');
  let page='market',daily=[],intra=[],series=[],means=[],unit='D',range='3M',type='candles',volume=true;
  let start=0,count=0,cursor,drag,frame,quoteRequest=0,intervalRequest=0,stamp='',source='',pending=false,quoteAt=0,minuteAt=0;
  let pair,comparisonRange='1Y',comparisonRequest=0,comparisonSymbols;
  let savedMinutes=false,preferredType='candles';
  const last=()=>daily.at(-1);
  const minuteMode=()=>Number.isFinite(+unit);
  const isCSV=()=>data?.source==='CSV';
  const bind=(id,fn)=>$(id).onclick=e=>{
    const b=e.target.closest('button[data-id]');if(b)fn(b.dataset.id);
  };
  function open(next){
    page=next;
    for(const b of $('views').children){
      const selected=b.dataset.view===next;
      show(b.dataset.view+'Workspace',selected);
      b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',selected);
    }
    News.page(next);
    if(!data)return;
    if(next==='strategy')scheduleChart();
    if(next==='market'){
      redraw();
      if(!pending&&Date.now()-quoteAt>60000)refreshQuote();
      if(minuteMode()&&Date.now()-minuteAt>60000)fetchMinutes();
    }
    if(next==='correlation')initPair();
  }
  $('views').onclick=e=>{
    const view=e.target.closest('[data-view]')?.dataset.view;
    if(view)open(view===page?'market':view);
  };
  $('chooseTicker').onclick=stockPicker;
  for(const b of $('intervals').children)b.title=({'5':'5 minutes','15':'15 minutes','30':'30 minutes','60':'One hour',D:'One day',W:'One week',M:'One month'})[b.dataset.id]+' per candle';
  for(const b of $('spans').children)b.title='Visible history · '+b.textContent;
  // Only check for an update while the chart is visible during regular market hours.
  setInterval(()=>{
    if(page!=='market'||document.hidden||pending||!data||isCSV()||$('modal').open)return;
    const now=new Date(),time=M.clock.format(now);
    if(![0,6].includes(now.getUTCDay())&&time>='09:30'&&time<'16:06'&&Date.now()-quoteAt>290000){
      refreshQuote();if(minuteMode())fetchMinutes();
    }
  },300000);
  $('quoteRefresh').onclick=()=>{refreshQuote();if(minuteMode())fetchMinutes()};
  function changed(d,downloaded){
    ++quoteRequest;++intervalRequest;pending=false;quoteAt=minuteAt=0;
    News.sync();
    daily=d.bars;intra=[];stamp='';comparisonSymbols=null;source=isCSV()?'Imported CSV':'Saved prices';
    if(isCSV()&&minuteMode()){unit='D';range='3M'}
    for(const b of $('intervals').children)b.disabled=isCSV()&&Number.isFinite(+b.dataset.id);
    for(const b of $('spans').children)b.disabled=isCSV()&&b.dataset.id.endsWith('D');
    show('quoteRefresh',!isCSV());
    put('marketSymbol',d.symbol);put('marketName',d.name);
    if(minuteMode()&&page!=='market'){unit='D';range='3M'}
    if(minuteMode()){
      const desired=unit,span=range;
      unit='D';range='3M';build();choose(desired,span);
    }else build();
    quote();
    if(page==='market')refreshQuote(downloaded);
    if(page==='news')open('market');
    if(page==='correlation')initPair()
  }
  function quote(){
    const bar=last(),prev=daily.at(-2).c,diff=bar.c-prev;
    put('lastPrice',dollars(bar.c));
    put('dayChange',sign(diff)+dollars(Math.abs(diff))+' ('+pct(diff/prev)+')');
    $('dayChange').className=color(diff);
    $('quickStats').innerHTML=[['Open',dollars(bar.o)],['Day high',dollars(bar.h)],['Day low',dollars(bar.l)],['Prev close',dollars(prev)],['Volume',number(bar.v)]]
      .map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('');
    const date=fmt(bar.d)+(stamp?' · '+stamp+' ET':'');
    put('asOf',pending?'Updating '+data.symbol+'…':source+' · '+date);
    $('asOf').title='Daily quote as of '+date+'. Yahoo Finance prices may be delayed.';
    $('quoteRefresh').disabled=pending;
    $('moreStock').disabled=false;
  }
  async function refreshQuote(downloaded){
    if(!data||isCSV())return;
    const id=++quoteRequest,symbol=data.symbol;
    pending=true;quote();
    try{
      const text=downloaded||await native('download',{symbol});
      if(id!==quoteRequest)return;
      const raw=JSON.parse(text),meta=raw.chart.result[0].meta;
      const complete=Engine.yahoo(raw,symbol);
      // Use the current session in the chart only. Never cache an incomplete close.
      const live=Engine.yahoo(raw,symbol,Date.now(),true);
      if(live.bars.at(-1).d<last().d)throw Error('Older snapshot');
      daily=live.bars;
      const asOf=new Date(meta.regularMarketTime*1000);
      stamp=Number.isFinite(+asOf)&&asOf.toISOString().slice(0,10)===last().d?M.clock.format(asOf):'';
      source='Yahoo · May be delayed';quoteAt=Date.now();
      if(!minuteMode())build(true);
      if(complete.bars.at(-1).d>=data.bars.at(-1).d){
        const prior=data.bars.at(-1);
        const current=complete.bars.at(-1);
        const different=prior.d!==current.d||prior.c!==current.c||prior.h!==current.h||prior.l!==current.l||prior.o!==current.o;
        data=complete;if(different)update();
        if(!downloaded)native('cache',{symbol,text:JSON.stringify(complete)}).catch(error);
      }
    }catch(e){
      if(id!==quoteRequest)return;
      source='Refresh failed · Saved prices';
    }finally{if(id===quoteRequest){pending=false;quote()}}
  }
  async function fetchMinutes(next=unit,span=range){
    const id=++intervalRequest,symbol=data.symbol;
    let rows,offline=false;
    put('ohlc','Loading intraday prices for '+symbol+'…');
    try{
      const text=await native('intraday',{symbol});
      if(id!==intervalRequest)return;
      rows=M.minutes(JSON.parse(text),symbol);
      native('minuteSave',{symbol,text}).catch(error);
    }catch{
      if(id!==intervalRequest)return;
      offline=true;
      try{rows=M.minutes(JSON.parse(await native('minuteCache',{symbol})),symbol)}catch{}
    }
    if(id!==intervalRequest)return;
    if(!rows){
      toast('Intraday prices unavailable for '+symbol+'. Check your connection and try again.');
      redraw();return;
    }
    intra=rows;savedMinutes=offline;minuteAt=Date.now();
    if(offline)toast('Showing saved intraday prices through '+fmt(rows.at(-1).d)+'.');
    const keep=unit===next&&span===range;
    unit=next;range=span;build(keep);
  }
  function choose(next,span){
    if(!data)return;
    ++intervalRequest;
    if(Number.isFinite(+next)&&(!intra.length||Date.now()-minuteAt>60000))return fetchMinutes(next,span);
    unit=next;range=span;build();
  }
  bind('intervals',v=>choose(v,({'5':'1D','15':'5D','30':'5D','60':'1M',D:'3M',W:'1Y',M:'5Y'})[v]));
  bind('spans',v=>choose(v==='1D'?'5':v==='5D'?'15':v==='5Y'?'W':'D',v));
  bind('chartTypes',v=>{preferredType=type=v;segments('chartTypes',v);redraw()});
  $('marketMA').onchange=()=>{means=M.averages(series,+$('marketMA').value);redraw()};
  $('volumeToggle').onclick=()=>{volume=!volume;$('volumeToggle').setAttribute('aria-pressed',volume);redraw()};
  function build(keep=false){
    const anchor=keep&&start+count<series.length?series[start]:null;
    series=M.group(minuteMode()?intra:daily,unit);
    const candles=series.every(b=>Number.isFinite(b.h)&&Number.isFinite(b.l));
    type=candles?preferredType:'line';
    $('chartTypes').firstElementChild.disabled=!candles;
    $('chartTypes').firstElementChild.title=candles?'Open, high, low and close':'High and Low columns required for candles';
    $('volumeToggle').disabled=!series.some(b=>b.v!=null);
    $('volumeToggle').setAttribute('aria-pressed',volume&&!$('volumeToggle').disabled);
    means=M.averages(series,+$('marketMA').value);
    segments('intervals',unit);segments('chartTypes',type);
    if(!keep||!count||$('spans').querySelector('.active'))reset();
    else{
      count=Math.min(count,series.length);
      const ix=anchor?series.findIndex(b=>b.d===anchor.d&&b.time===anchor.time):-1;
      start=ix<0?series.length-count:Math.min(ix,series.length-count);redraw();
    }
  }
  function reset(){
    count=M.extent(series,range);start=series.length-count;cursor=null;
    segments('spans',range);redraw();
  }
  function move(offset,size){
    count=Math.min(series.length,Math.max(1,Math.round(size)));
    start=Math.min(series.length-count,Math.max(0,Math.round(offset)));
    segments('spans','');redraw();
  }
  function zoom(factor,fraction=1){
    const size=Math.min(series.length,Math.max(Math.min(5,series.length),Math.round(count*factor)));
    if(count&&size!==count)move(start+(count-size)*fraction,size);
  }
  $('zoomOut').onclick=()=>zoom(1.3);$('zoomIn').onclick=()=>zoom(.75);
  $('fitChart').onclick=canvas.ondblclick=reset;
  canvas.onwheel=e=>{
    e.preventDefault();
    if(Math.abs(e.deltaX)>Math.abs(e.deltaY))move(start+Math.sign(e.deltaX)*Math.ceil(Math.abs(e.deltaX)*count/canvas.clientWidth),count);
    else zoom(Math.exp(Math.max(-.25,Math.min(.25,e.deltaY*.007))),Math.min(1,e.offsetX/plotWidth(canvas)));
  };
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,start};cursor=null;
  };
  canvas.onpointermove=e=>{
    if(drag)move(drag.start+(drag.x-e.clientX)*count/plotWidth(canvas),count);
    else{cursor={x:e.offsetX,y:e.offsetY};redraw()}
  };
  canvas.onpointerup=canvas.onlostpointercapture=()=>{drag=null;redraw()};
  canvas.onpointerleave=()=>{cursor=null;redraw()};
  function redraw(){cancelAnimationFrame(frame);frame=requestAnimationFrame(drawMarket)}
  const plotWidth=el=>el.clientWidth-87;
  function context(el){
    const ratio=window.devicePixelRatio||1;
    const w=Math.round(el.clientWidth*ratio),h=Math.round(el.clientHeight*ratio);
    if(el.width!==w||el.height!==h){el.width=w;el.height=h}
    const ctx=el.getContext('2d');
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,el.clientWidth,el.clientHeight);
    ctx.font='12px -apple-system, sans-serif';ctx.textBaseline='middle';
    return ctx;
  }
  function stroke(ctx,x,y,x2,y2,c,w=1){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();
  }
  function curve(ctx,values,x,y,c,w=2){
    ctx.beginPath();ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineJoin='round';
    values.forEach((v,i)=>{if(v!=null)ctx.lineTo(x(i),y(v))});ctx.stroke();
  }
  function text(ctx,label,x,y,c=ink,align='left'){
    ctx.fillStyle=c;ctx.textAlign=align;ctx.fillText(label,x,y);
  }
  function tag(ctx,label,x,y,c){
    const w=ctx.measureText(label).width+14;
    x=Math.max(w/2,Math.min(ctx.canvas.clientWidth-w/2,x));
    ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x-w/2,y-10,w,20,4);ctx.fill();
    text(ctx,label,x,y,'white','center');
  }
  function axis(ctx,rows,lo,hi,height,format){
    const width=plotWidth(ctx.canvas),bottom=ctx.canvas.clientHeight-26;
    const step=width/rows.length,x=i=>12+(i+.5)*step;
    const pad=Math.max((hi-lo)*.075,Math.abs(hi)*.001,1e-8);
    lo-=pad;hi+=pad;
    const y=v=>6+(hi-v)/(hi-lo)*(height-12);
    const gap=(hi-lo)/Math.max(2,Math.floor(height/52)),base=10**Math.floor(Math.log10(gap));
    const tick=[1,2,2.5,5,10].find(n=>n*base>=gap)*base;
    for(let v=Math.ceil(lo/tick)*tick;v<=hi;v+=tick){
      const py=y(v);
      stroke(ctx,12,py,width+12,py,'#e9eeec');
      text(ctx,format(v),width+22,py);
    }
    const intraday=rows[0].time!=null;
    const stride=Math.ceil(rows.length/Math.max(2,Math.floor(width/(intraday?126:95))));
    for(let i=Math.max(0,Math.floor(stride*.42));i<rows.length;i+=stride){
      const b=rows[i],px=x(i);
      const label=intraday?(rows[0].d===rows.at(-1).d?'':fmt(b.d).split(',')[0]+' ')+M.hhmm(b.time):
        rows[0].d.slice(0,4)===rows.at(-1).d.slice(0,4)?fmt(b.d).split(',')[0]:fmt(b.d);
      stroke(ctx,px,3,px,bottom,'#eef2f0');
      text(ctx,label,Math.max(46,px),bottom+12,ink,'center');
    }
    return {x,y,step,width,bottom};
  }
  function drawMarket(){
    if(!count||!canvas.clientWidth)return;
    const ctx=context(canvas),rows=series.slice(start,start+count),avg=means.slice(start,start+count);
    const candles=type==='candles',height=canvas.clientHeight-26;
    let lo=Infinity,hi=-Infinity,vol=0;
    rows.forEach((b,i)=>{
      lo=Math.min(lo,candles?b.l:b.c,avg[i]??Infinity);
      hi=Math.max(hi,candles?b.h:b.c,avg[i]??-Infinity);
      vol=Math.max(vol,b.v||0);
    });
    const vh=volume&&vol?Math.round(height*.18):0;
    const label=v=>v.toFixed(hi<.1?6:hi<5?4:2);
    const {x,y,width,step,bottom}=axis(ctx,rows,lo,hi,height-vh,label);
    const bw=Math.max(.75,Math.min(40,step*.7));
    rows.forEach((b,i)=>{
      const px=x(i),c=b.c>=b.o?up:down;
      if(vh&&b.v){
        const size=b.v/vol*(vh-5);
        ctx.fillStyle=c+'60';ctx.fillRect(px-bw/2,bottom-size,bw,size);
      }
      if(candles){
        stroke(ctx,px,y(b.h),px,y(b.l),c,Math.min(1.35,step));
        ctx.fillStyle=c;ctx.fillRect(px-bw/2,y(Math.max(b.o,b.c)),bw,Math.max(1,Math.abs(y(b.o)-y(b.c))));
      }
    });
    if(vh)text(ctx,number(vol),width+22,bottom-vh+10);
    if(!candles)curve(ctx,rows.map(b=>b.c),x,y,up);
    const flags=[];
    if(minuteMode()&&savedMinutes)flags.push('Saved intraday');
    if(rows.some(b=>b.gap))flags.push('Missing bars');
    if(!candles&&$('chartTypes').firstElementChild.disabled)flags.push('No high/low data');
    if(avg.length)curve(ctx,avg,x,y,blue,1.7);
    const end=rows.at(-1),c=end.c>=end.o?up:down;
    ctx.setLineDash([3,4]);stroke(ctx,12,y(end.c),width+12,y(end.c),c+'aa');ctx.setLineDash([]);
    tag(ctx,label(end.c),width+46,Math.max(11,y(end.c)),c);
    const hover=cursor&&cursor.x>=12&&cursor.x<=width+12&&cursor.y<bottom;
    const i=hover?Math.min(count-1,Math.floor((cursor.x-12)/step)):count-1;
    const b=rows[i],date=(b.start&&b.start!==b.d?fmt(b.start)+' – ':'')+fmt(b.d)+(b.time!=null?' · '+M.hhmm(b.time)+' ET':'');
    if(hover){
      ctx.setLineDash([4,4]);stroke(ctx,x(i),0,x(i),bottom,ink);
      stroke(ctx,12,cursor.y,width+12,cursor.y,ink);ctx.setLineDash([]);
      tag(ctx,date,x(i),bottom+12,'#294640');
      if(cursor.y<height-vh)tag(ctx,label(lo+(y(lo)-cursor.y)*(hi-lo)/(y(lo)-y(hi)||1)),width+46,Math.max(cursor.y,11),'#294640');
    }
    $('ohlc').innerHTML='<b>'+date+'</b>'+['o','h','l','c'].map(k=>k.toUpperCase()+' <b class="'+color(b.c-b.o)+'">'+dollars(b[k])+'</b>').map(t=>'<span>'+t+'</span>').join('')+
      (volume&&b.v!=null?'<span>Vol <b>'+number(b.v)+'</b></span>':'')+
      (means.length?'<span class="ma">SMA '+$('marketMA').value+' <b>'+dollars(avg[i])+'</b></span>':'')+
      (flags.length?'<span class="chartFlag">'+flags.join(' · ')+'</span>':'');
  }

  function details(title,subtitle,items,note){
    dialog(title,'<p>'+esc(subtitle)+'</p><div class="statGrid">'+items.map(([k,v])=>'<div>'+esc(k)+'<b>'+esc(v)+'</b></div>').join('')+'</div><p>'+esc(note)+'</p>');
  }
  $('moreStock').onclick=()=>{
    if(!daily.length)return;
    const b=last(),n=daily.length,year=daily.filter(row=>row.d>=new Date(Date.parse(b.d)-364*86400000).toISOString().slice(0,10));
    const average=k=>dollars(M.averages(daily,k).at(-1));
    const change=k=>n>k?pct(b.c/daily[n-k-1].c-1):'—';
    const full=year.every(row=>row.h!=null&&row.l!=null),v=daily.slice(-20).map(row=>row.v);
    let peak=0,dd=0;
    for(const row of year){peak=Math.max(peak,row.c);dd=Math.min(dd,row.c/peak-1)}
    const windowName=year.length===n?'Available':'52-week';
    details('Stock statistics',data.symbol+' · Daily prices through '+fmt(b.d)+(stamp?' · '+stamp+' ET':''),[
      ['Last price',dollars(b.c)],['Previous close',dollars(daily.at(-2).c)],
      [windowName+' low',full?dollars(Math.min(...year.map(row=>row.l))):'—'],
      [windowName+' high',full?dollars(Math.max(...year.map(row=>row.h))):'—'],
      ['5-session return',change(5)],['21-session return',change(21)],
      ['63-session return',change(63)],['252-session return',change(252)],
      ['20-day average',average(20)],['50-day average',average(50)],['200-day average',average(200)],
      ['20-day avg volume',v.length===20&&v.every(Number.isFinite)?number(v.reduce((a,b)=>a+b)/20):'—'],
      ['Largest decline from peak',pct(dd)],['Sessions in decline study',year.length]
    ],'Returns use share prices only. Decline uses closing prices over the last 52 weeks or available history. The latest daily bar may still change. A dash means missing data.');
  };
  $('moreStrategy').onclick=()=>{
    if(!r)return toast('Check the strategy settings first.');
    const trades=r.trades.filter(t=>t.reason!=='Open'),returns=trades.map(t=>t.ret);
    const profits=trades.map(t=>t.value-t.basis),sum=xs=>xs.reduce((a,b)=>a+b,0);
    const gross=sum(profits.filter(x=>x>0)),loss=-sum(profits.filter(x=>x<0)),n=trades.length;
    const active=sum(r.trades.map(t=>t.exit-t.entry+Number(t.reason==='Open')));
    details('Strategy statistics',data.symbol+' · '+$('dates').textContent,[
      ['Starting cash',usd(p.cash)],['Ending value',usd(r.equity.at(-1))],
      ['Net change',usd(r.equity.at(-1)-p.cash)],['Difference vs. buy & hold',usd(r.equity.at(-1)-r.hold.at(-1))],
      ['Closed trades',n],['Wins / losses',r.wins+' / '+returns.filter(v=>v< -1e-12).length],
      ['Profit factor',loss?(gross/loss).toFixed(2):'—'],['Avg return per trade',n?pct(sum(returns)/n):'—'],
      ['Best trade',n?pct(Math.max(...returns)):'—'],['Worst trade',n?pct(Math.min(...returns)):'—'],
      ['Avg days held',n?(sum(trades.map(t=>t.exit-t.entry))/n).toFixed(1):'—'],['Time invested',(active/bars.length*100).toFixed(1)+'%']
    ],'Trade statistics use closed trades after costs. Profit factor divides gains by the size of losses. Ending value and time invested include any open trade. Time invested counts trading days held at the close.');
  };
  let compareMode='mixed',reversed=false;
  const fxCache=new Map();
  for(const id of ['fxA','fxB']){
    for(const [key,c] of Object.entries(M.currencies)){
      const o=new Option(key+' · '+(key==='DXY'?c.name:c.name.split(' / ')[0]),key);
      o.title=c.name;$(id).add(o);
    }
    $(id).onchange=()=>{syncFields();compare()};
  }
  $('fxA').value='EUR/USD';
  function syncFields(){
    const mixed=compareMode==='mixed',fx=compareMode==='fx';
    segments('corrMode',compareMode);
    for(const [id,on] of Object.entries({corrA:!fx,corrB:!mixed&&!fx,fxA:fx,fxB:mixed||fx})){
      show(id,on);$(id).disabled=!on;
    }
    $('pairFields').classList.toggle('reversed',mixed&&reversed);
    for(const id of ['fxA','fxB']){
      const other=$(id==='fxA'?'fxB':'fxA').value;
      for(const o of $(id).options)o.disabled=fx&&o.value===other;
    }
  }
  function initPair(){
    const symbols=[...new Set([data.symbol,...state.recent.map(s=>s.symbol),...examples])];
    $('localStocks').innerHTML=symbols.map(s=>'<option value="'+esc(s)+'"></option>').join('');
    const [a,b]=comparisonSymbols||[data.symbol,data.symbol==='NVDA'?'IREN':'NVDA'];
    $('corrA').value=a;$('corrB').value=b;syncFields();compare();
  }
  // Keep a separate refresh and offline fallback for each currency.
  function currencyHistory(key){
    const last=fxCache.get(key);
    if(last&&last.until>Date.now())return last.promise;
    const {symbol}=M.currencies[key];
    const entry={until:Date.now()+900000};
    entry.promise=(async()=>{
      let stored;
      try{stored=M.currencyBars(JSON.parse(await native('read',{symbol})),key)}catch{}
      const refresh=(async()=>{
        try{
          const text=await native('currency',{symbol}),bars=M.currencyBars(JSON.parse(text),key);
          if(stored&&(bars.at(-1).d<stored.at(-1).d||bars.length<stored.length*.9))throw Error('Incomplete history');
          native('cache',{symbol,text}).catch(()=>{});
          return {bars};
        }catch{
          entry.until=Date.now()+60000;
          if(stored)return {bars:stored,offline:key};
          fxCache.delete(key);
          throw Error(key+' unavailable. Check your connection and compare again.');
        }
      })();
      if(!stored)return refresh;
      refresh.then(()=>{entry.promise=refresh});
      return {bars:stored,refresh};
    })();
    fxCache.set(key,entry);
    return entry.promise;
  }
  async function dailyFor(symbol){
    if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol))throw Error('Enter a valid ticker.');
    if(symbol===data.symbol)return data.bars;
    const saved=await native('read',{symbol});
    if(!saved&&symbol.endsWith('-CSV'))throw Error('Import that CSV first.');
    const d=parse(saved||await native('download',{symbol}),symbol);
    if(!saved)await native('cache',{symbol,text:JSON.stringify(d)});
    return d.bars;
  }
  function readPair(){
    let [a,b]=['corrA','corrB'].map(k=>$(k).value.trim().toUpperCase());
    const first=M.currencyName(a),second=M.currencyName(b);
    if(compareMode==='stocks'&&(first||second)){
      if(first&&second){
        compareMode='fx';$('fxA').value=first;$('fxB').value=second;
        a=data.symbol;
      }else{
        compareMode='mixed';reversed=!!first;
        $('fxB').value=first||second;
        if(first)a=b;
      }
      b=a==='NVDA'?'IREN':'NVDA';
      $('corrA').value=a;$('corrB').value=b;syncFields();
    }
    if(compareMode==='fx')return [$('fxA').value,$('fxB').value];
    if(!a||M.currencyName(a))throw Error('Enter a stock ticker or choose Currency vs currency.');
    if(compareMode==='stocks'&&!b)throw Error('Enter a second stock ticker.');
    const names=[a,compareMode==='mixed'?$('fxB').value:b];
    return compareMode==='mixed'&&reversed?names.reverse():names;
  }
  async function compare(){
    const id=++comparisonRequest;
    $('corrDetails').disabled=true;
    pair=null;put('corrStatus','Matching trading dates…');put('corrKey','');put('corrNote','');
    segments('corrRange',comparisonRange);drawPair();
    try{
      const names=readPair(),[a,b]=names;
      if(a===b)throw Error('Choose two different assets.');
      const currencies=names.filter(s=>M.currencies[s]);
      const rows=await Promise.all(names.map(async s=>M.currencies[s]?currencyHistory(s):{bars:await dailyFor(s)}));
      if(id!==comparisonRequest)return;
      comparisonSymbols=[$('corrA').value,$('corrB').value];
      // Show local history immediately. Only this comparison may receive its refresh.
      if(rows.some(r=>r.refresh)){
        try{renderPair(names,rows,currencies,true)}catch{}
        const fresh=await Promise.all(rows.map(r=>r.refresh||r));
        if(id!==comparisonRequest)return;
        renderPair(names,fresh,currencies,false);
      }else renderPair(names,rows,currencies,false);
    }catch(e){
      if(id===comparisonRequest){
        $('corrDetails').disabled=true;
        pair=null;put('corrStatus',e.message||e);put('corrKey','');put('corrNote','');drawPair();
      }
    }
  }
  function renderPair(names,rows,currencies,refreshing){
      const [a,b]=names;
      pair=M.compare(rows[0].bars,rows[1].bars,comparisonRange);
      const {score,dates,series}=pair;
      const period=fmt(dates[0])+' – '+fmt(dates.at(-1));
      const scoreText=corrText(score);
      const snapshot=pair;
      $('corrDetails').disabled=false;
      $('corrDetails').onclick=()=>details(snapshot,names);
      function split(label,stats){
        const v=stats.count?pct(stats.avg):'—';
        return '<div><small>Avg. '+esc(a)+' when '+esc(b)+' '+label+'</small><b class="'+color(stats.avg)+'">'+v+'</b><span>'+stats.count+' moves</span></div>';
      }
      $('corrStatus').innerHTML='<div><small>Return correlation</small><strong>'+scoreText+'</strong><span>'+(dates.length-1)+' moves</span><div class="corrDirection">'+M.direction(score)+'</div></div>'+
        split('rose',pair.up)+split('fell',pair.down)+'<div class="corrDates"><small>Shared dates</small>'+period+'</div>';
      $('corrKey').innerHTML=names.map((s,i)=>'<span style="color:'+(i?blue:up)+'">━ &nbsp;'+esc(s)+' &nbsp; '+pct(series[i].at(-1))+'</span>').join('')+'<span class="corrCaption">Price change from first shared close</span>';
      const saved=rows.map(r=>r.offline).filter(Boolean);
      const source=names.every(s=>s.endsWith('-CSV'))?'Imported data':'Yahoo Finance'+(names.some(s=>s.endsWith('-CSV'))?' and imported data':'');
      const notes=currencies.map(k=>M.currencies[k].note);
      if(!currencies.length)notes.push('Positive scores indicate returns tended to move together. Negative scores indicate opposite moves.');
      put('corrNote',(refreshing?'Updating prices… · ':saved.length?'Saved prices for '+saved.join(' and ')+' · ':'')+notes.join(' ')+
        ' Returns use shared dates. Closing times can differ. Correlation does not show causation. Source · '+source+'.');
      drawPair();
  }
  bind('corrMode',mode=>{
    compareMode=mode;reversed=false;
    const a=$('corrA').value.trim().toUpperCase(),b=$('corrB').value.trim().toUpperCase();
    if(mode==='stocks'&&(!b||a===b))$('corrB').value=a==='NVDA'?'IREN':'NVDA';
    if(mode==='fx'&&$('fxA').value===$('fxB').value)$('fxA').value=$('fxB').value==='EUR/USD'?'GBP/USD':'EUR/USD';
    syncFields();compare();
  });
  $('swapAssets').onclick=()=>{
    if(compareMode==='mixed')reversed=!reversed;
    else{
      const prefix=compareMode==='fx'?'fx':'corr',a=$(prefix+'A'),b=$(prefix+'B');
      [a.value,b.value]=[b.value,a.value];
    }
    syncFields();compare();
  };
  const corrText=v=>v==null?'—':Math.abs(v)<.005?'0.00':(v>0?'+':'')+v.toFixed(2);
  function details(result,names){
    const [a,b]=names.map(esc),n=result.first.length;
    const moves=M.timing(result,0);
    const countText=num=>num+(num===1?' move':' moves');
    const rate=num=>(100*num/n).toFixed(1)+'%';
    const max=Math.max(0,Math.min(21,n-10));
    const summary=Math.abs(result.score)<.005?'There was almost no linear relationship.':
      result.score>0?'Above-average returns in one asset tended to coincide with above-average returns in the other.':
      'Above-average returns in one asset tended to coincide with below-average returns in the other.';
    dialog('Correlation details',`<div id="corrStudy">
      <div class="row"><strong>${a} &amp; ${b}</strong><span>${fmt(result.dates[0])} – ${fmt(result.dates.at(-1))} · ${n} matched moves${n<30?" · Small sample":""}</span></div>
      <div class="analysisCards">
        <div>Same session<b>${corrText(result.score)}</b>${M.direction(result.score)}</div>
        <div>Moved together<b>${rate(moves.same)}</b>${countText(moves.same)}</div>
        <div>Moved opposite<b>${rate(moves.opposite)}</b>${countText(moves.opposite)}</div>
        <div>At least one flat<b>${rate(moves.flat)}</b>${countText(moves.flat)}</div>
      </div>
      <p>${summary} Pearson correlation measures how returns vary together, including the size of each move.</p>
      <div class="row analysisHead"><h3>Does one move first?</h3><div class="segments" id="leadSide"><button data-id="a">${a} first</button><button data-id="b">${b} first</button></div></div>
      <div id="lagView"></div>
      <div class="row analysisHead"><h3>Does the relationship last?</h3><div class="segments" id="rollSize">${[10,20,60,120].map(k=>'<button data-id="'+k+'" '+(n<k?'disabled':'')+'>'+k+' moves</button>').join('')}</div></div>
      <div id="rollView"></div>
      <details id="corrMethod"><summary>How to read the numbers</summary><p>We match shared closing dates before calculating percentage returns. A delay of one compares a return with the other asset’s next return. Missing dates and holidays can make a step longer than one day. The selected delay shows the average single-session return of the second asset when the first rose or fell, with counts in parentheses. Flat first moves are excluded from those averages. The stability chart uses consecutive overlapping windows of same-session returns.</p>
      <p>Strength labels use the absolute score. Below 0.30 is weak, 0.30 to under 0.70 moderate, and 0.70 or more strong. Near zero means the score rounds to zero. These are descriptive labels. A dash indicates insufficient variation. Flat moves count in the score.</p></details>
      <small>Closing times can differ. Testing many delays can produce chance patterns. Historical correlation cannot establish cause or guarantee a future move.</small>
    </div>`);
    let side='a',delay=Math.min(1,max),windowSize=n>=20?20:10;
    function drawTiming(){
      segments('leadSide',side);
      if(!max){put('lagView','Choose a longer range for at least 10 matched returns after shifting.');return}
      const [early,late]=side==='a'?[a,b]:[b,a];
      const ordered=side==='a'?result:{first:result.second,second:result.first};
      const stats=Array.from({length:max+1},(_,i)=>M.timing(ordered,i));
      const v=stats[delay];
      const timing=delay?early+' → '+late+' · '+delay+' session'+(delay===1?'':'s')+' later':'Same session';
      const interpretation=v.score==null?'One series has no variation.':Math.abs(v.score)<.1?'Little linear association at this delay.':
        'Higher '+early+' returns were associated with '+(v.score>0?'higher ':'lower ')+late+' returns'+(delay?' later.':' over the same interval.');
      const avg=g=>g.count?pct(g.mean)+' ('+g.count+')':'—';
      $('lagView').innerHTML=`<div class="lagReadout" aria-live="polite"><b>${corrText(v.score)}</b><div><strong>${timing} · ${M.direction(v.score)}</strong><br>${interpretation}</div><span>${v.n} pairs${v.n<30?'<br>Small sample':''}</span></div>
        <div class="lagBars">${stats.map(s=>`<button data-lag="${s.delay}" aria-pressed="${delay===s.delay}" title="${s.delay} sessions · ${corrText(s.score)} · ${s.n} pairs"><span><i style="height:${Math.abs(s.score)*48}%;${s.score>=0?'bottom:50%':'top:50%;background:#7972bf'}"></i></span>${s.score==null?'—':s.delay}</button>`).join('')}</div>
        <div class="row lagCaption"><span>Click a delay in shared sessions · 0 is the same session</span><span>Above zero is positive · Below is negative</span></div>
        <div class="conditional"><strong>${late} average return</strong><span>${early} up <b>${avg(v.up)}</b></span><span>${early} down <b>${avg(v.down)}</b></span></div>`;
    }
    function drawStability(){
      segments('rollSize',String(windowSize));
      const points=M.rolling(result,windowSize);
      const values=points.map(v=>v.score).filter(v=>v!=null);
      if(!values.length){put('rollView','Choose a longer period with more variation for a rolling score.');return}
      const x=i=>points.length===1?350:700*i/(points.length-1);
      const y=v=>46-43*v;
      const path=points.map(({score},i)=>score==null?'':(points[i-1]?.score==null?'M':'L')+x(i)+','+y(score)).join(' ');
      const last=points.at(-1);
      $('rollView').innerHTML=`<div class="row rollNumbers"><span>Latest <b>${corrText(last.score)}</b></span><span>Low <b>${corrText(Math.min(...values))}</b></span><span>High <b>${corrText(Math.max(...values))}</b></span><span>Positive in ${values.filter(v=>v>0).length} of ${values.length} windows</span></div>
      <div class="rollLine"><div>+1<br>0<br>−1</div><svg viewBox="0 0 700 92" preserveAspectRatio="none" role="img" aria-label="Rolling same-session Pearson correlation"><path stroke="#bdcbc6" stroke-dasharray="4 4" d="M0 46H700"/><path d="${path}" fill="none" stroke="#147f69" stroke-width="2"/>${last.score==null?'':'<circle cx="'+x(points.length-1)+'" cy="'+y(last.score)+'" r="3" fill="#147f69"/>'}</svg></div>
      <div class="row lagCaption"><span>${fmt(points[0].date)}</span><span id="rollLabel">Rolling ${windowSize}-move correlation</span><span>${fmt(last.date)}</span></div>`;
      const line=$('rollView').querySelector('svg'),label=$('rollLabel'),initial=label.textContent;
      line.onmousemove=e=>{
        const rect=line.getBoundingClientRect();
        const i=Math.max(0,Math.min(points.length-1,Math.round((points.length-1)*(e.clientX-rect.left)/rect.width)));
        label.textContent=fmt(points[i].date)+' · '+corrText(points[i].score);
        let marker=line.querySelector('.pointer');
        if(!marker){
          marker=document.createElementNS('http://www.w3.org/2000/svg','path');
          marker.setAttribute('class','pointer');marker.setAttribute('stroke','#153e37');
          line.append(marker);
        }
        marker.setAttribute('d','M'+x(i)+' 0v92');
      };
      line.onmouseleave=()=>{label.textContent=initial;line.querySelector('.pointer')?.remove()};
    }
    $('lagView').onclick=e=>{
      const button=e.target.closest('[data-lag]');if(!button)return;
      delay=Number(button.dataset.lag);drawTiming();
      $('lagView').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
    bind('leadSide',v=>{side=v;drawTiming()});
    bind('rollSize',v=>{windowSize=+v;drawStability()});
    drawTiming();drawStability();
  }
  function drawPair(){
    const el=$('corrPlot');
    if(!el.clientWidth)return;
    const ctx=context(el);if(!pair)return;
    const vals=pair.series.flat();
    const {x,y}=axis(ctx,pair.dates.map(d=>({d})),Math.min(...vals),Math.max(...vals),el.clientHeight-26,v=>(100*v).toFixed(1)+'%');
    pair.series.forEach((row,i)=>curve(ctx,row,x,y,i?blue:up));
  }
  $('compareStocks').onsubmit=e=>{e.preventDefault();compare()};
  bind('corrRange',v=>{comparisonRange=v;compare()});
  new ResizeObserver(redraw).observe(canvas);
  new ResizeObserver(drawPair).observe($('corrPlot'));
  if(data)changed(data);
  return {open,changed};
})();
