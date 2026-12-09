import assert from 'node:assert/strict';
import {
  normalizeKalshi,
  normalizeManifold,
  normalizePolymarket,
  detectArbitrageSignals,
  runIntelligencePipeline
} from './src/engine.js';

// 1. Unit tests for all 3 normalizers + cross-venue arbitrage detection
const k = normalizeKalshi({
  ticker: 'KXFED-26DEC',
  event_ticker: 'KXFED',
  title: 'Will Federal Reserve cut interest rates in December 2026?',
  status: 'active',
  yes_bid_dollars: '0.6000',
  yes_ask_dollars: '0.6400',
  last_price_dollars: '0.6200',
  volume_fp: '125000',
  volume_24h_fp: '18500',
  open_interest_fp: '42000',
  close_time: '2026-12-18T19:00:00Z'
});
assert.equal(k.source, 'kalshi');
assert.equal(k.yesProb, 0.62);
assert.equal(k.spread, 0.04);
assert.equal(k.volume, 125000);

const m = normalizeManifold({
  id: 'mf-123',
  question: 'Will Federal Reserve cut interest rates in December 2026?',
  probability: 0.75,
  volume: 9500,
  volume24Hours: 1200,
  totalLiquidity: 3400,
  outcomeType: 'BINARY',
  isResolved: false,
  url: 'https://manifold.markets/test/fed-cut-dec-2026'
});
assert.equal(m.source, 'manifold');
assert.equal(m.yesProb, 0.75);

const p = normalizePolymarket({
  id: 'pm-999',
  slug: 'fed-rate-cut-december-2026',
  question: 'Federal Reserve cut interest rates December 2026?',
  outcomePrices: '["0.68","0.32"]',
  bestBid: '0.67',
  bestAsk: '0.69',
  volumeNum: 550000,
  liquidityNum: 90000,
  active: true,
  closed: false
});
assert.equal(p.source, 'polymarket');
assert.equal(p.yesProb, 0.68);
assert.equal(p.spread, 0.02);

const signals = detectArbitrageSignals([k, m, p], { minDivergencePct: 5 });
assert.ok(signals.length >= 2, `Expected >=2 cross-venue signals, got ${signals.length}`);
assert.equal(signals[0].divergencePct, 13);
assert.equal(signals[0].buyYesSource, 'kalshi');
assert.equal(signals[0].sellYesSource, 'manifold');
console.log('TEST 1 (Unit Normalizers + Arbitrage Detector): PASS | signals=', signals.length, 'topGap=', signals[0].divergencePct + '%');

// 2. Live HTTP Integration Test against Kalshi + Manifold + graceful Polymarket handling
const live = await runIntelligencePipeline({
  sources: ['kalshi', 'manifold', 'polymarket'],
  maxMarketsPerSource: 10,
  excludeParlays: false,
  detectArbitrage: true
});
assert.ok(live.summary.sources.kalshi.ok, 'Kalshi live API must succeed');
assert.ok(live.summary.sources.manifold.ok, 'Manifold live API must succeed');
assert.ok(live.summary.totalMarkets >= 10, `Expected >=10 live markets, got ${live.summary.totalMarkets}`);
console.log(
  'TEST 2 (Live Multi-Venue Integration): PASS | totalMarkets=',
  live.summary.totalMarkets,
  '| kalshi=', live.summary.sources.kalshi.kept,
  '| manifold=', live.summary.sources.manifold.kept,
  '| polymarket=', live.summary.sources.polymarket.ok ? live.summary.sources.polymarket.kept : 'graceful-fallback',
  '| warnings=', live.warnings.length
);
