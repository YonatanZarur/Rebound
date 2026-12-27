# Rebound

Rebound is a local Apple Silicon macOS app for testing a long-only trading idea on one stock at a time. The included IREN and NVDA histories come from the Yahoo Finance daily chart feed through December 24, 2026. They are examples, and their default thresholds are editable assumptions.

## News in version 2.5

Star a ticker in Chart or Stocks to follow it. Stocks → Saved lists your favorites. News checks Yahoo Finance for up to 20 recent results per saved ticker on opening and every five minutes while visible. Local CSV labels are excluded. News opens on My stocks. Company news requires a name, brand or ticker match in the headline. Related contains other stories tagged with the saved stock by Yahoo Finance. Select a symbol on the left to filter both categories. A story about more than one saved stock appears once in the combined view. Classification can miss or misidentify stories. Click a headline to open it in your browser.

FinancialJuice supplies a market-wide Headlines widget that loads only when you open News → Market. The widget is removed when you leave Market. Its coverage and timing are controlled by the provider. The watchlist is stored locally, and ticker queries go to Yahoo Finance. News requires internet access and is independent of backtests.

## Correlation and Strategy in version 2.3

In **Correlation** choose **Stock vs stock**, **Stock vs currency** or **Currency vs currency**. Enter a ticker and press Return or choose a currency from the dropdown to update the chart. The arrow button swaps the assets. The correlation stays the same, while the averages show how the new first asset performed when the second rose or fell. Choose a lookback from one month to five years.

Open **Timing & details** for a breakdown of direction and timing. The same-session score is Pearson correlation of paired returns. Absolute scores below 0.30 are labeled weak, 0.30 to under 0.70 moderate, and 0.70 or above strong. Scores that round to zero display as near zero. These cutoffs are descriptive choices. Direction counts classify intervals with either return equal to zero as flat.

Select which asset moves first and click a delay from 0 to 21 shared sessions. Delay 1 compares the earlier asset’s return with the other asset’s next single-session return. The averages show the later asset’s return grouped by up or down moves in the earlier asset, with group counts. Each delay needs at least 10 pairs. Fewer than 30 pairs trigger a small-sample warning. Missing dates can lengthen an interval. Closing times can differ. Trying many delays can make random patterns look meaningful. This view describes historical relationships and does not place orders or change a strategy.

The lower chart shows rolling same-session correlations over 10, 20, 60 or 120 moves. Hover over the line for the date and score. Windows overlap. A dash or gap means an asset lacked variation.

To remove an example from the **Strategy** dropdown, click its minus button. The choice is stored locally. **Removed examples → Restore** puts it back. Removing an example preserves the current test and any saved copies. To delete a saved copy, use the trash button in **Strategy → Saved → My strategies**, then confirm.

EUR/USD and GBP/USD measure dollars per euro or pound. USD/JPY measures yen per dollar. A rising pair means its first currency gained relative to the second. DXY is the US Dollar Index. It represents a basket of currencies. The [CME Group guide](https://www.cmegroup.com/education/courses/introduction-to-fx/understanding-fx-quote-conventions) explains FX quotes.

- Rebound uses the [US Dollar Index](https://www.ice.com/publicdocs/futures_us/ICE_Dollar_Index_FAQ.pdf) as its dollar benchmark. [Yahoo Finance](https://uk.finance.yahoo.com/quote/DX-Y.NYB/history/) supplies the daily DX-Y.NYB series. Yahoo Finance also supplies EURUSD=X, GBPUSD=X and JPY=X. Rebound displays local history while it checks for updates. It keeps saved prices if a refresh fails. Refresh the stock from Chart to update its history.
- The chart starts both lines at zero. The score measures Pearson correlation of percentage returns between consecutive shared dates. Values near +1 indicate similar moves, values near −1 indicate opposite moves, and zero indicates little linear relationship. The averages group returns of the first asset according to whether the second rose or fell over the same interval. Unchanged moves in the second asset count toward the score only.
- Read **Shared dates** to check actual coverage. Gaps can make a move span several days. Rebound excludes weekends and the current session date in London for FX and New York for DXY. Stock and index closes can occur at different times. This comparison measures a historical relationship and cannot establish causation.

**Strategy** keeps trade size and rule summaries visible. Click **Buy rules**, **Sell rules**, **Test settings**, or **Trades** for details. Open **Trades** for CSV export. The panel icon hides the sidebar and **Rules** restores it. **Strategy → Saved → My strategies** shows saved names. **Strategy → Saved → Intraday examples** contains Beat the Market and the QQQ replay.

## Build a custom strategy in version 2.0

Open **Strategy → New**, or **Strategy → Saved → Create strategy**. The builder uses the current ticker, dates, fees and position size. Use the selector to start with a blank list, a starter idea, or your current daily setup when supported. The original rebound filters with delayed confirmation or narrow ranges remain in the preset editor. Click **Find indicator** to search both lists. Filtering never turns off a checked condition.

- **Buy** and **Sell** have separate All and Any switches. All requires every checked condition at the same close. Any requires at least one checked condition. Plus adds a second independently editable instance of that indicator. Uncheck a row to exclude it.
- **Buy streak** counts consecutive qualifying closes while flat. A crossing occurs only on the transition day. Buy streaks longer than one day rarely make sense for a single crossover.
- **Exit limits** each act independently of the sell checklist. Priority on the same close is take profit, stop loss, trailing stop, sell conditions, then maximum hold. The trailing stop measures a drop from the greater of the entry price or highest closing price while invested. All exits fill at the next open, so a gap can exceed the stop. A maximum hold of 21 trading sessions is the starting setting for a new blank checklist. You can disable it when another exit is enabled.
- **Run test** applies your rules to the current workspace. **Save & run** stores a named copy, including sizing, dates and the ticker. In **Edit conditions**, use **Save changes** to update an existing custom strategy or **Save copy** for a separate variation. Select a trade in the results to see which conditions passed. A closing signal with no later opening price stays pending.
- **IREN range idea** checks for three consecutive closes at $40–50 inside a 20-session lookback ending before the most recent two closes. Both recent closes must be $28–35. A close at or above $50 or 40 trading sessions in the position triggers an exit. The template keeps the current ticker. Adjust the levels to your own hypothesis.

### Indicator details

All comparisons use completed daily bars and can warm up on prices before the selected period. A missing indicator value never counts as a match. All waits for all values, while Any can use whichever selected indicators are ready. Relative volume needs a volume column. Channel, stochastic and ATR require daily highs and lows.

RSI uses Wilder smoothing. SMA and EMA include the current close. EMA starts from a simple mean and uses 2 divided by the period plus one as the update weight. Offsets move the comparison line by a percentage. Moving averages compares two simple averages. MACD is fast minus slow EMA, with an EMA signal line. Bollinger Bands use population standard deviation. Stochastic is unsmoothed fast %K. ATR uses Wilder-smoothed true range as a percentage of the close. Price change compares two closes. Pullback uses the previous highest close. The high/low channel and relative volume baseline exclude today. Earlier range skips the specified recent dates before looking for a streak. Range endpoints are inclusive.

## Swing trading in version 1.9

In Strategy, use Compare or choose a preset from the menu. Per trade controls your budget. The [swing study](Swing-research.md) explains the entry formulas, editable exits, sizing, comparison periods and results on the 12 bundled stocks. Run `node swing-study.js` to reproduce the comparison.

## Chart, Strategy and Correlation in version 1.8

Rebound opens in Chart. Click the ticker or press Command-K to change stocks. The top interval sets how much time a bar covers, from five minutes to one month. The lower range buttons choose the visible history and a matching interval. Drag to pan, scroll to zoom and double-click to reset. Hover to inspect open, high, low, close and volume. The purple moving average uses the selected number of bars at the current interval.

The header shows the latest daily quote and the change from the previous close. All stats opens longer-term figures. The chart requests Yahoo Finance prices when you open a ticker, refresh manually or leave the chart visible during US trading hours (about every five minutes). Check the date and time. Quotes may be delayed and recent bars can be incomplete. Intraday charts request up to 60 days of five-minute data and group it from the New York regular session open. Missing bars are skipped. Larger intervals may be partial. Local CSVs use daily data only. Include High and Low for candles and optionally Volume for share counts.

Open Strategy to test the selected ticker. Click the tab again or switch to Chart to close it. Your test dates and rules stay separate from chart zoom and interval. All stats in Strategy shows trade results, profit factor and time invested. Saved strategies still includes Beat the Market and the QQQ study.

Correlation accepts two tickers and a lookback. It uses local completed daily prices when available and downloads unknown tickers. Refresh a ticker in Chart to update its history. Rebound matches dates first, then measures Pearson correlation of percentage changes between successive common closes. The two lines show price changes relative to the first shared close. The displayed dates show actual coverage.

## Using the app

- Pick an example in the Strategy menu. To keep the same rules and switch stocks, click the symbol or press Command-K. Use the refresh button to request up to five years of data again.
- The IREN example looks for three consecutive closes between $40 and $50 in the 20 sessions before two consecutive closes between $28 and $35. Its exit is a close at $50 or higher, or a 40-session holding limit.
- The NVDA example looks for five consecutive closes between $175 and $185. Its exit is a 5% gain from the entry fill or 10 sessions.
- Percentage pullback compares each close with the highest close of the chosen number of preceding sessions.
- Click a marker or trade to inspect its signals. Switch to Account value for the comparison with buying and holding the stock. The calendar sets exact dates, which can help test a different period from the one used to choose the rules.
- Save stores a local copy of the rules and period. The actual prices may change on refresh. Import CSV accepts UTF-8 comma-separated data with Date, Open and Close columns, one row per completed session. Supply YYYY-MM-DD dates and positive, split-adjusted USD prices. Choose a distinct local label for each import.
- When the lookup service is unavailable, the bundled data, previous downloads and CSV imports work offline. Settings and cache files live in the Rebound subfolder of the user’s Library/Application Support folder. The application sends requested ticker symbols to Yahoo Finance for online lookups.

## Simulation

Tests start flat at the first selected session. Swing indicators can use earlier prices for warmup. Close signals fill at the next available opening price, including gaps. Each purchase uses the selected budget, capped at available cash. A sale closes all shares. Fractional shares are permitted. The optional percentage cost reduces cash spent on shares or sale proceeds. The maximum hold counts the entry day. The final value of an unsold position uses the last close without a sale fee. The daily buy-and-hold comparison invests the same initial allocation at the first open and sells at the final close. Daily account values determine maximum drawdown. Only realized trades count toward win rate. A target exit does not guarantee a profitable next opening price.

No intraday triggers, dividend income, interest, taxes, or additional slippage are modeled. Results depend on data completeness and pricing conventions. These are hypothetical tests. They do not place orders.

## Development

Build on an Apple Silicon Mac with the Xcode command-line tools installed. Run `bash build.sh` from this folder to create a locally signed Rebound.app here. The app requires macOS 13 or later. It uses AppKit and WebKit with no package dependencies. Run `node --test test.js` with a current Node.js version for the engine tests. Node is only needed to run the tests.

- main.swift handles the Mac window, file dialogs, local persistence and HTTPS data access.
- Web/engine.js contains data parsing, date filtering and simulation.
- Web/ui.js, Web/index.html and Web/style.css implement controls, charts and trade logging.
- icon.swift generates the icon artwork for the local build.

## Checking what happened after an entry

Select **After entry** next to Account value. By default the three rows show 5, 10 and 20 trading days. Choose **Set days** to change those periods. They are included in saved strategies and the CSV export.

Each observation starts at the simulated buy price and ends at the close of the chosen session, counting the entry as day one. It measures the stock price change, even if a sell rule triggered earlier. It ignores costs. Realized or marked trade returns still follow the selected sell and cost rules. Changing sell rules can affect entry dates because the strategy holds one position at a time.

- **Up after entry** shows how many entries ended higher. A flat price counts as unchanged. A dash means the period is incomplete or unavailable.
- **All starts** compares the same open-to-close measurement starting on every possible trading day within the test dates. Overlapping observations are possible in both columns.
- **Median** is the middle change. **Average** gives each complete observation equal weight. Click a row to check what happens to the average when the single best or single worst change is removed. This leaves the simulation unchanged.
- The lower table shows the price changes by entry and the strategy return. Select a trade to inspect the underlying dates and prices.

## Rebound filters in version 1.2

Open **Buy rules → Rebound filters**. Both options start off. The preview reruns the same stock, dates, sizing, costs and exits without either filter, so you can see what the extra conditions change. The filters can delay, cancel or shift entries. Later setups can change too, because only one position may be held. Check the trade count before interpreting returns.

The source is [Beat the Market, September 22, 2025](https://concretumgroup.com/wp-content/uploads/2026/02/Beat-the-Market.pdf), by Carlo Zarattini, Andrew Aziz and Andrea Barbon, SSRN 4824172. See sections 3 and 4.2 and tables 3 and 5. Their SPY study used intraday data, both long and short positions, and exits by the end of the day. Their results do not establish whether these daily stock filters will work.

**Quiet setup day** uses the paper’s daily patterns. After the required streak, check the final qualifying day. NR4 and NR7 compare its high minus low to the last four or seven sessions including today. A tie for smallest qualifies. Triangle requires today's high below both preceding highs and its low above both preceding lows. A continuing streak can qualify on a later day. CSV users should include High and Low along with Date, Open and Close for this feature. Refresh ticker histories downloaded before 1.2 if these columns are missing.

**Wait for strength** adapts the paper's upper boundary to the daily close. The next five sessions are checked by default. Each day, average the absolute open-to-close percentage changes of the preceding 14 sessions in the test period. Multiply that average by the selected strength factor. Raise the higher of the current open and previous close by this percentage. The close must beat both that level and the setup close. The resulting order fills at the next available open, which may be outside the original buy range. The setup closes, waiting deadline, and fixed-target cancellation are Rebound design choices. A price that reaches the fixed target at a waiting-day close cancels that setup. The waiting period cannot restart until the setup expires. There is no intraday execution, VWAP, shorting or leverage. No price after the signal is used to decide whether to issue an order.

Save keeps your choices. Export CSV includes setup date, pattern, waiting parameters and required close. The existing after-entry statistics count from the actual simulated fill. Small or overlapping samples and repeatedly changing rules can make results look better by chance. Try the same rules on a different date range before drawing conclusions.

## Click guide in version 1.3

The Guide switch starts on. Click a field, result, chart tab, or trade for a short explanation using your current test. The guide stays at the bottom of the window and also appears in settings dialogs. Click Guide on or the close icon to hide it. Click Guide off to bring it back. The switch is saved locally. The guide uses built-in explanations and current simulation data. It records no click history and sends no interactions externally.

Price range tests fixed dollar boundaries. The percentage drop tests a fall from the highest close of the preceding lookback sessions. A 25% drop from $40 means $30 or less. Each day of a required streak uses its own rolling threshold. Switching to percentage drop also selects a percentage exit target. Check the sell settings when changing modes.

## Stocks in version 1.4

Click Stocks or press Command-K. Recommended stocks ranks 12 included examples by number of simulated buys, including open trades, using the current rules and dates. It is a backtesting shortlist. A dash indicates insufficient data or invalid rules. Prices in this picker are the latest historical closes in each local file. Relative test periods end on each stock’s own last available day.

Click a star to pin a ticker in My stocks, which also lists recently opened stocks and imports. Select a row to run your existing rules on that history. Use % drop if fixed prices do not transfer well across companies. Enter another US stock or ETF symbol and click Add & open to request up to five years of USD prices online. For a CSV, choose Import CSV and enter a label. New imports receive a -CSV suffix to keep them separate from online tickers.

The bundled history for IREN, NVDA, AMD, TSLA, MARA, AAPL, MSFT, AMZN, META, COIN, JPM and KO comes from Yahoo Finance through December 24, 2026.

## Average price in version 1.5

Use the purple Average price menu on Share price. Each moving average uses the last 5, 10, 20 (default), 50, 100 or 200 trading closes through that day. Earlier data can fill the first window. The line starts when a full window is available. Full period draws a horizontal average of all closes in the selected date range, which includes future data relative to earlier points. Both are visual aids only. Hover to see the percentage difference for a date. Choose Off to hide the line.

## Beat the Market in version 1.6

Open Strategy → Saved → Intraday examples and choose Beat the Market. This permanent preset has its own saved settings. The default test uses offline five-minute SPY data from Yahoo Finance. Load ticker requests another US ticker and Refresh replaces its intraday cache. Daily rules and CSV imports are independent. Choose a date to review fills in Eastern time or export all trades. Save settings persists this configuration. Restore SPY defaults resets the preview.

Adapted from [Zarattini, Aziz and Barbon, September 2025](https://concretumgroup.com/wp-content/uploads/2026/02/Beat-the-Market.pdf). Only complete 09:30–16:00 sessions are retained. After gaps, the previous complete close is used. The default uses 14 past sessions of absolute moves at each clock time with gap-adjusted bands. Decisions at 10:00 through 15:30 every half hour use completed bars and fill at the next open. All exposure ends at the 16:00 close. VWAP approximates traded value from volume times the mean of high, low and close per five-minute bar. Both long and short trades are enabled. Commission and slippage together cost $0.0045 per share per side. Fixed sizing uses start-of-day equity divided by opening price, rounded down. Optional dynamic sizing targets 2% daily volatility with a 4× cap and one additional warm-up session. This simulation omits margin constraints, borrowing costs, dividends and taxes. Drawdown measures end-of-day equity. The sample is short and uses different data from the original one-minute backtest.

## QQQ three-year test

Under Strategy → Saved → Intraday examples, QQQ · 3-year test starts an independent $5,000, fixed 1× run with the standard 14-session lookback, long and short entries, current band and VWAP exits and $0.0045 per share each way. Click a date on the account chart to inspect that session. This replay does not overwrite saved settings.

This is an approximate Nasdaq-100 ETF study. The offline archive uses Dukascopy QQQUSUSD ETF CFD bid candles from the public historical data feed. Five-minute bars aggregate minutes in regular New York trading sessions. The volume field represents the quote feed, not exchange-traded volume. Using bids for both directions excludes the market spread. VWAP and execution can therefore differ from ETF transaction data. The historical window starts December 26, 2023, with earlier sessions for warm-up. Shortened sessions and sessions with missing opening or final-minute activity or more than five inactive minutes are omitted. The previous included close is used after gaps. Returns are hypothetical and exclude dividends, financing and taxes. The chart uses daily ending equity and a fractional buy-and-hold price comparison.
