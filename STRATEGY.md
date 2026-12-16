# Strategy and development record

An independently written TypeScript paper trader for the Dec 16 sprint. Only
`vendor/makefun-bot.ts` is copied from the kit SDK. Pilot strategies were read for
protocol and market-model context; no pilot strategy code is incorporated.

## Adopted signal

Maintain a rolling 30-slot tape, preserving one preceding price anchor for returns.
Only observations within the window contribute flow, buyer counts, wallet buy
shares and the high. The latest trade must be a buy. Each coin gets at most one
entry attempt, including rejected or failed opens. Complete curves and real
reserves above 84 SOL are excluded.

The two independent doors are:

* **Graduation approach:** real reserve ≥55 SOL, net inflow ≥2 SOL, ≥6 buying
  wallets, and latest price ≥95% of window high. Target size 0.5 SOL. No scalp
  price-rise band or wallet-concentration requirement applies here.
* **Small momentum scalp:** real reserve 1.5–6 SOL, window return +30–150%,
  ≥6 buying wallets, net inflow ≥0.5 SOL, and largest wallet ≤60% of total buy
  volume. Target size 0.25 SOL. No near-high requirement applies here.

Neither door uses the previous minimum-age, creator-history or gross-volume
filters. If capacity is limited, candidates rank by graduation priority plus
net/(1+gross volume) plus window return, then lexical mint order.

Graduation sells the full position at +30% net liquidation gain, −12% loss or
300 held slots; scalp uses +20%, −12% or 150 slots. Holding time starts at the
buy fill. A replay slot is not wall time; stops are decision thresholds, not
promises about fill prices.

## Execution and accounting

The SDK reads `hello`, applies each `batch` (fills, account, marks and events),
and emits a `reply` containing `orders` with the matching `seq`. The grader
launches `node /bot/main.ts`; no install or build step is required. `done` needs
no reply.

Buys are limited to 95% of the SDK's 1%-of-real-reserve allowance, the target
size, and cash left after pending buys and transaction fees. Orders below
0.01 SOL are not sent. At most five held/pending positions count against the
cap. There is no pyramiding, leverage, shorting, dust probing or forced churn.

Exit estimates use latest marked constant-product reserves, cap gross proceeds
by real quote reserves and round protocol/creator fees upward separately. A zero
observed protocol rate activates both `hello` fallback rates, matching the
harness. Estimates deduct the sell transaction fee and include paid opening or
failed-order transaction fees in cost basis. Exits take priority. Pending sells
are never duplicated; a triggered exit stays latched and retries after failure.
Sell slippage is 10,000 bps (substantial gap risk); buys allow 700 bps and face
two-slot latency. Reserve, price and execution risks remain despite these controls.

No clocks, random inputs, environment inputs, networks, mint allowlists or external
data affect decisions. State follows only replay events/fills; tie-breaking and
integer order amounts are explicit. The grader repeats dev action logs and L1
replay; tests also compare repeated protocol output bytes.

## Development history and adoption

The original 17-trial search selected trial 16: +0.199928107 SOL, 34 qualifying
coins, 5.3607144% DD and +0.048310006 SOL at doubled fees. Its top three coins
contributed 78.2779% of positive gains; excluding them left −0.472016284 SOL.
Its stress median was −0.060751210 SOL, with 15/20 losing copies.
`evaluation/tuning.json`, `evaluation/dev.json` and `evaluation/stress.json`
remain historical baseline records.

The adversarial review tested smaller graduation sizing, a wider reserve band,
historical exits on existing entries, and independently reconstructed historical
doors. Only the last improved dev materially (+0.834722705 SOL); it was initially
reverted because its stress median and downside worsened. The fee-estimator fix
was retained. Exact historical comparisons remain in `evaluation/review.json`;
its retained/reverted decisions describe that review, not the current selection.

The user subsequently directed adoption of the historical independent doors,
judging real-window dev behavior more relevant to the final real six-hour window
than copies that disrupt within-coin temporal continuity. This prioritizes dev
profit, fee cushion and diversification; it does not establish unseen-window
expected value. The current thresholds exactly reproduce that review's dev
behavior: action hash
`92c3bc38960ac94acb69b6c3c55f81bd00bbd10d934f9042f6f546c5c0c4bc8e`.

Fresh grade-local dev and 20-copy stress runs returned:

* Dev +0.834722705 SOL; 59 qualifying coins; 118 fills; DD 5.2202164%.
* Same-action doubled-fee PnL +0.505708864 SOL; top-three gain share 30.3275%.
* Excluding top three: +0.260559907 SOL; dev guardrails and L1 replay pass.
* Stress median −0.393694370 SOL, p10 −1.754339294 SOL, p90 +0.249951741 SOL.
  16/20 lose money, no execution failures, dev exceeds all 20. Every stress PnL
  matches the historical-door review.

The initial fresh stress attempt hit the command timeout after four completed
copies; it was discarded and rerun with a longer timeout to completion. Source
hashes, summary metrics and all completed-run stress PnLs are recorded in
`evaluation/adopted.json`. No threshold tuning was needed after reconstruction.

## Limitations and submission status

This is in-sample selection on the dev window. Stress continuity limitations do
not make its losses irrelevant, nor does lower concentration prove a durable edge.
The bootstrap interval spans losses. Final-window profit, 20 qualifying coins,
DD compliance and a prize are not guaranteed. Do not trade real funds with this bot.

Local runs use the process driver on Node 22.18.0, not the server's pinned Node
22.23.4 Docker image. Runtime metadata can alter result hashes. Runs have no
transcript bundle or priced authorship, so `prize_eligible` is false; performance
alone is not a submission-readiness verdict. A future submission requires the
full recorded build session and instructions. No make.fun submission was made.
