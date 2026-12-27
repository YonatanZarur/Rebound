'use strict';
const News=(()=>{
  // Avoid matching a lone generic word from legal names such as The Coca-Cola Company.
  const clean=s=>s.toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
  const brands=new Map(Object.entries({
    AMZN:['Amazon'],JPM:['JPMorgan','JP Morgan'],COIN:['Coinbase'],META:['Meta Platforms'],
    KO:['Coca Cola'],GOOG:['Alphabet','Google'],GOOGL:['Alphabet','Google'],
    'BRK-B':['Berkshire Hathaway'],PLTR:['Palantir'],AVGO:['Broadcom'],NFLX:['Netflix'],
    TSM:['TSMC','Taiwan Semiconductor'],MSTR:['MicroStrategy'],HOOD:['Robinhood'],
    AMD:['Advanced Micro Devices'],SPY:['SPDR S P 500 ETF'],QQQ:['Invesco QQQ']
  }));
  const ambiguous=new Set(['ALL','IT','ON','FOR','ARE','HAS','NOW','REAL','GOOD','CASH','OPEN','COIN','ARM','AI','GOLD','SPY','NET','RUN','BUY','LOW','FAST','COST','CAT','BEST','LIFE','BIG','TEAM','SHOP','KEY','TRUE','CAN','UP','FIVE','TWO','ONE','YOU','ANY','NEW','DAY','MAY','TOP','WELL','LOVE','PATH','MAIN','RISK','LIGHT','PLAY','SNOW']);
  function termsFor(symbol,name){
    const base=clean(name||'').replace(/^THE /,'').replace(/(?: (?:INC|CORPORATION|CORP|PLC|CO|COMPANY|LTD|LIMITED|HOLDINGS|LLC|COM|CLASS [AB]))+$/,'');
    const terms=(brands.get(symbol)||[]).map(clean);
    if(base.length>=4&&base!==clean(symbol)&&!ambiguous.has(base)&&base!=='STRATEGY')terms.push(base);
    return terms;
  }
  function classify(items,symbol,name,now=Date.now()){
    const terms=termsFor(symbol,name);
    return items.flatMap(n=>{
      if(!n||typeof n.title!=='string'||!n.title.trim()||!Number.isFinite(n.providerPublishTime)||
          typeof n.link!=='string'||!/^https:\/\/finance\.yahoo\.com\/[^/\s]/.test(n.link))return [];
      const time=n.providerPublishTime*1000;
      if(time>now+60000||now-time>30*86400000)return [];
      const tagged=Array.isArray(n.relatedTickers)&&n.relatedTickers.includes(symbol);
      const title=' '+clean(n.title)+' ';
      const explicit=n.title.toUpperCase().split(/[^A-Z0-9.$-]+/).some(w=>w.replace(/\.$/,'')==='$'+symbol)||
        n.title.includes('('+symbol+')')||['NASDAQ','NYSE','AMEX'].some(x=>n.title.replace(/\s/g,'').includes(x+':'+symbol+')'));
      const ticker=symbol.length>=3&&!ambiguous.has(symbol)&&title.includes(' '+clean(symbol)+' ')&&
        (tagged||n.title.split(/[^A-Za-z0-9.-]+/).includes(symbol));
      const direct=explicit||ticker||terms.some(t=>title.includes(' '+t+' '));
      if(!tagged&&!direct)return [];
      return [{title:n.title,url:n.link,source:n.publisher||'Yahoo Finance',time,symbol,direct}];
    });
  }
  function groupStories(rows){
    const unique=new Map();
    for(const r of rows){
      const key=r.url.split(/[?#]/)[0];
      if(!unique.has(key))unique.set(key,{...r,directSymbols:new Set(),relatedSymbols:new Set()});
      const story=unique.get(key);
      (r.direct?story.directSymbols:story.relatedSymbols).add(r.symbol);
    }
    const groups={direct:[],related:[]};
    for(const story of [...unique.values()].sort((a,b)=>b.time-a.time)){
      const direct=story.directSymbols.size>0;
      const symbols=[...(direct?story.directSymbols:story.relatedSymbols)];
      groups[direct?'direct':'related'].push({...story,symbols,direct});
    }
    return groups;
  }
  if(typeof document==='undefined')return {classify,groupStories};
  let scope='direct',filter='',active=false,market=false,generation=0,timer,last=0,busy=false;
  const cache=new Map();
  const saved=()=>(state.favorites||[]).filter(s=>!s.endsWith('-CSV'));
  const stamp=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  const currentName=s=>state.recent.find(d=>d.symbol===s)?.name||cache.get(s)?.name||'';
  function render(){
    if(!active||market)return;
    const symbols=saved();
    if(!symbols.includes(filter))filter='';
    const groups=groupStories(symbols.filter(s=>!filter||s===filter).flatMap(s=>cache.get(s)?.rows||[]));
    const rail=$('newsSymbols');
    const offset=rail.scrollTop;
    rail.innerHTML=(symbols.length?['',...symbols]:[]).map(s=>{
      const count=s?groupStories(cache.get(s)?.rows||[])[scope].length:symbols.length;
      return `<button data-watch="${esc(s)}" aria-pressed="${s===filter}"><span>${esc(s||'All saved stocks')}<small>${esc(currentName(s))}</small></span><b>${s?count:'★'}</b></button>`;
    }).join('')||'<p>No stocks saved yet.</p>';
    rail.scrollTop=offset;
    for(const b of $('newsFilters').children){
      const k=b.dataset.scope;b.classList.toggle('active',scope===k);
      b.setAttribute('aria-pressed',String(scope===k));
      b.textContent=(k==='direct'?'Company news':'Related')+' · '+groups[k].length;
    }
    const target=filter||'your saved stocks';
    put('newsHint',scope==='direct'?(filter?'Headlines mentioning '+filter+' by name or ticker.':'Headlines mentioning a saved company by name or ticker.'):'Yahoo Finance tagged '+target+' in these stories. The connection may be indirect.');
    const stories=groups[scope];
    const failed=symbols.filter(s=>cache.get(s)?.failed);
    const problem=filter?failed.includes(filter):failed.length===symbols.length;
    const empty=!symbols.length?'Save a stock to see its news. Local CSVs stay private.':busy?'Checking headlines…':
      problem?'Headlines unavailable. Try Refresh.':scope==='direct'?'No recent headlines naming '+target+'.'+(groups.related.length?' Check Related for tagged coverage.':''):
      'No additional tagged stories for '+target+'.';
    $('newsList').innerHTML=stories.map((r,i)=>`<button class="story" data-story="${i}"><span>${r.symbols.map(s=>'<b>'+esc(s)+'</b>').join('')} ${esc(r.source)} · ${new Date(r.time).toLocaleDateString([],{month:'short',day:'numeric'})} · ${stamp(r.time)}</span>${esc(r.title)}</button>`).join('')||
      '<p>'+esc(empty)+'</p>'+(!symbols.length?'<button class="secondary" id="startWatch">Choose stocks</button>':'');
    $('newsList').onclick=e=>{
      if(e.target.id==='startWatch')return stockPicker();
      const b=e.target.closest('[data-story]');if(b)article(stories[+b.dataset.story].url);
    };
    put('newsStatus',!symbols.length?'No stocks followed':busy?'Checking headlines…':failed.length?'Refresh failed for '+failed.join(', ')+' · Showing available stories':last?'Checked '+stamp(last)+' · Every 5 min':'');
    $('newsRefresh').disabled=busy;
  }
  function article(url){native('article',{url}).catch(()=>toast('Unable to open article'))}
  async function refresh(){
    if(!active||document.hidden)return;
    if(market){widget();return}
    const id=++generation,queue=saved();
    busy=queue.length>0;render();
    async function worker(){
      while(queue.length&&id===generation){
        const symbol=queue.shift();
        try{
          const result=JSON.parse(await native('news',{symbol}));
          if(!Array.isArray(result.news))throw Error();
          let name=currentName(symbol);
          if(!name)try{name=parse(await native('read',{symbol}),symbol).name}catch{}
          if(id===generation)cache.set(symbol,{name,rows:classify(result.news,symbol,name)});
        }catch{if(id===generation)cache.set(symbol,{...cache.get(symbol),failed:true})}
      }
    }
    await Promise.all([worker(),worker(),worker()]);
    if(id===generation){last=Date.now();busy=false;render()}
  }
  function widget(){
    const box=$('fj'),frame=document.createElement('iframe');
    frame.title='FinancialJuice headlines';frame.setAttribute('sandbox','allow-scripts allow-same-origin');
    frame.referrerPolicy='no-referrer';
    frame.src='https://feed.financialjuice.com/widgets/headlines.aspx?'+new URLSearchParams({wtype:'NEWS',mode:'Light',container:'financialjuice-news-widget-container',width:box.clientWidth+'px',height:box.clientHeight+'px',backC:'ffffff',fontC:'172b29',affurl:''});
    box.replaceChildren(frame);
  }
  function sync(){
    if(!data)return;
    const followed=new Set(saved()),on=followed.has(data.symbol);
    for(const s of cache.keys())if(!followed.has(s))cache.delete(s);
    show('saveTicker',!data.symbol.endsWith('-CSV'));
    put('saveTicker',on?'★':'☆');
    $('saveTicker').title=on?'Remove from saved stocks':'Save stock for news';
    $('saveTicker').setAttribute('aria-pressed',String(on));
    if(!followed.has(filter))filter='';
    if(active&&!market)refresh();
  }
  function setMode(next){
    market=next==='market';generation++;busy=false;
    show('watchNews',!market);show('marketNews',market);
    for(const b of $('newsMode').children){
      b.classList.toggle('active',b.dataset.mode===next);
      b.setAttribute('aria-pressed',String(b.dataset.mode===next));
    }
    $('newsRefresh').disabled=false;
    if(!market){
      $('fj').replaceChildren();
      scope='direct';$('newsList').scrollTop=0;
    }else put('newsStatus','All markets · FinancialJuice');
    refresh();
  }
  function page(next){
    clearInterval(timer);generation++;busy=false;active=next==='news';
    if(!active){$('fj').replaceChildren();return}
    setMode('watch');
    timer=setInterval(()=>{if(!busy)refresh()},300000);
  }
  document.addEventListener('visibilitychange',()=>{if(active&&!document.hidden&&!busy&&(market||Date.now()-last>=300000))refresh()});
  $('saveTicker').onclick=()=>{
    const s=data.symbol,all=state.favorites||[];
    state.favorites=all.includes(s)?all.filter(t=>t!==s):[s,...all];persist();sync();
    toast(saved().includes(s)?s+' saved to News':s+' removed from News');
  };
  $('newsManage').onclick=()=>stockPicker(saved().length?'saved':'recommended');
  $('newsMode').onclick=e=>{if(e.target.dataset.mode)setMode(e.target.dataset.mode)};
  $('newsFilters').onclick=e=>{if(e.target.dataset.scope){scope=e.target.dataset.scope;render();$('newsList').scrollTop=0}};
  $('newsSymbols').onclick=e=>{const b=e.target.closest('[data-watch]');if(b){filter=b.dataset.watch;render();$('newsList').scrollTop=0}};
  $('newsRefresh').onclick=refresh;
  $('fjOpen').onclick=()=>article('https://www.financialjuice.com/');
  return {sync,page};
})();
if(typeof module!=='undefined')module.exports=News;
