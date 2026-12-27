'use strict';
// Local, event-driven explanations. No click history, screen recording or network calls.
window.reboundGuide=(()=>{
  const cards=[...document.querySelectorAll('.metrics>div')];
  const enabled=()=>state.guide!==false;
  const on=(title,body)=>{
    if(!enabled())return;
    const modal=$('modal').open;
    const destination=modal?'dialogText':'explanation';
    put(modal?'dialogTopic':'topic',title);put(destination,body);
    $(destination).scrollTop=0;
    if(modal)show('dialogGuide',true);
  };
  function start(){
    const active=enabled();
    document.body.classList.toggle('guided',active);
    show('lesson',active);show('dialogGuide',false);
    $('teach').setAttribute('aria-pressed',active);
    put('teachState',active?'Guide on':'Guide off');
    for(const el of cards){el.tabIndex=active?0:-1;if(active)el.setAttribute('role','button');else el.removeAttribute('role')}
  }
  function loaded(){
    start();
    if(!$('marketWorkspace').hidden)return on('Explore the chart','Choose a stock, then hover to read each candle. Change the candle length at the top and the visible date range at the bottom. Open Strategy to test your idea.');
    if(!$('newsWorkspace').hidden)return on('Saved stock news','Company news requires a headline match. Related shows stories tagged with a saved ticker. Open Market for unfiltered FinancialJuice headlines.');
    if(!$('correlationWorkspace').hidden)return on('Compare returns','Select two stocks, a stock and a currency, or two currencies. Swap sides to reverse the averages. The score measures how closely the returns moved together.');
    if(p.mode==='custom')return on('Custom strategy','Click Edit conditions to change the checklist. Click a trade to see which rules matched. Save a copy to keep a separate version.');
    if(Engine.isSwing(p))return on(Engine.names[p.preset],'Change the indicator windows or the maximum hold to rerun this test. Per trade sets the money allocated. Compare tests other rules on these dates.');
    if(data)on('Explore '+data.symbol,'Expand Buy rules, click a result or open Trades. Try Price range and % drop to compare a fixed price with a changing threshold.');
  }
  function toggle(){
    state.guide=!enabled();loaded();persist();
  }
  $('teach').onclick=toggle;$('hideLesson').onclick=toggle;
  const popup={
    'Compare swing strategies':'Compare account returns and peak losses together. The top table changes the whole strategy. The lower one only changes the maximum hold. Use loads the row into the editor without overwriting saved copies.',
    'Stock statistics':'A 20-day average is the mean of the latest 20 daily prices. A return compares the latest price with an older close. These figures use daily data regardless of your chart interval.',
    'Strategy statistics':'Profit factor above 1 means closed trades earned more than they lost in total. A dash means there were no losses to divide by. Check how many trades the test included.',
    'Beat the Market':'The summary covers all test sessions. Choose a date to inspect trades on that day. Save settings keeps your changes in this strategy. Your daily rules stay separate.',
    'Choose a stock':'Type a US ticker to load up to five years from Yahoo Finance. Click a row to test it with your rules, or star several to keep in My stocks. A dash means the test could not run.',
    'My stocks':'Stars pin stocks to the top of My stocks. Removing a star keeps any downloaded or imported prices.',
    'Recommended stocks':'Buys count simulated entries, including open positions. Zero means your rules never triggered. Try % drop when comparing stocks at different prices.',
    'Save strategy':'Give these rules a name to keep a copy on this Mac. A relative period like 1Y moves as prices are refreshed.',
    'Correlation details':'Choose an earlier asset and a delay. Each step is one interval between shared closing dates. Compare the score with the same-session result and check whether it held up across different windows.',
    'Saved strategies':'Expand My strategies to reveal your saved tests. Intraday examples contains Beat the Market and the QQQ study.',
    'Rebound filters':'These optional rules narrow down entries. Change one at a time and compare the number of trades with the original before applying.',
    'Test period':'Choose a start and end date. The simulation starts fresh, so it must build up any required price history inside those dates.',
    'Days after entry':'Each column checks the share price on a different trading day, starting with day 1 at entry. These choices leave your sell rules alone.',
    'Import daily prices':'Use one row per completed trading session. Add High and Low to use the quiet-day filters.',
    'How Rebound works':'This reference explains the assumptions behind each simulation. Close it and click a control for a shorter example.'
  };
  function opened(title){on(title,popup[title]||'The guide explains settings as you select them.')}
  function drop(){
    const n=p.lookback;
    const high=bars.length>n?Math.max(...bars.slice(-n-1,-1).map(b=>b.c)):null;
    const cutoff=r?.levels.at(-1);
    const example=high&&cutoff!=null?'For the last session, the prior '+n+' closes peaked at '+price(high)+', so '+price(cutoff)+' or less qualifies.':'A 20% drop from $50 means $40 or less.';
    on('% drop','Wait for at least a '+p.drop+'% fall from the highest close of the preceding '+n+' trading days. '+example+' The cutoff changes daily.'+(p.unit==='%'?' Your sell target is '+p.gain+'%.':''));
  }
  function rule(k){
    if(!data)return;
    if(!r&&$('warning').textContent)return on('Check this rule',$('warning').textContent);
    const t=r?.trades[0],example=t?.entryPrice||100;
    switch(k){
      case 'risk':case 'sizeMode':case 'percent':case 'amount':return on('Money per trade','The first entry can spend '+usd(Engine.allocation(p,p.cash))+'. Fixed dollars stay the same unless cash runs short. A percentage follows your current balance. Unused cash stays in the account. This amount is not a maximum loss.');
      case 'trend':return on('Trend filter','Buy only when the stock closes above its '+p.trend+'-day simple average. A longer average reacts more slowly to changes.');
      case 'rsiDays':case 'oversold':return on('RSI pullback','RSI compares recent gains and losses on a 0–100 scale. A low reading means recent weakness. Rebound waits for a reading below '+p.oversold+' while price remains above the trend average.');
      case 'recovery':return on('Recovery exit','A close above the '+p.recovery+'-day simple average triggers a sale at the next open. That can happen even when the trade is losing.');
      case 'channel':return on('Channel breakout','The close must beat the highest intraday high of the preceding '+p.channel+' sessions. Today is excluded from that high.');
      case 'trail':return on('Channel exit','A close below the lowest low of the previous '+p.trail+' trading days triggers a sale at the next open.');
      case 'fast':case 'slow':return on('Moving average cross','The fast average must move from at or below the slow average to above it. It needs a fresh crossing for another entry.');
      case 'targetOn':return on('Take profit','When enabled, a target close signals a sale for the following open. When off, the other selected exits and time limit still apply.');
      case 'signalExit':return on('Indicator exit',p.mode==='rsi'?'Sell after a close above the recovery average.':p.mode==='channel'?'Sell after a close breaks below the prior low channel.':'Sell after the fast average falls back to or below the slow average.');
      case 'range':case 'low':case 'high':
        return on('Price range','Wait for '+p.symbol+' to close between '+price(p.low)+' and '+price(p.high)+' for '+p.days+' trading day'+(p.days===1?'':'s')+' in a row. The range stays fixed. A brief dip during the day is not enough.'+(p.prior?' The earlier range also has to match.':''));
      case 'drop':case 'lookback':return drop();
      case 'days':return on('Consecutive days',p.days+' qualifying close'+(p.days===1?' is':'s in a row are')+' required. One miss resets the count. Weekends don’t break a streak. Five sessions are about a week.');
      case 'prior':case 'from':case 'to':case 'streak':case 'window':
        return on('Earlier range',p.prior?'Before the buy streak, '+p.symbol+' needs '+p.streak+' consecutive closes between '+price(p.from)+' and '+price(p.to)+' within the preceding '+p.window+' trading days. This checks where the stock traded before the dip.':'Off means there’s no requirement for where the stock traded before the buy streak. Turn this on to test a fall from a specific earlier range.');
      case 'gain':case '%':return on('Percentage target','The target depends on the purchase price. At '+price(example)+', a '+p.gain+'% gain means '+price(example*(1+p.gain/100))+'. A close at or above the target triggers a sale at the next open, which can differ.');
      case 'price':case '$':return on('Dollar target','A close at or above '+price(p.price)+' triggers a sale at the next open. The target stays the same for every entry. The actual sale can be higher or lower.');
      case 'limit':return on('Max hold','Day 1 is the purchase day. If still holding at the close of trading day '+p.limit+', Rebound sells at the next open. A time-limit sale can still be profitable.');
      case 'loss':case 'stop':return on('Stop loss',p.stop?'A close at least '+p.loss+'% below entry triggers a sale at the next open. From '+price(example)+' that threshold is '+price(example*(1-p.loss/100))+'. A gap overnight can make the loss bigger.':'Off means a falling price alone won’t trigger a sale. Other exits and the '+p.limit+'-day time limit still apply.');
      case 'cash':return on('Starting cash','The test starts with '+usd(p.cash)+'. Per trade sets the amount to invest. Only that part of the account is exposed to price changes.');
      case 'cost':return on('Cost per order','At '+p.cost+'%, a $1,000 order costs '+usd(10*p.cost)+'. Costs apply separately when buying and selling. Frequent trading can make small fees add up.');
      case 'settings':return on('Test settings','Change the starting balance and cost per order here. The same assumptions apply to the buy-and-hold comparison.');
      case 'preset':return on('Example strategies','Click a minus to remove an example from the dropdown. Restore it under Removed examples. Saved copies stay in Strategy → Saved.');
      case 'reset':return on('Reset rules','This restores the example rules while keeping your ticker, funding and dates. Saved copies are unchanged.');
      case 'pattern':return on('Quiet setup day','NR4 checks for the narrowest high-to-low range in four days. NR7 uses seven. Triangle means the day’s high and low fit inside both previous ranges. A quiet day alone says nothing about direction.');
      case 'strength':case 'factor':case 'deadline':return on('Wait for strength','The setup now has a deadline if enabled. With a $100 reference and a typical 2% move, 1× puts the band at $102. A close must beat the band and the setup close before buying at the next open.');
      case 'clearFilter':return on('Original rules','Apply to remove the extra conditions. The buy range or percentage drop and the sell rules stay in place.');
      case 'comparison':return on('Without filters','This reruns your dates and sell rules with both rebound filters off. Compare the returns, drawdowns and trade counts. One lucky trade can dominate a small sample.');
      case 'account':return on('Account value','Green tracks your simulated balance, including any open position. Flat stretches usually mean cash. The dashed line shows the same starting money invested in '+p.symbol+' throughout.');
      case 'chart':return on('Share price','The line shows closing prices. Green triangles mark purchases and orange triangles mark sales at opening prices. Click a marker for the trade. A dashed gold line marks a target when enabled.');
      case 'after':return on('After entry','Would the stock have gone up if you kept holding? Each row checks the close on a later trading day, even if you sold earlier. Click a day to see how much the best and worst cases mattered.');
      case 'refresh':return on('Refresh history','This checks Yahoo Finance for updated daily prices. New data can move the dates of a 1Y or 2Y test.');
      case 'period':return on('Test dates','You’re testing '+bars.length+' trading sessions from '+fmt(bars[0].d)+' to '+fmt(bars.at(-1).d)+'. The test starts in cash. Try another period to see whether the pattern repeats.');
      case 'export':return on('Export CSV','This saves a table of simulated trades, including prices, dates, outcomes and follow-up returns. It does not place orders.');
      case 'trades':return on('Trades','Each row represents one simulated purchase. Click it to inspect the signal and exit. A target hit and a profitable trade are different things.');
      case 'note':return on('Simulation assumptions','Rules are checked at each close. Trades fill at the following open. Dividends, taxes and interest are excluded. The prices are historical and the trades are simulated.');
      case 'empty':return on('No entries','No purchase qualified in this period. Try a longer test or relax one rule at a time. A last-day buy signal still needs another opening price.');
      case 'pending':return on('Still waiting','The test ended before a signal could fill or a setup could complete. Rebound doesn’t invent a future price.');
    }
  }
  function metric(i){
    if(!r)return;
    const hits=r.trades.filter(t=>t.reason==='Target').length;
    if(i===0)return on('Strategy return',usd(p.cash)+' became '+usd(r.equity.at(-1))+' over this whole test, a change of '+pct(r.ret)+'. It includes open positions valued at the last close. It’s the total for this period.');
    if(i===1)return on('Buy & hold','Investing '+usd(r.initial)+' in '+data.symbol+' at the first open and selling at the last close would have returned '+pct(r.benchmark)+'. Your rules returned '+pct(r.ret)+' over those same dates.');
    if(i===2)return on('Win rate',r.closed?r.wins+' of '+r.closed+' completed trades made money. '+(p.targetOn===false?'':hits+' reached the target. ')+'Small wins can be outweighed by one big loss, so check total return too.':'No trade has closed yet. Open positions do not count toward the win rate.');
    let peak=p.cash,peakDay=-1,from=-1,to=-1,low=0;
    r.equity.forEach((v,j)=>{if(v>peak){peak=v;peakDay=j}if(v/peak-1<low){low=v/peak-1;from=peakDay;to=j}});
    return on('Max drawdown',to<0?'The account never fell below its previous peak at a daily close. Intraday drops can still occur.':'The biggest slide was '+pct(low)+', from '+usd(from<0?p.cash:r.equity[from])+(from<0?' at the start':' on '+fmt(bars[from].d))+' to '+usd(r.equity[to])+' on '+fmt(bars[to].d)+'. It measures the account’s decline from a peak.');
  }
  function explainTrade(i,col){
    const t=r?.trades[i];if(!t)return;
    if(chartMode==='after'&&col>=1&&col<=3){
      const s=r.stats[col-1],v=s.returns[i];
      return on('Day '+s.days,v===null?'The test ended before this observation was complete. It is excluded from averages.':'From the '+price(t.entryPrice)+' entry to the '+price(bars[t.entry+s.days-1].c)+' close on '+fmt(bars[t.entry+s.days-1].d)+', the stock changed '+pct(v)+'. The trade itself returned '+pct(t.ret)+'.');
    }
    const why={Trailing:'The close fell through the trailing stop.',Rules:'Your sell conditions matched at the previous close.',Recovery:'The close exceeded the recovery average.',Channel:'The close broke the previous low channel.',Crossover:'The fast average fell to or below the slow one.',Open:'Still held at the end. The last close is used to estimate its value.',Target:'The close reached the target of '+(t.target==null?'—':price(t.target))+'. The next opening price set the sale.',Stop:'The closing loss triggered the stop. The next opening price set the sale.','Time limit':'The maximum holding period ran out. The sale happened at the following open.'};
    on(fmt(bars[t.entry].d)+' trade','Allocated '+usd(t.spent)+' at '+price(t.entryPrice)+'. '+why[t.reason]+' '+(t.reason==='Open'?'Change so far':'Trade return')+' '+pct(t.ret)+'.');
  }
  function study(i,col){
    const s=r?.stats?.[i];if(!s)return;
    if(col===2)return on('All starts','This stock rose over '+s.days+' sessions from '+s.marketUp+' of '+s.marketCount+' possible starting opens. Compare that with the percentage after your entries. The periods can overlap.');
    if(col===3)return on('Median','Sort the results from lowest to highest and take the middle one, averaging the two middle results if needed. One extreme result affects this less than the average.');
    if(col===4)return on('Average','Add each complete price change and divide by the count. Each entry gets equal weight. This is separate from the compounded account return.');
    if(col===5||col===6)return on(col===5?'Worst case':'Best case','This is the '+(col===5?'lowest':'highest')+' share price return by day '+s.days+' in the sample. The strip below shows how the average changes when one extreme is left out.');
    on('Day '+s.days,s.count?s.up+' of '+s.count+' eligible entries were higher by the close of day '+s.days+'. The entry counts as day 1. The comparison below drops the single best or worst result to show how much it changed the average.':'No entry in these dates has enough follow-up. Try a shorter period or a longer history.');
  }
  function respond(e){
    if(!enabled()||!data)return;
    const path=e.composedPath().filter(n=>n instanceof Element);
    const find=sel=>path.find(n=>n.matches(sel));
    if(find('#teach,#hideLesson,.lesson,#builder'))return;
    if(find('#createStrategy,#editStrategy,#newFromLibrary,#buySummary,#sellSummary'))return;
    if(find('#trailing,#trailPct'))return on('Trailing stop','The reference price is the highest close since entry or the initial price, whichever is higher. A closing drop of your chosen percentage triggers an exit at the next open.');
    if(find('#newsWorkspace'))return on('News',!$('marketNews').hidden?'FinancialJuice shows market-wide headlines. Choose My stocks to return to your watchlist.':'Click a saved symbol to filter the feed. Company news matches headline text. Related shows other stories tagged with the ticker.');
    if(find('#presetMenu'))return rule('preset');
    if(find('#corrDetails,.correlationDetails'))return opened('Correlation details');
    if(find('#views'))return loaded();
    if(find('#correlationWorkspace')&&!$('fxB').hidden)return on('Compare currencies','The first currency in a rising pair gained against the second. DXY measures the US dollar against a basket. A score near +1 means the returns tended to move together, near −1 means opposite moves, and near zero means little linear relationship.');
    if(find('#toggleTrades'))return rule('trades');
    if(find('#buyFold summary,#sellFold summary'))return on('Strategy rules','Expand a section to inspect or edit the rules. The chart updates as you make changes.');
    if(find('#correlationWorkspace'))return on('Return correlation','Swap sides to see how the second asset did when the first rose or fell. The score uses percentage changes between matching closes. The lines show cumulative gains and losses.');
    if(find('#marketWorkspace')&&!$('modal').open){
      if(find('#intervals'))return on('Candle length','5m groups five minutes into each candle. 1D, 1W and 1M mean one trading day, week or month per candle. Times use New York hours.');
      if(find('#spans'))return on('Visible history','This sets how much history fits on screen. 1D shows one session in five-minute candles. 3M shows three months of daily candles. Your strategy dates stay separate.');
      if(find('#maBox'))return on('Moving average','The purple line averages the closing prices of the last N bars. With 20 bars on a daily chart, each point averages 20 trading days. A dash means the chart needs more history.');
      if(find('#volumeToggle'))return on('Volume','Each column shows shares traded during that candle. Taller bars mean more shares changed hands. The color follows the price direction.');
      if(find('#quickStats,.headline,#asOf,#quoteRefresh'))return on('Latest session','The change compares the last price with the previous daily close. Refresh checks for a newer quote. Check the date at the bottom, especially when offline.');
      if(find('#scaling'))return on('Chart zoom','Zoom in for larger candles or out for more history. Reset returns to the latest date. You can also drag sideways and scroll to zoom.');
      return on('Reading prices','O, H, L and C are open, high, low and close. A green candle closed at or above its open. The thin wick spans the high and low. Line connects closing prices.');
    }
    if(find('#holdChoices'))return on('Maximum hold','1 and 2 weeks use 5 and 10 trading sessions. 1 and 2 months use 21 and 42. The first day is entry day. Another exit may sell earlier.');
    if(find('#sizingHint'))return rule('settings');
    if(find('#swingSummary'))return on('Entry rules',$('swingSummary').textContent);
    if(find('#beat')){
      const key=find('input,select,button')?.id;
      const notes={
        bmSymbol:'Load a US ticker to try the same intraday rules. SPY is the original example. This does not change the daily test.',
        bmdays:'Each band uses price moves at the same time of day over this many previous sessions. A longer lookback leaves fewer sessions to trade.',
        bmwidth:'A wider band needs a larger move to trigger a trade. At 1× the distance is the average absolute move from the open.',
        bmbudget:'Set a dollar ceiling for each position. Zero keeps the original sizing. Whole shares are rounded down at the entry price, with commissions charged separately.',
        bmcash:'The starting balance determines whole shares based on each day’s opening price. Too little cash can produce zero shares.',
        bmfee:'Fees and slippage are charged per share at both entry and exit. At $0.0045 per side a 100-share round trip costs $0.90.',
        bmside:'Long trades gain when prices rise. Short trades gain when they fall. Both directions are simulated.',
        bmstop:'Band + VWAP exits when momentum fades past either the current boundary or the volume-weighted average price. Checks happen every half hour.',
        bmsize:'Fixed uses about one account value. Risk targeting can borrow up to 4× total exposure, magnifying losses as well as gains.',
        bmDay:'Only the chart and trade list change with this date. All times are New York time.',
        bmSave:'Save settings updates this built-in strategy separately from daily rules. Restore SPY defaults resets the preview until saved.'
      };
      return on('Beat the Market',notes[key]||popup['Beat the Market']);
    }
    if(find('#avgBar,#avgLine')){
      const v=$('avgMode').value;
      return on('Average price',v==='off'?'Pick a number of trading days or Full period to show the purple line.':v==='period'?'The dashed purple line averages all closing prices in the selected dates. It includes later prices, so use it only for hindsight. It does not affect trades.':'Each purple point averages the last '+v+' closing prices including that day. Earlier history can fill the first window. Hover to compare a close with its average. This line does not change your trades.');
    }
    const field=find('[data-field]'),label=find('label[for]'),input=find('input,select');
    if(field||label||input){
      if(input?.matches('.horizon'))return opened('Days after entry');
      if(input?.matches('#query,#csvName,#label,#start,#end'))return opened($('dialogTitle').textContent);
      return rule(field?.dataset.field||label?.htmlFor||input?.id);
    }
    if(e.type!=='click')return;
    const card=find('.metrics>div');
    if(card)return metric(cards.indexOf(card));
    const b=find('button');
    const col=find('td,th')?.cellIndex;
    const tr=find('[data-index],[data-trade]');
    if(tr)return explainTrade(Number(tr.dataset.index??tr.dataset.trade),col);
    if(find('#study'))return study(Number(find('[data-row]')?.dataset.row??studyIndex),col);
    if(find('#chartMode'))return rule(b?.dataset.id==='price'?'chart':b?.dataset.id);
    if(find('#period')){if(!$('modal').open)rule('period');return}
    if(b?.dataset.id)return rule(b.dataset.id);
    if(find('#plot,#legend'))return rule('chart');
    if(find('#dates,#source'))return rule('period');
    if(find('#name'))return on('Stock symbol','Click the ticker to load another company while keeping your rules. A fixed dollar range may need adjusting.');
    if(find('#range,.pair,.sentence'))return rule(find('#priorDetails')?'prior':find('#dropFields')?'drop':'range');
    if(find('#dropFields'))return rule('drop');
    if(find('#logTable,#sample,#count,.log h2,#nextRows'))return rule('trades');
    if(find('#preview'))return on('Compare results','The original row removes both filters. The filtered row uses the choices above. Fewer trades can make results depend on a single winner.');
    if(find('#stockTabs')&&b?.dataset.id)return opened(b.dataset.id==='mine'?'My stocks':'Recommended stocks');
    if(b?.id==='close'&&$('strategyWorkspace').hidden)return loaded();
    if(b?.id==='close')return on('Back to your test','Click another rule, result or trade for an explanation. Closing a settings window discards unapplied changes.');
    if(find('#filterForm')&&b?.type==='submit')return on('Apply filters','This reruns the same dates with your selected filters. Look at the trade count to see how much evidence remains.');
    if(b?.dataset.del!=null)return on('Remove a saved copy','Click Remove? to delete this saved copy. The active test and its prices are separate.');
    rule(b?.id||find('#note,#empty,#pending,#comparison')?.id);
  }
  for(const event of ['click','input','change','focusin'])document.addEventListener(event,respond);
  for(const el of cards)el.onkeydown=e=>{if(enabled()&&['Enter',' '].includes(e.key)){e.preventDefault();el.click()}};
  return {start,loaded,opened};
})();
window.reboundGuide.start();
if(data)window.reboundGuide.loaded();
