# Prediction Markets Unified Intelligence (Kalshi · Manifold · Polymarket)

Extract **normalized, real-time prediction market odds, bid/ask spreads, trading volume, liquidity, and cross-venue arbitrage signals** across **Kalshi**, **Manifold Markets**, and **Polymarket** in a single fast API call.

Built for **quant traders, AI agents, macro researchers, and forecasting dashboards** — powered by pure HTTP JSON ingestion (zero headless browsers, zero proxies) for millisecond latency and predictable Pay-Per-Event pricing.

## Pay-Per-Event Pricing (No Monthly Subscription)
| Event | Price | Example Cost |
|---|---|---|
| `market-record` | **$0.002 / market** | **$2.00 per 1,000 normalized markets** |
| `arbitrage-signal` | **$0.005 / signal** | Only charged when a cross-venue probability gap is detected |

## What You Get
1. **Unified Multi-Venue Schema** — Compare CFTC-regulated **Kalshi**, **Polymarket**, and **Manifold Markets** side-by-side without maintaining 3 different API clients.
2. **Automatic Parlay Filtering** — Optionally exclude Kalshi multi-leg MVE parlays (`excludeParlays: true`) to focus on clean single-event contracts.
3. **Cross-Venue Arbitrage & Divergence Detection** — Automatically matches semantically overlapping questions across venues (token Jaccard similarity) and surfaces actionable YES probability gaps (`buyYesSource` vs `sellYesSource`).
4. **Resilient Per-Venue Execution** — Graceful per-venue fallback ensures partial outages never fail your entire scheduled pipeline.

## Sample Output — Normalized Market Record
```json
{
  "recordType": "market",
  "source": "kalshi",
  "marketId": "KXFED-26DEC",
  "title": "Will Federal Reserve cut interest rates in December 2026?",
  "status": "active",
  "outcomeType": "BINARY",
  "isParlay": false,
  "yesProb": 0.62,
  "noProb": 0.38,
  "yesBid": 0.6,
  "yesAsk": 0.64,
  "spread": 0.04,
  "volume": 125000,
  "volume24h": 18500,
  "liquidity": 42000,
  "closeTime": "2026-12-18T19:00:00.000Z",
  "url": "https://kalshi.com/markets/kxfed",
  "fetchedAt": "2026-12-09T15:00:00.000Z"
}
```

## Sample Output — Cross-Venue Arbitrage Signal
```json
{
  "recordType": "arbitrage_signal",
  "similarityScore": 0.8571,
  "divergencePct": 13,
  "buyYesSource": "kalshi",
  "buyYesMarketId": "KXFED-26DEC",
  "buyYesProb": 0.62,
  "sellYesSource": "manifold",
  "sellYesMarketId": "mf-123",
  "sellYesProb": 0.75,
  "detectedAt": "2026-12-09T15:00:00.000Z"
}
```

## Input Parameters
- `sources` (`array`, default `["kalshi", "manifold", "polymarket"]`): Venues to query.
- `query` (`string`, optional): Case-insensitive keyword filter (e.g. `Fed`, `Bitcoin`, `Election`, `AI`).
- `maxMarketsPerSource` (`integer`, default `50`, max `200`): Markets fetched per venue.
- `minVolume` (`number`, default `0`): Filter out low-volume markets.
- `excludeParlays` (`boolean`, default `true`): Filter out Kalshi multi-event parlays.
- `detectArbitrage` (`boolean`, default `true`): Emit cross-venue probability divergence signals.
- `minDivergencePct` (`number`, default `5`): Minimum probability gap (percentage points) to trigger a signal.

## License
MIT © OnTechnologyCo
