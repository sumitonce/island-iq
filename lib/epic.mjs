import { listingFields } from './intelligence/listing.mjs';
const BASE = 'https://api.fortnite.com/ecosystem/v1';
export const DOCS = BASE + '/docs';
const CDN = /^(?:[a-z0-9-]+\.)*(?:epicgames\.com|unrealengine\.com)$/i;
const DAY = 86400000;
const HOUR = 3600000;
export const CODE = /^\d{4}-\d{4}-\d{4}$/;
export const ISLAND_ID = /^(?:\d{4}-\d{4}-\d{4}|experience_[a-z0-9_]{1,50}|[a-z0-9]+(?:-[a-z0-9]+){0,5})$/;
export const SLUG = /^[a-z0-9-]{1,60}$/;
const promises = new Map();
const queue = [];
let activeRequests = 0;
let nextRequestAt = 0;

async function pauseBeforeRequest() {
  const start = Math.max(Date.now(), nextRequestAt);
  nextRequestAt = start + 95;
  if (start > Date.now()) await new Promise(resolve => setTimeout(resolve, start - Date.now()));
}

async function withSlot(action) {
  if (activeRequests >= 7) await new Promise(resolve => queue.push(resolve));
  else activeRequests++;
  try { return await action(); }
  finally {
    const next = queue.shift();
    if (next) next();
    else activeRequests--;
  }
}

class EpicError extends Error {
  constructor(status) {
    super(status === 404 ? 'Island or data not found' : 'Epic data temporarily unavailable');
    this.status = status;
  }
}

export async function cached(key, ttl, action) {
  const existing = promises.get(key);
  if (existing && existing.until > Date.now()) return existing.value;
  if (promises.size >= 2200) {
    for (const [entry, data] of promises) if (data.until <= Date.now()) promises.delete(entry);
    if (promises.size >= 2200) promises.delete(promises.keys().next().value);
  }
  const value = action().catch(error => {
    if (promises.get(key)?.value === value) promises.delete(key);
    throw error;
  });
  promises.set(key, { until: Date.now() + ttl * 1000, value });
  return value;
}

function epic(path, ttl = 300) {
  return cached(path, ttl, async () => {
    return withSlot(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await pauseBeforeRequest();
          const response = await fetch(BASE + path, { signal: AbortSignal.timeout(4500) });
          if (!response.ok) throw new EpicError(response.status);
          return await response.json();
        } catch (error) {
          if (attempt || (error.status && error.status < 500 && error.status !== 429)) throw error;
          await new Promise(resolve => setTimeout(resolve, 650 + Math.random() * 350));
        }
      }
    });
  });
}

const iso = ms => new Date(ms).toISOString();
const query = values => '?' + new URLSearchParams(Object.entries(values).filter(([, value]) => value != null)).toString();

function range(interval) {
  const step = interval === 'day' ? DAY : interval === 'hour' ? HOUR : 600000;
  const to = Math.floor(Date.now() / step) * step;
  const span = interval === 'day' ? 7 * DAY : interval === 'hour' ? DAY : HOUR;
  return { from: iso(to - span), to: iso(to) };
}

export const metadata = code => epic('/islands/' + code, 3600);
export const rankings = (slug, options = {}) => epic('/genres/' + slug + '/rankings' + query(options));
export const genres = () => epic('/genres', 3600).then(result => result.data);
export const islandMetrics = (code, interval) => epic('/islands/' + code + '/metrics/' + interval + query(range(interval)));
export const releasePage = (size, after) => epic('/islands' + query({ size, after }));
export const platformMetrics = interval => epic('/metrics/' + interval + query(range(interval)));

export function settled(result, fallback) {
  return result.status === 'fulfilled' ? result.value : fallback;
}

function metaValue(html, key) {
  const value = html.match(new RegExp('<meta[^>]*\\bproperty="' + key + '"[^>]*\\bcontent="([^"]+)"', 'i'))?.[1];
  return value?.replace(/&(?:amp|quot|#x27|#39|lt|gt);/g, entity => ({ '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&#39;': "'", '&lt;': '<', '&gt;': '>' }[entity])) || null;
}

const listingWarnings = new Set();
let listingCooldown = 0;
function logListingFailure(kind) {
  if (listingWarnings.has(kind)) return;
  listingWarnings.add(kind);
  console.warn('Fortnite public listing upstream:', kind);
}

export async function publicListing(code, creator) {
  if (!CODE.test(code) || !/^[a-z0-9_.-]{1,60}$/i.test(creator || '') || listingCooldown > Date.now()) return null;
  const key = 'public-listing:' + code + ':' + creator;
  return cached(key, 1800, async () => {
    if (listingCooldown > Date.now()) return null;
    const link = 'https://www.fortnite.com/@' + encodeURIComponent(creator) + '/' + code;
    for (const suffix of ['.data', '']) {
      try {
        const pageData = suffix ? '?_routes=routes%2F%24creatorCode.%24islandCode' : '';
        const response = await fetch(link + suffix + pageData, {
          redirect: 'follow', signal: AbortSignal.timeout(5500),
          headers: { 'accept-language': 'en-US', accept: suffix ? 'text/x-script, text/plain' : 'text/html' }
        });
        if (!response.ok || !new URL(response.url || link + suffix).pathname.endsWith('/' + code + suffix)) {
          logListingFailure((suffix || 'html') + ' HTTP ' + response.status);
          await response.body?.cancel();
          if (response.status === 403 && !suffix) {
            listingCooldown = Date.now() + 5 * 60_000;
            break;
          }
          continue;
        }
        const body = await response.text();
        const listing = listingFields(body, code);
        const image = listing.image || metaValue(body, 'og:image');
        const description = listing.description || metaValue(body, 'og:description');
        const url = image ? new URL(image) : null;
        const validImage = url?.protocol === 'https:' && CDN.test(url.hostname) && !url.pathname.includes('/webpack/');
        if (listing.publishedAt || validImage) {
          return { ...listing, image: validImage ? url.href : null, description: description?.startsWith('Come play in Fortnite.') ? null : description };
        }
        logListingFailure((suffix || 'html') + ' listing unavailable');
      } catch (error) {
        logListingFailure((suffix || 'html') + ' ' + (error.cause?.code || error.name || 'request failed'));
      }
    }
    return null;
  }).catch(() => null);
}

export async function listingFeed() {
  return cached('public-island-listing-feed', 300, async () => {
    const response = await fetch('https://raw.githubusercontent.com/sumitonce/island-iq/intelligence-data/listings.json', {
      signal: AbortSignal.timeout(4500), next: { revalidate: 300 }
    });
    if (!response.ok) return [];
    const payload = await response.json();
    return Array.isArray(payload.items) ? payload.items.filter(item => CODE.test(item.code)) : [];
  }).catch(() => []);
}

export async function islandArt(code, creator) {
  if (!CODE.test(code)) return null;
  const [direct, cachedListings] = await Promise.all([publicListing(code, creator), listingFeed()]);
  const archived = cachedListings.find(item => item.code === code);
  if (!direct) return archived?.listing || null;
  if (!archived) return direct;
  return {
    ...archived.listing, ...direct,
    publishedAt: direct.publishedAt || archived.listing.publishedAt,
    image: direct.image || archived.listing.image,
    concurrent: direct.concurrent ?? archived.listing.concurrent,
    observedAt: direct.concurrent != null ? direct.observedAt : archived.listing.observedAt,
    description: direct.description || archived.listing.description
  };
}

async function hydrate(row, withMetrics = false) {
  const item = await metadata(row.code || row.islandCode).catch(() => null);
  if (!item) return { ...row, code: row.islandCode || row.code, title: row.islandCode || row.code };
  if (!withMetrics) return { ...row, ...item };
  const metrics = await islandMetrics(item.code, 'day').catch(() => null);
  return { ...row, ...item, players: metricValue(metrics, 'uniquePlayers'), peak: metricValue(metrics, 'peakCCU'), series: metrics?.uniquePlayers };
}

async function withArt(item) {
  const art = await islandArt(item.code, item.creatorCode);
  return art ? { ...item, image: art.image } : item;
}

export function metricValue(metrics, key) {
  return metrics?.[key]?.at(-1)?.value ?? null;
}

async function overview() {
  const available = await genres();
  const results = await Promise.allSettled(available.map(async genre => {
    const current = await rankings(genre.slug, { size: 60 });
    const snapshot = current.meta.snapshot;
    if (!snapshot || !current.meta.snapshotAvailable) return null;
    const previous = await rankings(genre.slug, { size: 60, at: iso(Date.parse(snapshot) - DAY) }).catch(() => null);
    const baseline = previous?.meta.snapshotAvailable ? new Map(previous.data.map(row => [row.islandCode, row.rank])) : null;
    const now = new Map(current.data.map(row => [row.islandCode, row.rank]));
    const row = (entry, oldRank, rank) => ({ code: entry.islandCode, rank, oldRank, delta: oldRank != null && rank != null ? oldRank - rank : null, genre: genre.displayName, slug: genre.slug });
    return {
      ...genre, snapshot, total: current.meta.total, baselineAvailable: !!baseline,
      leaders: current.data.slice(0, 3).map(entry => row(entry, baseline?.get(entry.islandCode), entry.rank)),
      movements: current.data.filter(entry => baseline?.has(entry.islandCode)).map(entry => row(entry, baseline.get(entry.islandCode), entry.rank)),
      entrants: baseline ? current.data.slice(0, 18).filter(entry => !baseline.has(entry.islandCode)).map(entry => row(entry, null, entry.rank)) : [],
      exits: baseline ? previous.data.slice(0, 18).filter(entry => !now.has(entry.islandCode)).map(entry => row(entry, entry.rank, null)) : []
    };
  }));
  const groups = results.map(result => settled(result, null)).filter(Boolean);
  if (!groups.length) throw new EpicError(503);
  function unique(list) {
    const seen = new Set();
    return list.filter(item => !seen.has(item.code) && seen.add(item.code));
  }
  const rows = groups.flatMap(group => group.movements);
  const risers = unique(rows.filter(row => row.delta > 0).sort((a, b) => b.delta - a.delta)).sort((a, b) => b.delta - a.delta);
  const fallers = unique(rows.filter(row => row.delta < 0).sort((a, b) => a.delta - b.delta)).sort((a, b) => a.delta - b.delta);
  const candidates = unique(groups.flatMap(group => group.leaders).sort((a, b) => a.rank - b.rank));
  const hydrated = await Promise.all(candidates.map(item => hydrate(item, true)));
  const top = hydrated.filter(item => item.players != null).sort((a, b) => b.players - a.players).slice(0, 12);
  const leaders = Promise.all(top.map(withArt));
  const [rising, falling, entering, exiting] = await Promise.all([
    risers.slice(0, 12), fallers.slice(0, 12),
    unique(groups.flatMap(group => group.entrants).sort((a, b) => a.rank - b.rank)).slice(0, 10),
    unique(groups.flatMap(group => group.exits).sort((a, b) => a.oldRank - b.oldRank)).slice(0, 10)
  ].map(async (list, index) => {
    const rows = (await Promise.all(list.map(item => hydrate(item)))).filter(item => item.creatorCode).slice(0, 10);
    return index < 2 ? Promise.all(rows.map((item, position) => position < 4 ? withArt(item) : item)) : rows;
  }));
  return {
    genres: groups.map(({ slug, displayName, total, snapshot, baselineAvailable }) => ({ slug, displayName, total, snapshot, baselineAvailable })),
    snapshot: groups.map(group => group.snapshot).sort().at(-1),
    comparedGenres: groups.filter(group => group.baselineAvailable).length,
    candidateCount: candidates.length, leaders: await leaders, rising, falling, entering, exiting
  };
}

export async function pulse(interval = 'day') {
  const [market, metrics] = await Promise.all([cached('pulse-overview', 600, overview), platformMetrics(interval)]);
  return { ...market, metrics, interval, fetchedAt: iso(Date.now()) };
}

export async function catalog({ genre, after, before, at, search, featured = [] }) {
  const genresList = await genres().catch(() => []);
  const options = { size: search && !genre ? 200 : 24, after, before };
  const active = genresList.find(item => item.slug === genre);
  if (genre && !active) throw new EpicError(genresList.length ? 404 : 503);
  const page = await (active ? rankings(genre, { ...options, at }) : epic('/islands' + query(options)));
  let results = page.data;
  if (active) {
    const batch = [];
    for (let i = 0; i < results.length; i += 12) {
      batch.push(...await Promise.all(results.slice(i, i + 12).map(row => hydrate(row))));
    }
    results = batch;
  }
  if (search) {
    const term = search.toLowerCase().trim();
    const pool = !active && !after && !before ? [...featured, ...results] : results;
    const matches = pool.filter(item => [item.title, item.code, item.creatorCode, ...(item.tags || [])].some(value => value?.toLowerCase().includes(term)));
    results = [...new Map(matches.map(item => [item.code, item])).values()];
  }
  return { items: results, genres: genresList, page: page.meta.page, total: page.meta.total, snapshot: page.meta.snapshot, snapshotAvailable: page.meta.snapshotAvailable, scanned: search ? page.data.length : null };
}

export async function detail(code, interval, requestedGenre) {
  const hour = Math.floor(Date.now() / HOUR) * HOUR;
  const [item, metricsResult, ranksResult] = await Promise.all([
    metadata(code), islandMetrics(code, interval).then(value => ({ value })).catch(error => ({ error: error.status || 503 })),
    epic('/islands/' + code + '/rankings' + query({ from: iso(hour - 6 * DAY) })).catch(() => null)
  ]);
  const history = ranksResult?.data || [];
  const recent = history.at(-1);
  const latest = recent?.genres || [];
  const genre = latest.find(entry => entry.genreSlug === requestedGenre) || latest[0];
  const rankByHour = new Map(history.map(point => [point.timestamp, point.genres.find(entry => entry.genreSlug === genre?.genreSlug)?.rank]));
  const rankHistory = [];
  if (genre) {
    for (let time = Date.parse(history[0].timestamp); time <= Date.parse(recent.timestamp); time += HOUR) {
      const timestamp = iso(time);
      rankHistory.push({ timestamp, value: rankByHour.get(timestamp) ?? null });
    }
  }
  const [art, board] = await Promise.all([
    islandArt(code, item.creatorCode),
    genre ? rankings(genre.genreSlug, { size: 5, at: recent.timestamp }).catch(() => null) : null
  ]);
  const peers = board?.meta.snapshotAvailable ? await Promise.all(board.data.filter(peer => peer.islandCode !== code).slice(0, 4).map(peer => hydrate(peer, true))) : [];
  const total = board?.meta.snapshotAvailable ? board.meta.total : null;
  const score = total > 1 && genre.rank <= total ? Math.round(10000 * (total - genre.rank) / (total - 1)) / 100 : null;
  return {
    island: { ...item, ...art }, metrics: metricsResult.value, metricsError: metricsResult.error, interval, latest, genre,
    rankHistory, peers, total, score, snapshot: recent?.timestamp
  };
}

export function apiError(error) {
  const status = [400, 404, 429].includes(error.status) ? error.status : 503;
  return Response.json({ error: error instanceof EpicError ? error.message : 'Data temporarily unavailable' }, { status });
}

export function intervalOf(value) {
  return ['day', 'hour', 'minute'].includes(value) ? value : 'day';
}

export function json(value, ttl = 300) {
  return Response.json(value, { headers: { 'Cache-Control': 'public, s-maxage=' + ttl + ', stale-while-revalidate=600' } });
}
