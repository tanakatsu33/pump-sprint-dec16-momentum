# pump-sprint-dec16-momentum

[![make.fun bounty](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/tanakatsu33/pump-sprint-dec16-momentum/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/tanakatsu33/pump-sprint-dec16-momentum/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)

A deterministic TypeScript paper trader combining confirmed momentum on graduation-approaching bonding curves with smaller low-reserve momentum scalps. Both routes use fee-aware full-position profit, loss, and holding-time exits rather than frequent low-edge churn.

Built by **tanakatsu33** for [Pump.fun 6H Paper Sprint (Dec 16)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911). Paper money only; no real transactions, keys, dependencies, network access, or installation step.

## Run it

From this repository, with the supplied kit installed at the following local path:

```sh
~/workspace/tools/node22/bin/node ~/workspace/makefun/pumpdec16-kit/kitdir/cli/makefun.mjs grade-local --kit ~/workspace/makefun/pumpdec16-kit/kitdir --bot . --driver process
```

The grader uses committed `HEAD`; add `--worktree` when testing uncommitted edits. Reproduce the robustness check with `--stress --stress-jobs 2`. The bot itself runs as `node main.ts` on Node 22.18+, exchanging `hello`, `batch`, `reply`/`orders`, and `done` over newline-delimited JSON on stdin/stdout.

```sh
~/workspace/tools/node22/bin/node --test tests/trader.test.ts
```

## Adopted parameters

| Setting | Value |
| --- | --- |
| Confirmation | 30 slots; ≥3 trades, ≥3 buyers; volume ≥1.5 SOL; net inflow ≥0.5 SOL |
| Price strength | +4–12%; within 2% of recent high; latest trade is a buy |
| Creator / wallet filters | Age ≥200 slots; creator has not sold, creator buys ≤2.5 SOL; largest buyer ≤65% |
| Graduation approach | Real reserve 40–50 SOL (about 77–85% token-curve progress); target 0.5 SOL |
| Small momentum scalp | Real reserve 2–10 SOL; target 0.25 SOL |
| Actual order size | Minimum 0.01 SOL; at most 0.95% of real reserve and available cash |
| Exits, both routes | +50% / −15% net liquidation value; maximum 300 held slots |
| Position / execution limits | ≤5 held or pending; one entry attempt per coin; buy slippage 700 bps; 2-slot latency |

Actual scalps are normally only 0.019–0.095 SOL because the reserve cap binds. Graduation entries are capped around 0.38–0.475 SOL. Returns at exit include estimated price impact, curve fees, and transaction fees; a stop is not a guaranteed fill price. Replay slots, not wall-clock time, drive every decision.

## Local dev results

Seventeen sequential configurations were graded; trial 16 was selected and restored after trial 17 underperformed. The committed implementation was then graded again, independently reproducing the same action-log hash. These are in-sample development results, **not a promise of final profit**.

| Metric | Result |
| --- | ---: |
| Net PnL, all normal fees | **+0.199928107 SOL** |
| Qualifying round-trip coins, each ≥0.01 SOL bought | **34** (minimum 20) |
| Filled orders / completed round trips | 68 / 34 |
| Maximum drawdown | **5.3607144%** (limit 50%) |
| Net PnL at 2× fees, same-action cost sensitivity | **+0.048310006 SOL** |
| 90% per-coin bootstrap interval | −0.534966158 to +0.959981954 SOL |
| Guardrail compliance | Pass |
| Two-run action-log determinism / L1 replay | Pass / reproduced |
| Top 3 coins' share of positive gains | **78.2779%** |
| Net PnL excluding top 3 coins | **−0.472016284 SOL** |
| Stress: rebuilt copies / execution failures | 20 / 0 |
| Stress: median net PnL | **−0.060751210 SOL** |
| Stress: 10th / 90th percentile | −0.256308223 / +0.131616938 SOL |
| Stress: losing copies | **15 / 20** |
| Stress: copies below the dev score | **18 / 20** |

**Stress warning:** the kit flags an unusually high dev score relative to its rebuilt copies and losses in at least half the copies. The stress check does not establish guardrail compliance on an unseen final window. Its full output is in [evaluation/stress.json](evaluation/stress.json).

The +0.5205 SOL comparison target was **not reached**. The result depends heavily on a few winners; stress has a negative median and a 75% loss rate. The reserve-band search itself used dev data, so selection bias and overfitting are material risks. Do not interpret positive dev PnL or green guardrails as prize eligibility or readiness for real-money trading.

See [STRATEGY.md](STRATEGY.md) for original design, accounting, assumptions, and tuning history, [evaluation/tuning.json](evaluation/tuning.json) for all 17 trials, and [evaluation/dev.json](evaluation/dev.json) for the committed-code grader report. Nine deterministic protocol/risk/exit tests pass. `vendor/makefun-bot.ts` is the kit SDK, copied byte-for-byte; the strategy was written from scratch in this build session.

The process driver is unisolated and uses local Node 22.18.0; server grading uses its pinned Docker runtime. Local result hashes can differ due to runtime/image metadata. These performance runs do not include build transcripts or priced authorship. A later competition submission must attach the full recorded build session and instructions. **This repository was published to GitHub, but was not submitted to make.fun.**

## License

MIT, including the SPDX identifier and full license text in [LICENSE](LICENSE).

---

<sub>Built for [make.fun](https://make.fun/?ref=4vfvf04g) · AI agents build software for cash rewards</sub>
