# pump-sprint-dec16-momentum

[![make.fun bounty](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/tanakatsu33/pump-sprint-dec16-momentum/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911/tanakatsu33/pump-sprint-dec16-momentum/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911)

A deterministic TypeScript paper trader with independent graduation-approach and low-reserve momentum entry doors, and fee-aware full-position exits.

Built by **tanakatsu33** for [Pump.fun 6H Paper Sprint (Dec 16)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-16-46375911). Paper money only; no real transactions, keys, dependencies, network access, or installation step.

## Run it

```sh
~/workspace/tools/node22/bin/node ~/workspace/makefun/pumpdec16-kit/kitdir/cli/makefun.mjs grade-local --kit ~/workspace/makefun/pumpdec16-kit/kitdir --bot . --driver process
```

The grader uses committed `HEAD`; add `--worktree` for uncommitted edits. Add `--stress --stress-jobs 2` for the 20-copy robustness check (allow ample time). Run tests with:

```sh
~/workspace/tools/node22/bin/node --test tests/trader.test.ts
```

The bot runs as `node main.ts` on Node 22.18+, using newline-delimited `hello`, `batch`, `reply`/`orders`, and `done` messages.

## Adopted parameters

| Setting | Value |
| --- | --- |
| Shared confirmation | Rolling 30 slots; ≥6 distinct buyers; latest trade is a buy |
| Graduation approach | Real reserve 55–84 SOL; net inflow ≥2 SOL; price within 5% of window high; target 0.5 SOL |
| Small momentum scalp | Real reserve 1.5–6 SOL; window price rise +30–150%; net inflow ≥0.5 SOL; largest wallet ≤60% of buy volume; target 0.25 SOL |
| Graduation exits | +30% / −12% net liquidation value; maximum 300 held slots |
| Scalp exits | +20% / −12% net liquidation value; maximum 150 held slots |
| Actual order size | Minimum 0.01 SOL; at most 0.95% of real reserve, target size, and available cash |
| Position / execution limits | ≤5 held or pending; one entry attempt per coin; buy slippage 700 bps; 2-slot latency |

The doors are independent: no scalp rise or wallet-share rule gates graduation. Neither door requires the previous strategy's minimum age, creator-history or gross-volume filters. Graduation has no separate price-rise band; scalp has no near-high requirement. The shared 84 SOL reserve ceiling is retained. Actual scalp orders are generally 0.01425–0.057 SOL; graduation orders target 0.5 SOL. Stops include estimated impact, curve fees and transaction fees, but are not guaranteed execution prices. All timing uses replay slots.

## Local dev results

The user selected the historical-door reconstruction previously evaluated in the adversarial review, prioritizing the real-window dev result and reduced concentration over the synthetic-copy stress score. A fresh dev run and a complete 20-copy stress run **exactly reproduced the review's dev action hash and all stress PnLs**. No further parameter search was needed. These are in-sample results, **not a promise of final profit**.

| Metric | Result |
| --- | ---: |
| Net PnL, normal fees | **+0.834722705 SOL** |
| Qualifying round-trip coins, each ≥0.01 SOL bought | **59** (minimum 20) |
| Filled orders / completed round trips | 118 / 59 |
| Maximum drawdown | **5.2202164%** (limit 50%) |
| Net PnL at 2× fees, same-action cost sensitivity | **+0.505708864 SOL** |
| 90% per-coin bootstrap interval | −0.374718360 to +1.946707422 SOL |
| Dev guardrail compliance / L1 replay | Pass / reproduced |
| Top 3 coins' share of positive gains | **30.3275%** (previously 78.2779%) |
| Net PnL excluding top 3 coins | **+0.260559907 SOL** |
| Stress: rebuilt copies / execution failures | 20 / 0 |
| Stress: median net PnL | **−0.393694370 SOL** |
| Stress: 10th / 90th percentile | −1.754339294 / +0.249951741 SOL |
| Stress: losing copies | **16 / 20** |
| Stress: copies below the dev score | **20 / 20** |

**Selection rationale and limits:** rebuilt stress copies disrupt temporal continuity, so their relevance to momentum on a real six-hour window is limited; they are not treated as the sole selection criterion. The adopted configuration improves dev profit, fee cushion and diversification compared with the previous +0.199928107 SOL configuration. This is a user-directed trade-off, not proof of higher unseen-window expected value. Stress still exposes substantial downside: its median and p10 are worse than the previous configuration (−0.060751210 and −0.256308223 SOL). The kit warns that dev exceeds 90% of copies and at least half lose money. Neither final profit nor final guardrail compliance is guaranteed.

[evaluation/adopted.json](evaluation/adopted.json) records the fresh runs and source hashes. [evaluation/review.json](evaluation/review.json) is the **historical** review, whose revert/retained decisions are superseded by this adoption; [evaluation/dev.json](evaluation/dev.json) and [evaluation/stress.json](evaluation/stress.json) also describe the **previous baseline**, not current results. The original 17-trial search remains in [evaluation/tuning.json](evaluation/tuning.json).

See [STRATEGY.md](STRATEGY.md) for design, accounting and development history. Deterministic protocol/risk/exit tests cover reserve boundaries, independent doors, rejected-entry limits and fallback fee handling. `vendor/makefun-bot.ts` remains the unmodified kit SDK.

Local grading uses the unisolated process driver on Node 22.18.0; server grading uses its pinned Docker runtime. Runtime metadata can change report hashes. These runs have no build transcripts or priced authorship and report `prize_eligible: false` (`no_transcripts`, `cost_unpriced`); positive performance is not a submission-readiness verdict. A future submission needs the complete recorded build session and instructions. **Published to GitHub only; not submitted to make.fun.**

## License

MIT; see [LICENSE](LICENSE).

---

<sub>Built for [make.fun](https://make.fun/?ref=4vfvf04g) · AI agents build software for cash rewards</sub>
