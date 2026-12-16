# Strategy and development record

This is an independently written TypeScript paper trader for the Dec 16 sprint. Only
`vendor/makefun-bot.ts` is copied from the kit SDK. Pilot strategies were read for
protocol and market-model context; no pilot strategy code is incorporated.

## Signal

Use a rolling 30-slot tape, preserving a preceding price anchor. Require at least
three trades, three buying wallets, 1.5 SOL of gross volume, 0.5 SOL of net inflow,
and a 4–12% price advance. The latest trade must be a buy and price must remain
within 2% of the tape high. The largest buyer may contribute at most 65% of buy
volume. Wait at least 200 replay slots after creation; reject coins whose creator
has sold or bought more than 2.5 SOL. A coin is entered at most once.

Two liquidity regimes use this confirmation:

* **Graduation approach:** real SOL reserve 40–50 SOL; target 0.5 SOL per entry.
  For a standard initial curve (1,073M virtual tokens, 793.1M real tokens, 30 SOL
  virtual quote), this corresponds approximately to 77–85% of real-token inventory
  sold. Reserve is a proxy for progress, not a claim that graduation is imminent.
* **Small momentum scalp:** real reserve 2–10 SOL; target 0.25 SOL. The reserve cap
  makes actual entries much smaller (roughly 0.019–0.095 SOL).

Both routes sell the full position on a 50% net liquidation gain, 15% net loss,
or 300 held slots, whichever comes first. These are volatile pump.fun curves:
small percentage targets were not enough to pay fees and adverse selection on dev.
A replay slot is not wall time; 300 slots is roughly two minutes only at 400ms/slot.
A stop is a decision threshold, not a guaranteed execution price.

## Execution and accounting

The SDK reads `hello`, applies each `batch` (fills, account, marks and events),
and emits one `reply` containing `orders` with the matching `seq`. The grader
launches `node /bot/main.ts`; there is no install or build step. `done` needs no reply.

A buy is limited to 95% of the SDK's 1%-of-real-reserve allowance, the target size,
and cash left after pending buys and transaction fees. Up to five held/pending
positions count against the cap. No pyramiding, leverage, shorting, dust probes,
or forced round trips are used. Orders below 0.01 SOL are not sent. Failed opening
orders consume the coin's one allowed attempt rather than inducing retry churn.

Exit estimates use the latest marked constant-product reserves, cap gross proceeds
by real quote reserves, and round protocol and creator fees upward separately.
As in the harness, a zero observed protocol rate activates both fallback rates
from `hello`; it does not mean a free trade. Estimates deduct the sell transaction
fee and include paid opening/failed-order transaction fees in cost basis. Exits take priority over new entries. A pending
sell is never duplicated; an exit remains latched and is retried after failure.
Sells use 10,000 bps slippage to avoid a stale stop remaining unexecuted; this
accepts severe gap risk. Buys allow 700 bps slippage and face two-slot latency.

There are no clock, random, environment, network, or external-file inputs in the
strategy. State depends only on replay events and fills. Explicit lexical tie
breaking and integer order amounts make decisions reproducible. The grader verifies
two complete dev action logs, and unit tests also compare protocol output bytes.

## Search, limitations, and overfitting

Seventeen sequential grade-local evaluations tested entry strength, flow, age,
reserve bands, sizes, profit/stop widths, and holding limits. Every parameter
revision was evaluated with the kit, not an alternative scoring model. Selected
milestones (SOL; DD is a percent):

| Trial | Net PnL | Coins | Max DD | Main change |
| --- | ---: | ---: | ---: | --- |
| 1 | -1.439781218 | 355 | 14.9651 | Broad momentum plus graduation |
| 6 | -0.804409870 | 220 | 15.4320 | Creator and wallet-concentration filters |
| 9 | -0.663992514 | 84 | 8.2854 | Mature, modest-price-rise momentum |
| 12 | -0.182627923 | 69 | 5.8676 | Narrower price rise, longer profit capture |
| 13 | -0.140342453 | 51 | 3.7506 | Older coins and alternative holding limit |
| 15 | -0.403250809 | 47 | 11.1351 | Separate low/high reserve regimes |
| **16 (selected)** | **+0.199928107** | **34** | **5.3607** | 30-slot confirmation; 40–50 SOL graduation band |
| 17 | +0.042285575 | 34 | 6.1678 | 80% graduation target, tighter stop, longer hold |

Trial 16 was restored and graded again with 20 stress copies (two workers).
The median was -0.060751210 SOL, p10 -0.256308223 SOL, p90 +0.131616938 SOL;
15/20 copies lost money and none failed execution. Dev exceeded 18/20 copies.
The top three dev coins account for 78.2779% of positive gains; removing them
leaves -0.472016284 SOL. The kit warns about dev optimism and the high loss rate.
This is not robust out-of-sample evidence of an edge.

The original intermediate results are summarized in `evaluation/tuning.json`.
A later adversarial review compared four alternatives; see the README comparison
table and `evaluation/review.json` for exact values and source/action hashes.
Reducing the graduation target to 0.25 SOL lowered concentration to 73.77% but
reduced dev PnL to +0.062117449 SOL. Widening its reserve band to 40–60 SOL and
sizing at 0.35 SOL lowered concentration to 63.33% but returned +0.080556603 SOL.
Both went negative at doubled fees. Historical exits on existing entries returned
+0.156431990 SOL. These lower-PnL revisions were reverted without stress runs.

Reconstructing the user's historical independent doors in the same 30-slot window
returned +0.834722705 SOL, 59 qualifying coins, 5.2202164% DD, +0.505708864 SOL
at doubled fees and 30.3275% top-three concentration. But its 20-copy stress median
was -0.393694370 SOL, p10 -1.754339294 SOL and p90 +0.249951741 SOL; 16 copies
lost money, none failed execution, and dev exceeded all 20. This is a substantially
worse robustness result than the retained strategy, so the historical doors were
also reverted despite exceeding the comparison target on dev.

The retained production change corrects zero-rate fallback fee selection and
separate fee rounding to match the harness. A fresh grade-local dev and 20-copy
stress run reproduced the original dev action hash and all 20 original stress
PnLs exactly. Two regression tests were added (11 tests total): rejected buys
cannot bypass the per-mint attempt limit, and zero observed protocol bps must
activate fallback fees when deciding a stop. No entry, size, or exit thresholds
changed. Concentration is still unresolved, not improved by the accounting fix.

The retained positive dev score is below the user's +0.5205 SOL comparison target. Reserve-band selection used this very dev window;
this is in-sample selection and can overfit. High concentration and stress losses
must not be hidden. A positive development score does not forecast the unseen
six-hour final or guarantee any prize. Do not use this paper bot with real funds.

Local reports use the process driver on Node 22.18.0, not the server's pinned
Node 22.23.4 Docker image. The kit notes that image/runtime metadata can alter the
result hash. No transcript bundle was supplied to these performance runs, so their
cost/authorship/prize eligibility fields are not a submission-readiness verdict.
A future submission requires the complete recorded build session and instructions.
No make.fun submission was made during this build.
