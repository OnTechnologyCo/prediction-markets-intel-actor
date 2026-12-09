const STOPWORDS = new Set([
  'will', 'the', 'be', 'in', 'on', 'at', 'to', 'of', 'by', 'for', 'a', 'an',
  'is', 'are', 'or', 'and', 'before', 'after', 'during', 'this', 'that', 'with',
  'from', 'as', 'into', 'over', 'under', 'yes', 'no'
]);

const DEFAULT_HEADERS = {
  'User-Agent': 'PredictionMarketsIntelActor/1.0 (+https://apify.com)',
  'Accept': 'application/json'
};

function toNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round4(v) {
  return v === null || v === undefined ? null : Math.round(v * 10000) / 10000;
}

function toIso(v) {
  if (!v) return null;
  if (typeof v === 'number') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
}

export function normalizeKalshi(raw, fetchedAt = new Date().toISOString()) {
  const yesBid = toNum(raw.yes_bid_dollars ?? (raw.yes_bid != null ? raw.yes_bid / 100 : null));
  const yesAsk = toNum(raw.yes_ask_dollars ?? (raw.yes_ask != null ? raw.yes_ask / 100 : null));
  const lastPrice = toNum(raw.last_price_dollars ?? (raw.last_price != null ? raw.last_price / 100 : null));
  let yesProb = lastPrice;
  if ((yesProb === null || yesProb === 0) && yesBid !== null && yesAsk !== null && (yesBid > 0 || yesAsk > 0)) {
    yesProb = (yesBid + yesAsk) / 2;
  }
  const spread = (yesBid !== null && yesAsk !== null && yesAsk >= yesBid) ? round4(yesAsk - yesBid) : null;
  const isParlay = Array.isArray(raw.mve_selected_legs) && raw.mve_selected_legs.length > 0;
  const ticker = String(raw.ticker || '');
  const eventTicker = String(raw.event_ticker || ticker).toLowerCase();

  return {
    recordType: 'market',
    source: 'kalshi',
    marketId: ticker,
    title: String(raw.title || raw.yes_sub_title || ticker).trim(),
    status: String(raw.status || 'active').toLowerCase(),
    outcomeType: String(raw.market_type || 'binary').toUpperCase(),
    isParlay,
    yesProb: round4(yesProb),
    noProb: yesProb !== null ? round4(Math.max(0, Math.min(1, 1 - yesProb))) : null,
    yesBid: round4(yesBid),
    yesAsk: round4(yesAsk),
    spread,
    volume: toNum(raw.volume_fp ?? raw.volume) ?? 0,
    volume24h: toNum(raw.volume_24h_fp ?? raw.volume_24h) ?? 0,
    liquidity: toNum(raw.open_interest_fp ?? raw.liquidity_dollars ?? raw.liquidity) ?? 0,
    closeTime: toIso(raw.close_time || raw.expected_expiration_time),
    url: `https://kalshi.com/markets/${encodeURIComponent(eventTicker)}`,
    fetchedAt
  };
}

export function normalizeManifold(raw, fetchedAt = new Date().toISOString()) {
  const yesProb = toNum(raw.probability);
  return {
    recordType: 'market',
    source: 'manifold',
    marketId: String(raw.id || ''),
    title: String(raw.question || '').trim(),
    status: raw.isResolved ? 'resolved' : 'active',
    outcomeType: String(raw.outcomeType || 'BINARY').toUpperCase(),
    isParlay: false,
    yesProb: round4(yesProb),
    noProb: yesProb !== null ? round4(Math.max(0, Math.min(1, 1 - yesProb))) : null,
    yesBid: null,
    yesAsk: null,
    spread: null,
    volume: toNum(raw.volume) ?? 0,
    volume24h: toNum(raw.volume24Hours) ?? 0,
    liquidity: toNum(raw.totalLiquidity) ?? 0,
    closeTime: toIso(raw.closeTime),
    url: String(raw.url || `https://manifold.markets/market/${raw.slug || raw.id}`),
    fetchedAt
  };
}

export function normalizePolymarket(raw, fetchedAt = new Date().toISOString()) {
  let prices = raw.outcomePrices;
  if (typeof prices === 'string') {
    try { prices = JSON.parse(prices); } catch { prices = []; }
  }
  const yesProb = Array.isArray(prices) && prices.length > 0 ? toNum(prices[0]) : toNum(raw.lastTradePrice);
  const noProb = Array.isArray(prices) && prices.length > 1
    ? toNum(prices[1])
    : (yesProb !== null ? Math.max(0, Math.min(1, 1 - yesProb)) : null);
  const bestBid = toNum(raw.bestBid);
  const bestAsk = toNum(raw.bestAsk);
  const spread = (bestBid !== null && bestAsk !== null && bestAsk >= bestBid) ? round4(bestAsk - bestBid) : toNum(raw.spread);
  const slug = raw.slug || raw.market_slug || raw.id;

  return {
    recordType: 'market',
    source: 'polymarket',
    marketId: String(raw.id || raw.conditionId || ''),
    title: String(raw.question || raw.title || '').trim(),
    status: raw.closed ? 'closed' : (raw.active === false ? 'inactive' : 'active'),
    outcomeType: 'BINARY',
    isParlay: false,
    yesProb: round4(yesProb),
    noProb: round4(noProb),
    yesBid: round4(bestBid),
    yesAsk: round4(bestAsk),
    spread: round4(spread),
    volume: toNum(raw.volumeNum ?? raw.volume) ?? 0,
    volume24h: toNum(raw.volume24hr ?? raw.volume24h) ?? 0,
    liquidity: toNum(raw.liquidityNum ?? raw.liquidity) ?? 0,
    closeTime: toIso(raw.endDate || raw.end_date_iso),
    url: `https://polymarket.com/event/${encodeURIComponent(String(slug || ''))}`,
    fetchedAt
  };
}

async function fetchJson(url, timeoutMs = 12000) {
  const res = await fetch(url, {
    headers: DEFAULT_HEADERS,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

export async function fetchKalshiMarkets(limit = 50, excludeParlays = true) {
  const fetchLimit = Math.min(200, excludeParlays ? Math.max(limit * 2, 100) : limit);
  const url = `https://api.elections.kalshi.com/trade-api/v2/markets?limit=${fetchLimit}&status=open`;
  const data = await fetchJson(url);
  const rows = Array.isArray(data.markets) ? data.markets : [];
  const fetchedAt = new Date().toISOString();
  let normalized = rows.map((r) => normalizeKalshi(r, fetchedAt));
  if (excludeParlays) {
    normalized = normalized.filter((m) => !m.isParlay);
  }
  return normalized.slice(0, limit);
}

export async function fetchManifoldMarkets(limit = 50, query = '') {
  const safeLimit = Math.min(200, Math.max(1, limit));
  const url = query
    ? `https://api.manifold.markets/v0/search-markets?term=${encodeURIComponent(query)}&limit=${safeLimit}&filter=open`
    : `https://api.manifold.markets/v0/markets?limit=${safeLimit}`;
  const rows = await fetchJson(url);
  const fetchedAt = new Date().toISOString();
  return (Array.isArray(rows) ? rows : []).map((r) => normalizeManifold(r, fetchedAt)).slice(0, limit);
}

export async function fetchPolymarketMarkets(limit = 50) {
  const safeLimit = Math.min(200, Math.max(1, limit));
  const url = `https://gamma-api.polymarket.com/markets?limit=${safeLimit}&active=true&closed=false`;
  const rows = await fetchJson(url);
  const fetchedAt = new Date().toISOString();
  return (Array.isArray(rows) ? rows : []).map((r) => normalizePolymarket(r, fetchedAt)).slice(0, limit);
}

export function tokenizeTitle(title) {
  const tokens = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  return new Set(tokens);
}

export function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function filterMarkets(markets, { query = '', minVolume = 0, excludeParlays = true } = {}) {
  const q = String(query || '').trim().toLowerCase();
  return markets.filter((m) => {
    if (excludeParlays && m.isParlay) return false;
    if ((m.volume ?? 0) < (minVolume ?? 0)) return false;
    if (q && !m.title.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function detectArbitrageSignals(markets, { minDivergencePct = 5, minSimilarity = 0.45 } = {}) {
  const eligible = markets
    .filter((m) => m.yesProb !== null && m.yesProb > 0 && m.yesProb < 1)
    .map((m) => ({ market: m, tokens: tokenizeTitle(m.title) }))
    .filter((x) => x.tokens.size >= 2);

  const signals = [];
  const minDiff = Math.max(0.01, (minDivergencePct || 5) / 100);

  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      const a = eligible[i];
      const b = eligible[j];
      if (a.market.source === b.market.source) continue;
      const sim = jaccardSimilarity(a.tokens, b.tokens);
      if (sim < minSimilarity) continue;
      const diff = Math.abs(a.market.yesProb - b.market.yesProb);
      if (diff < minDiff) continue;
      const buyYesVenue = a.market.yesProb < b.market.yesProb ? a.market : b.market;
      const sellYesVenue = a.market.yesProb < b.market.yesProb ? b.market : a.market;

      signals.push({
        recordType: 'arbitrage_signal',
        similarityScore: round4(sim),
        divergencePct: Math.round(diff * 10000) / 100,
        buyYesSource: buyYesVenue.source,
        buyYesMarketId: buyYesVenue.marketId,
        buyYesProb: buyYesVenue.yesProb,
        buyYesTitle: buyYesVenue.title,
        buyYesUrl: buyYesVenue.url,
        sellYesSource: sellYesVenue.source,
        sellYesMarketId: sellYesVenue.marketId,
        sellYesProb: sellYesVenue.yesProb,
        sellYesTitle: sellYesVenue.title,
        sellYesUrl: sellYesVenue.url,
        detectedAt: new Date().toISOString()
      });
    }
  }

  return signals.sort((x, y) => y.divergencePct - x.divergencePct);
}

export async function runIntelligencePipeline(input = {}) {
  const sources = Array.isArray(input.sources) && input.sources.length > 0
    ? input.sources
    : ['kalshi', 'manifold', 'polymarket'];
  const query = String(input.query || '').trim();
  const maxMarketsPerSource = Math.min(200, Math.max(1, Number(input.maxMarketsPerSource || 50)));
  const minVolume = Math.max(0, Number(input.minVolume || 0));
  const excludeParlays = input.excludeParlays !== false;
  const detectArbitrage = input.detectArbitrage !== false;
  const minDivergencePct = Number(input.minDivergencePct || 5);

  const allMarkets = [];
  const warnings = [];
  const sourceStats = {};

  for (const src of sources) {
    try {
      let rows = [];
      if (src === 'kalshi') {
        rows = await fetchKalshiMarkets(maxMarketsPerSource, excludeParlays);
      } else if (src === 'manifold') {
        rows = await fetchManifoldMarkets(maxMarketsPerSource, query);
      } else if (src === 'polymarket') {
        rows = await fetchPolymarketMarkets(maxMarketsPerSource);
      } else {
        warnings.push(`Unknown source ignored: ${src}`);
        continue;
      }
      const filtered = filterMarkets(rows, { query, minVolume, excludeParlays });
      sourceStats[src] = { fetched: rows.length, kept: filtered.length, ok: true };
      allMarkets.push(...filtered);
    } catch (err) {
      const msg = `${src} fetch failed: ${err?.message || String(err)}`;
      warnings.push(msg);
      sourceStats[src] = { fetched: 0, kept: 0, ok: false, error: msg };
    }
  }

  const arbitrageSignals = detectArbitrage
    ? detectArbitrageSignals(allMarkets, { minDivergencePct })
    : [];

  return {
    markets: allMarkets,
    arbitrageSignals,
    warnings,
    summary: {
      totalMarkets: allMarkets.length,
      totalArbitrageSignals: arbitrageSignals.length,
      sources: sourceStats,
      query,
      generatedAt: new Date().toISOString()
    }
  };
}
