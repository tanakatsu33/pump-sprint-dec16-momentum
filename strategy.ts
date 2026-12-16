import type { Bot, BotState, Batch, OrderInput } from './vendor/makefun-bot.ts';
import type { Settings } from './params.ts';

type Observation = { slot: number; price: number; volume: number; buy: boolean; user: string };
type Journal = { tape: Observation[]; attempts: number; nextEntry: number; feeBps: bigint; creatorFeeBps: bigint;
  creator: string; creatorBought: number; creatorSold: boolean }; 
type TradePlan = { opened: number; graduation: boolean; closing: boolean; txPaid: bigint };
const SOL = 1_000_000_000;

// The strategy has no external data, mint allowlist, randomness, or wall-clock inputs.
export function buildTrader(p: Settings): Bot {
  const journals = new Map<string, Journal>();
  const plans = new Map<string, TradePlan>();
  function journal(mint: string): Journal {
    let j = journals.get(mint);
    if (!j) {
      j = { tape: [], attempts: 0, nextEntry: 0, feeBps: 95n, creatorFeeBps: 30n,
        creator: '', creatorBought: 0, creatorSold: false };
      journals.set(mint, j);
    }
    return j;
  }

  return {
    onBatch(s: BotState, b: Batch): OrderInput[] {
      const touched = new Set<string>();
      for (const event of b.events) {
        if (event.event === 'CreateEvent') journal(event.mint).creator = event.creator;
        if (event.event !== 'TradeEvent') continue;
        const j = journal(event.mint);
        if (event.user === j.creator) {
          if (event.is_buy) j.creatorBought += Number(event.quote_amount) / SOL;
          else j.creatorSold = true;
        }
        // Match harness feesFor(): zero protocol bps means both rates fall back.
        const observed = BigInt(event.fee_basis_points) > 0n;
        j.feeBps = BigInt(observed ? event.fee_basis_points : s.hello.fees.protocol_bps_fallback);
        j.creatorFeeBps = BigInt(observed ? event.creator_fee_basis_points : s.hello.fees.creator_bps_fallback);
        j.tape.push({ slot: event.slot,
          price: Number(event.virtual_quote_reserves) / Number(event.virtual_token_reserves),
          volume: Number(event.quote_amount) / SOL, buy: event.is_buy, user: event.user });
        // Preserve one anchor just outside the lookback to measure the whole window's return.
        let obsolete = 0;
        while (obsolete + 1 < j.tape.length && j.tape[obsolete + 1].slot < b.slot - p.window) obsolete++;
        if (obsolete) j.tape.splice(0, obsolete);
        touched.add(event.mint);
      }
      const busy = new Set<string>();
      for (const pending of s.pending.values()) busy.add(pending.order.mint);
      for (const fill of b.fills) {
        const plan = plans.get(fill.mint);
        if (!plan) continue;
        if (fill.status !== 'rejected') plan.txPaid += BigInt(fill.tx_fee_lamports);
        if (fill.side === 'buy' && fill.status === 'filled') plan.opened = fill.slot;
      }
      for (const [mint] of plans) {
        if (!s.positions.has(mint) && !busy.has(mint)) {
          plans.delete(mint);
          journal(mint).nextEntry = b.slot + p.cooldown;
        }
      }

      const orders: OrderInput[] = [];
      const tx = s.txFeeLamports();
      const marks = new Map(b.marks.map(mark => [mark.mint, mark]));
      // Full liquidation value: constant-product impact, real liquidity, curve fees, and tx fees.
      for (const [mint, position] of s.positions) {
        const plan = plans.get(mint);
        const c = s.curves.get(mint);
        if (!plan || !c || c.complete || busy.has(mint)) continue;
        const mark = marks.get(mint);
        const vq = mark ? BigInt(mark.virtual_quote_reserves) : c.virtual_quote_reserves;
        const vt = mark ? BigInt(mark.virtual_token_reserves) : c.virtual_token_reserves;
        const rq = mark ? BigInt(mark.real_quote_reserves) : c.real_quote_reserves;
        if (vt + position.token_amount === 0n) continue;
        let gross = position.token_amount * vq / (vt + position.token_amount);
        if (gross > rq) gross = rq;
        const j = journal(mint);
        const value = gross - (gross * j.feeBps + 9999n) / 10000n
          - (gross * j.creatorFeeBps + 9999n) / 10000n - tx;
        const basis = position.cost_lamports + plan.txPaid;
        const profit = plan.graduation ? p.graduationProfit : p.scalpProfit;
        const stop = plan.graduation ? p.graduationStop : p.scalpStop;
        const hold = plan.graduation ? p.graduationHold : p.scalpHold;
        const gain = Number(value - basis) / Number(basis);
        if (gain >= profit || gain <= -stop || b.slot - plan.opened >= hold) plan.closing = true;
        // A failed exit remains latched: retry after the fill report, never duplicate in flight.
        if (plan.closing && orders.length < s.hello.caps.max_orders_per_batch) {
          orders.push({ side: 'sell', mint, token_amount: position.token_amount, max_slippage_bps: 10000 });
        }
      }

      const candidates: { mint: string; graduation: boolean; score: number }[] = [];
      for (const mint of touched) {
        if (s.positions.has(mint) || busy.has(mint) || plans.has(mint)) continue;
        const c = s.curves.get(mint)!;
        const j = journal(mint);
        if (c.complete || j.attempts >= p.maxEntries || b.slot < j.nextEntry) continue;
        const reserve = Number(c.real_quote_reserves) / SOL;
        if (reserve < p.minReserve || reserve > 84) continue;
        const tape = j.tape;
        if (tape.length === 0) continue;
        const last = tape[tape.length - 1];
        if (!last.buy) continue;
        let volume = 0, net = 0, high = 0, count = 0;
        const buyers = new Set<string>();
        const boughtBy = new Map<string, number>();
        let bought = 0;
        for (const obs of tape) {
          if (obs.slot < b.slot - p.window) continue;
          volume += obs.volume;
          net += obs.buy ? obs.volume : -obs.volume;
          high = Math.max(high, obs.price);
          count++;
          if (obs.buy) {
            buyers.add(obs.user);
            bought += obs.volume;
            boughtBy.set(obs.user, (boughtBy.get(obs.user) ?? 0) + obs.volume);
          }
        }
        const rise = last.price / tape[0].price - 1;
        const graduationZone = reserve >= p.graduationReserve && reserve <= p.maxGraduationReserve
          && net >= p.graduationFlow
          && rise >= p.graduationRise && rise <= p.graduationMaxRise;
        const age = c.created_slot === null ? -1 : b.slot - c.created_slot;
        const young = age >= p.minAge && age <= p.scalpMaxAge;
        const dispersed = Math.max(0, ...boughtBy.values()) <= bought * p.maxBuyerShare;
        const confirmed = young && !j.creatorSold && j.creatorBought <= p.maxCreatorBuy && dispersed
          && count >= p.minTrades && buyers.size >= p.minBuyers && last.price >= high * 0.98
          && volume >= p.minVolume && net >= p.minNetFlow && rise >= p.minRise && rise <= p.maxRise;
        const graduation = graduationZone && confirmed;
        const scalp = reserve <= p.maxScalpReserve && confirmed;
        if (!graduation && !scalp) continue;
        candidates.push({ mint, graduation, score: (graduation ? 2 : 0) + net / (1 + volume) + rise });
      }
      // Stable tie-breaking is explicit, independent of host locale.
      candidates.sort((a, b) => b.score - a.score || (a.mint < b.mint ? -1 : a.mint > b.mint ? 1 : 0));
      let open = s.committedPositionCount();
      let cash = s.freeCashLamports() - BigInt(orders.length) * tx;
      for (const candidate of candidates) {
        if (open >= Math.min(5, s.hello.caps.max_open_positions) || orders.length >= s.hello.caps.max_orders_per_batch) break;
        const { mint, graduation } = candidate;
        const desired = BigInt(Math.floor((graduation ? p.graduationSize : p.scalpSize) * SOL));
        // Leave 5% headroom for the simulator's own reserve perturbation.
        const cap = s.maxBuyLamports(mint) * BigInt(p.reserveSafetyBps) / 10000n;
        let amount = desired < cap ? desired : cap;
        if (amount > cash - tx) amount = cash - tx;
        if (amount < 10_000_000n) continue;
        orders.push({ side: 'buy', mint, quote_lamports: amount, max_slippage_bps: p.buySlippageBps });
        plans.set(mint, { opened: b.slot, graduation, closing: false, txPaid: 0n });
        journal(mint).attempts++;
        cash -= amount + tx;
        open++;
      }
      return orders;
    },
  };
}
