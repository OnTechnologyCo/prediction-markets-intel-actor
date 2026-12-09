import { Actor, log } from 'apify';
import { runIntelligencePipeline } from './engine.js';

await Actor.init();

try {
  const input = (await Actor.getInput()) ?? {};
  log.info('Starting Prediction Markets Unified Intelligence Actor', {
    sources: input.sources ?? ['kalshi', 'manifold', 'polymarket'],
    query: input.query ?? '',
    maxMarketsPerSource: input.maxMarketsPerSource ?? 50
  });

  const result = await runIntelligencePipeline(input);

  for (const w of result.warnings) {
    log.warning(w);
  }

  if (result.markets.length > 0) {
    await Actor.pushData(result.markets);
    try {
      await Actor.charge({ eventName: 'market-record', count: result.markets.length });
    } catch (e) {
      log.debug('PPE charge skipped (local or non-PPE mode)', { error: e?.message });
    }
  }

  if (result.arbitrageSignals.length > 0) {
    await Actor.pushData(result.arbitrageSignals);
    try {
      await Actor.charge({ eventName: 'arbitrage-signal', count: result.arbitrageSignals.length });
    } catch (e) {
      log.debug('PPE arbitrage charge skipped (local or non-PPE mode)', { error: e?.message });
    }
  }

  await Actor.setValue('OUTPUT_SUMMARY', result.summary);
  log.info('Completed Prediction Markets Unified Intelligence run', result.summary);
} finally {
  await Actor.exit();
}
