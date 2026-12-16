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

The original 17-configuration search selected trial 16. A subsequent adversarial review regraded the baseline, compared four alternatives below, and retained the original parameters. The only production change corrects exit fee estimation: zero observed protocol bps activates both `hello` fallback rates, and the two fees are rounded upward separately. The corrected bot was regraded twice on dev (including a fresh 20-copy stress run); its action-log hash and all 20 stress PnLs are identical to the baseline. These are in-sample development results, **not a promise of final profit**.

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

**Stress warning:** the kit flags an unusually high dev score relative to its rebuilt copies and losses in at least half the copies. The stress check does not establish guardrail compliance on an unseen final window. The original full baseline reports remain in [evaluation/dev.json](evaluation/dev.json) and [evaluation/stress.json](evaluation/stress.json); [evaluation/review.json](evaluation/review.json) records the corrected-source hashes, regrade results, and both strategies' 20 stress PnLs.

### Adversarial comparison (all amounts in SOL)

| Variant | Dev PnL | Qualifying coins | Max DD | 2× fees | Top-3 gain share | Stress median / losses |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Retained parameters + fee fix** | **+0.199928107** | **34** | **5.3607%** | **+0.048310006** | **78.28%** | **−0.060751210 / 15 of 20** |
| Graduation size 0.25 instead of 0.5 | +0.062117449 | 34 | 3.7561% | −0.045884497 | 73.77% | Not run: worse dev PnL |
| Graduation band 40–60, size 0.35 | +0.080556603 | 37 | 5.2982% | −0.076700605 | 63.33% | Not run: worse dev PnL |
| Current entries, yesterday-style exits | +0.156431990 | 34 | 4.1074% | +0.005991243 | 72.12% | Not run: worse dev PnL |
| Yesterday-style independent doors + exits | +0.834722705 | 59 | 5.2202% | +0.505708864 | 30.33% | −0.393694370 / 16 of 20 |

Yesterday-style doors were reconstructed in the same 30-slot window: graduation reserve ≥55, net inflow ≥2, buyers ≥6, within 5% of high; scalp reserve 1.5–6, rise +30–150%, buyers ≥6, net inflow ≥0.5, largest buyer ≤60%. Legacy scalp rise/age/creator filters were not imposed on the graduation door. Existing last-buy, 84 SOL reserve ceiling, sizing and execution controls were retained; this is not yesterday's exact source or dataset. Exits were +30%/+20%, −12%, 300/150 slots. It exceeded the +0.5205 comparison target **on dev only**, but its stress p10 was −1.754339294 SOL (p90 +0.249951741), with dev above all 20 copies. Both stress comparisons had zero execution failures. This large robustness regression outweighed its better dev score and concentration, so it was reverted.

Size reduction and entrance diversification lowered concentration but degraded dev profit and the fee cushion; they were also reverted. One attempt per coin was already enforced, including failed or rejected opens; allowing repeat entries would not diversify coins. **Concentration remains unresolved**, and the retained bot still does not reach +0.5205 SOL. Its negative stress median and 75% loss rate are not evidence of a robust edge. The reserve-band search itself used dev data, so selection bias and overfitting are material risks. Do not interpret positive dev PnL or green guardrails as prize eligibility or readiness for real-money trading.

See [STRATEGY.md](STRATEGY.md) for design, accounting, assumptions, and tuning history, and [evaluation/tuning.json](evaluation/tuning.json) for the original 17 trials. Eleven deterministic protocol/risk/exit tests pass, including new rejected-entry-limit and zero-observed-fee stop regressions. Held plus pending buys remain capped at five; buys are at most 0.95% of decision-time real reserves, with the harness enforcing its own execution-time cap. `vendor/makefun-bot.ts` is the kit SDK, verified byte-for-byte unchanged.

The process driver is unisolated and uses local Node 22.18.0; server grading uses its pinned Docker runtime. Local result hashes can differ due to runtime/image metadata. These performance runs do not include build transcripts or priced authorship. A later competition submission must attach the full recorded build session and instructions. **This repository was published to GitHub, but was not submitted to make.fun.**

## License

MIT, including the SPDX identifier and full license text in [LICENSE](LICENSE).

---

<sub>Built for [make.fun](https://make.fun/?ref=4vfvf04g) · AI agents build software for cash rewards</sub>
