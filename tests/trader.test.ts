import test from 'node:test';
import assert from 'node:assert/strict';
import { BotState, runBot } from '../vendor/makefun-bot.ts';
import type { Hello, Batch, ChainEvent, OrderInput } from '../vendor/makefun-bot.ts';
import { buildTrader } from '../strategy.ts';
import { settings } from '../params.ts';

const mint = '11111111111111111111111111111111';
const hello: Hello = {
  type: 'hello', protocol: 'agent-fun/replay/v2', seed: '1',
  universe: { program: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', quote: 'SOL',
    mayhem: 'excluded', exclude_cashback: true, sample: { hash: 'sha256', modulus: 1, residue: 0 } },
  capital: { lamports: '10000000000' },
  caps: { max_open_positions: 5, max_order_bps_of_real_reserve: 100,
    max_orders_per_batch: 16, shorts: false, leverage: false },
  latency_slots: 2,
  fees: { protocol_bps_fallback: 95, creator_bps_fallback: 30,
    base_fee_lamports: '5000', priority_fee_lamports: '100000', failed_tx_bps: 200 },
};
function batch(slot: number, events: ChainEvent[] = []): Batch {
  return { type: 'batch', seq: slot, slot, events, marks: [], fills: [],
    account: { cash_lamports: hello.capital.lamports, positions: [] } };
}
function fixture(reserve = 5) {
  const create = { event: 'CreateEvent', mint, creator: 'creator', slot: 0,
    virtual_quote_reserves: '30000000000', virtual_token_reserves: '1000000000',
    real_token_reserves: '793100000' } as ChainEvent;
  const ticks = [0, 0.07, 0.14, 0.21, 0.28, 0.35].map((up, i) => ({
    event: 'TradeEvent', mint, slot: 200 + i * 2, is_buy: true,
    user: `buyer${i}`, quote_amount: '500000000', sol_amount: '500000000',
    virtual_quote_reserves: String(Math.floor((30 + reserve) * (1 + up) * 1e9)),
    virtual_token_reserves: '1000000000', real_quote_reserves: String(Math.floor(reserve * 1e9)),
    real_token_reserves: '500000000', fee_basis_points: '95', creator_fee_basis_points: '30',
  })) as ChainEvent[];
  return [batch(0, [create]), batch(210, ticks)];
}
async function entered(reserve = 5) {
  const s = new BotState(hello), bot = buildTrader(settings);
  let inputs: readonly OrderInput[] = [];
  for (const b of fixture(reserve)) {
    s.applyBatch(b);
    inputs = (await bot.onBatch(s, b)) || [];
    s.recordOrders(s.toOrders(inputs));
  }
  return { s, bot, inputs };
}

test('momentum entry reserves cash, obeys reserve cap, never duplicates pending buy', async () => {
  const { s, bot, inputs } = await entered();
  assert.equal(inputs.length, 1);
  const order = inputs[0];
  assert.equal(order.side, 'buy');
  if (order.side !== 'buy') return;
  assert.ok(BigInt(order.quote_lamports) >= 10_000_000n);
  assert.ok(BigInt(order.quote_lamports) <= s.maxBuyLamports(mint));
  assert.ok(s.freeCashLamports() < s.cash);
  const b = fixture()[1]; b.seq++; s.applyBatch(b);
  assert.deepEqual(await bot.onBatch(s, b), []);
});

test('graduation starts at 55 SOL; scalp ends at 6 SOL; middle reserves are avoided', async () => {
  for (const reserve of [1.5, 6, 55, 84]) assert.equal((await entered(reserve)).inputs.length, 1);
  for (const reserve of [1.49, 6.01, 20, 54.99, 84.01]) assert.equal((await entered(reserve)).inputs.length, 0);
});

test('graduation door is independent of scalp rise, age, creator and concentration', async () => {
  const s = new BotState(hello), bot = buildTrader(settings);
  const batches = fixture(60);
  batches[0].events[0].slot = 205;
  for (const e of batches[1].events) if (e.event === 'TradeEvent') {
    e.virtual_quote_reserves = '90000000000'; // Flat price: not a scalp.
    if (e.user === 'buyer0') { e.user = 'creator'; e.quote_amount = '10000000000'; }
  }
  for (const b of batches) {
    s.applyBatch(b);
    const orders = (await bot.onBatch(s, b)) || [];
    if (b.slot === 210) assert.equal(orders.length, 1);
  }
});

test('cash and scalp wallet-concentration filters reject uneconomic entries', async () => {
  for (const mode of ['cash', 'concentration']) {
    const s = new BotState(hello), bot = buildTrader(settings);
    for (const b of fixture()) {
      if (mode === 'cash') b.account.cash_lamports = '10000000';
      if (mode === 'concentration') {
        for (const e of b.events) if (e.event === 'TradeEvent') e.user = 'one-wallet';
      }
      s.applyBatch(b);
      assert.deepEqual(await bot.onBatch(s, b), [], mode);
    }
  }
});

test('open-position cap includes in-flight commitments', async () => {
  const s = new BotState({ ...hello, caps: { ...hello.caps, max_open_positions: 0 } });
  const bot = buildTrader(settings);
  for (const b of fixture()) {
    s.applyBatch(b);
    assert.deepEqual(await bot.onBatch(s, b), []);
  }
});

test('four pending buys permit exactly one additional position, then block the sixth', async () => {
  const s = new BotState(hello), bot = buildTrader(settings);
  s.recordOrders(s.toOrders(['2', '3', '4', '5'].map(char => ({
    side: 'buy', mint: char.repeat(32), quote_lamports: 10_000_000n, max_slippage_bps: 700,
  }))));
  for (const b of fixture()) {
    s.applyBatch(b);
    const orders = (await bot.onBatch(s, b)) || [];
    s.recordOrders(s.toOrders(orders));
  }
  assert.equal(s.committedPositionCount(), 5);
  const another = fixture().map(b => ({ ...b,
    events: b.events.map(e => ({ ...e, mint: '6'.repeat(32) })),
  }));
  for (const b of another) {
    s.applyBatch(b);
    assert.deepEqual(await bot.onBatch(s, b), []);
  }
});

for (const [label, tokens, cost, slot] of [
  ['take profit', '20000000', '100000000', 213],
  ['stop loss', '2000000', '150000000', 213],
  ['maximum holding time', '2000000', '100000000', 363],
] as const) {
  test(`${label}: sell whole position and retry failed exits`, async () => {
    const { s, bot } = await entered();
    const pending = [...s.pending.values()][0].order;
    const b = batch(slot);
    b.fills = [{ client_id: pending.client_id, mint, side: 'buy', status: 'filled', reason: null,
      decided_slot: 210, slot: 212, quote_lamports: cost, token_amount: tokens,
      fee_lamports: '1000000', tx_fee_lamports: '105000', fee_fallback: false }];
    b.account.positions = [{ mint, token_amount: tokens, cost_lamports: cost }];
    s.applyBatch(b);
    const orders = (await bot.onBatch(s, b)) || [];
    assert.equal(orders.length, 1);
    assert.equal(orders[0].side, 'sell');
    const wire = s.toOrders(orders); s.recordOrders(wire);
    const waiting = { ...b, seq: slot + 1, slot: slot + 1, fills: [] };
    s.applyBatch(waiting);
    assert.deepEqual(await bot.onBatch(s, waiting), []);
    const failed = { ...waiting, seq: slot + 3, slot: slot + 3,
      fills: [{ ...b.fills[0], client_id: wire[0].client_id, side: 'sell' as const,
        status: 'failed' as const, quote_lamports: '0', token_amount: '0' }] };
    s.applyBatch(failed);
    assert.equal(((await bot.onBatch(s, failed)) || []).length, 1);
  });
}

test('rejected buy consumes the sole per-mint attempt even after cooldown', async () => {
  const { s, bot } = await entered();
  const pending = [...s.pending.values()][0].order;
  const rejected = batch(212);
  rejected.fills = [{ client_id: pending.client_id, mint, side: 'buy', status: 'rejected',
    reason: 'test rejection', decided_slot: 210, slot: 212, quote_lamports: '0',
    token_amount: '0', fee_lamports: '0', tx_fee_lamports: '0', fee_fallback: false }];
  s.applyBatch(rejected);
  assert.deepEqual(await bot.onBatch(s, rejected), []);
  const later = fixture()[1]; later.slot += 1000; later.seq += 1000;
  later.events = later.events.map(e => ({ ...e, slot: e.slot + 1000 }));
  s.applyBatch(later);
  assert.deepEqual(await bot.onBatch(s, later), []);
});

test('zero observed fee rate uses hello fallback for the net stop decision', async () => {
  for (const fallback of [false, true]) {
    const s = new BotState(hello), bot = buildTrader(settings);
    for (const b of fixture()) {
      for (const e of b.events) if (e.event === 'TradeEvent') {
        // 1 bps is an explicit near-zero fee; zero activates the 95+30 bps fallback.
        e.fee_basis_points = fallback ? '0' : '1'; e.creator_fee_basis_points = '0';
      }
      s.applyBatch(b);
      s.recordOrders(s.toOrders((await bot.onBatch(s, b)) || []));
    }
    const pending = [...s.pending.values()][0].order;
    const b = batch(213);
    b.fills = [{ client_id: pending.client_id, mint, side: 'buy', status: 'filled', reason: null,
      decided_slot: 210, slot: 212, quote_lamports: '106000000', token_amount: '2000000',
      fee_lamports: '0', tx_fee_lamports: '105000', fee_fallback: fallback }];
    b.account.positions = [{ mint, token_amount: '2000000', cost_lamports: '106000000' }];
    s.applyBatch(b);
    const orders = (await bot.onBatch(s, b)) || [];
    assert.equal(orders.length, fallback ? 1 : 0);
    if (fallback) assert.equal(orders[0].side, 'sell');
  }
});

test('wire hello/batch/reply/done produces byte-identical output on repeated input', async () => {
  const messages = [hello, ...fixture(), { type: 'done', seq: 211, reason: 'end_of_data',
    account: { cash_lamports: '10000000000', positions: [] } }];
  async function run() {
    let output = '';
    async function* input() { for (const m of messages) yield JSON.stringify(m) + '\n'; }
    await runBot(buildTrader(settings), { input: input(), output: { write(text) { output += text; } } });
    return output;
  }
  const a = await run();
  assert.equal(a, await run());
  assert.equal(a.trim().split('\n').length, 2);
  assert.equal(JSON.parse(a.trim().split('\n')[1]).seq, 210);
});
