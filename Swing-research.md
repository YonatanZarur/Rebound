# Rebound 1.9 • Swing trading study

## How to try it

Choose a stock. Open **Strategy → Compare swing strategies**. The upper table uses the same stock, date range, starting balance, costs and position sizing for each preset. Click **Use** to load a row. The lower table changes only the maximum hold for the rules currently in the editor.

**Per trade** lets you use all cash, a fixed dollar budget, or a percentage of cash available at each entry. Click the line under it to change starting cash or cost per order. A $1,000 budget in a $10,000 account buys up to $1,000 including the buy cost, leaving $9,000 idle. If less cash is available at a later entry, the test uses only what remains. Trade returns divide profit by the amount allocated. Account returns include idle cash. The daily buy-and-hold benchmark uses the same initial allocation.

Choose **1 wk, 2 wk, 1 mo, 2 mo** for 5, 10, 21 or 42 trading sessions or type a custom day count. The entry session counts as day one. Signals use closes and orders fill at the next available open. Earlier exits can shorten a hold. For a pure holding-period test, turn off the indicator exit, take profit and stop loss. To see price changes even after selling, open **After entry**. Use **Save strategy** to keep your changes.

Beat the Market has a separate **Cap $** field. Zero keeps its original sizing. A positive cap limits the dollar value of each position at its fill price before commissions. It uses whole shares and skips a signal when the budget cannot buy one share. Its benchmark remains the full price return of the underlying.

## Why these three presets

| Preset | Default entry at close | First applicable exit signal |
|---|---|---|
| RSI pullback | Wilder’s 2-day RSI below 10 with price above the 200-day simple moving average | Close above 5-day average, 6% stop or 10 sessions |
| Channel breakout | Close above the highest high of the previous 20 sessions and above the 50-day average | Close below prior 10-session low, 8% stop or 21 sessions |
| Moving average cross | 10-day average moves from at or below to above the 50-day average | Fast average falls to or below slow, 10% stop or 42 sessions |

**RSI pullback** adapts the [Connors short-term pullback approach described by StockCharts](https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/rsi-2). It tests weakness inside an uptrend. Oversold readings can persist through a larger decline.

**Channel breakout** tests whether a stock continues to climb after making a new high. The [price channel definition](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-overlays/price-channels) excludes the current bar. The rule requires High and Low columns for imported prices. A reversal after a breakout can generate a loss.

**Moving average cross** uses a fresh upward cross to detect a developing trend. [Moving average examples](https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-overlays/moving-averages-simple-and-exponential) illustrate how delayed signals can repeatedly reverse in a sideways market.

The stops, holding limits and settings above are editable assumptions. The exit checks use daily closes. An overnight gap can make a loss exceed the selected stop. Earlier data can initialize indicators without entering a position before the test begins. A rule waits for enough history if an indicator is unavailable.

[Brock, Lakonishok and LeBaron](https://onlinelibrary.wiley.com/doi/10.1111/j.1540-6261.1992.tb04681.x) studied moving average and trading range rules in historical Dow data. [Bajgrowicz and Scaillet](https://www.sciencedirect.com/science/article/pii/S0304405X1200116X) subsequently examined how searching many rules, performance persistence and trading costs affect the conclusions. These studies motivate testing. They do not validate the specific Rebound defaults.

## What the tests showed

For each period I started 12 separate $10,000 accounts, one per bundled stock, with a fixed $1,000 budget per purchase and a 0.05% cost on each buy and sale. Each account could hold one position. The table shows the total return and peak-to-trough daily drawdown of the combined accounts. It includes unsold positions at the final close. Win rate, trade count and average holding time use closed trades only.

| Approach | Jan 2023–Dec 2024 return | Jan 2025–Dec 2026 return | Later drawdown | Later closed | Later win rate | Later avg days |
|---|---:|---:|---:|---:|---:|---:|
| Original 15% pullback | +2.04% | +0.37% | −2.24% | 98 | 61.22% | 13.3 |
| RSI pullback | +2.11% | −0.30% | −0.76% | 178 | 57.87% | 3.3 |
| Channel breakout | +7.79% | +2.54% | −1.82% | 127 | 40.94% | 14.5 |
| Moving average cross | +4.74% | +2.22% | −1.45% | 77 | 37.66% | 25.8 |
| Buy and hold, same initial allocation | +29.14% | +3.13% | −5.93% | — | — | — |

The breakout and crossover tests had smaller drawdowns than buy and hold in the later window, with lower returns. The RSI pullback won more often but lost money overall. The most useful starting comparison for multiweek trades is breakout versus crossover. Check the same settings on other stocks and fresh periods before deciding whether a result is repeatable.

**Coverage and limits.** The windows are Jan 3, 2023 through Dec 31, 2024 and Jan 2, 2025 through Dec 24, 2026. The fixed sample uses Rebound’s bundled Yahoo Finance data for AAPL, AMD, AMZN, COIN, IREN, JPM, KO, MARA, META, MSFT, NVDA and TSLA. The stocks were selected retrospectively. Trades can overlap across stocks. Cash earns zero. The simulation omits taxes, dividends and slippage beyond the assumed costs. These historical results cannot establish future win probabilities.

The desktop editor runs one ticker at a time and keeps your chosen settings. Reproduce the multi-stock comparison from the source folder with `node swing-study.js`.
