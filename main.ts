import { runBot } from './vendor/makefun-bot.ts';
import { buildTrader } from './strategy.ts';
import { settings } from './params.ts';

await runBot(buildTrader(settings));
