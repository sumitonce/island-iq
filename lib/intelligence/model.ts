export const DAY = 86_400_000;
export const HOUR = 3_600_000;
export const METRICS = ['peakCCU', 'uniquePlayers', 'minutesPlayed', 'averageMinutesPerPlayer', 'plays', 'favorites', 'recommendations', 'd1', 'd7'] as const;
export type Metric = typeof METRICS[number];
export type Point = { timestamp: string; value: number | null };
export type Daily = { date: string } & Record<Metric, number | null>;
export type Island = {
  code: string; title: string; creatorCode?: string; creatorName?: string | null; tags?: string[];
  category?: string; genre?: string; description?: string | null; image?: string | null;
  publishedAt?: string | null; updatedAt?: string | null; observedAt?: string | null;
  dateSource?: string | null; concurrent?: number | null;
};
export type Sample = {
  island: Island; daily: Daily[]; hourly: Point[]; error: string | null;
  imageHistory?: { image: string; observedAt: string }[];
};
export const CATEGORIES = ['Tycoon', 'Steal', 'Roguelike'] as const;
export type Category = typeof CATEGORIES[number];
export type Profile = ReturnType<typeof classify>;
export type Game = Sample & {
  profile: Profile; age: number | null; latest: Daily | null; peak: number | null;
  growth: number | null; delta: number | null; momentum: number | null; firstPeak: number | null;
  sinceFirst: number | null; score: number | null; stage: string; comeback: string | null;
  factors: Record<string, number | null>;
};
export const DEFAULT_THRESHOLDS = { signal: 25, rising: 50, breakout: 200, sustained: 500, growth: 25 };
export type Thresholds = typeof DEFAULT_THRESHOLDS;
export const STEAL_KEYWORDS = ['Steal a', 'Steal the', 'Stealing', 'Brainrot', 'Snatch', 'Collect', 'Escape with'];
const ROGUE_RELATED = ['Dungeon', 'Survival', 'Boss Rush', 'Wave Survival', 'Dungeon Crawler', 'Random Upgrades', 'RPG Progression'];
export const TYCOON_TYPES = {
  'Traditional Green Pad Tycoon': ['green pad', 'purchase pad', 'button tycoon'],
  'Interactive Tycoon': ['interactive machine', 'management system', 'manual production'],
  'Factory Tycoon': ['factory', 'conveyor', 'dropper'],
  'Shop Simulator': ['shop simulator', 'supermarket', 'retail', 'store simulator'],
  'Business Tycoon': ['business', 'restaurant', 'hotel', 'manager'],
  'Idle Tycoon': ['idle', 'passive income', 'afk'],
  'Clicker Tycoon': ['clicker', 'tap to upgrade'],
  'Mansion Tycoon': ['mansion', 'luxury house'],
  'Production Tycoon': ['production', 'crafting', 'assembly line'],
  'Farming Tycoon': ['farm', 'farming', 'crops', 'harvest'],
  'Collection Tycoon': ['collect', 'collection', 'collector']
};
const SIGNALS = {
  'Green pads': ['green pad', 'purchase pad'], Droppers: ['dropper'], Conveyors: ['conveyor'],
  Rebirths: ['rebirth', 'prestige'], 'Interactive machines': ['interactive machine', 'operate machines'],
  Management: ['management', 'employees', 'manage your'], 'Enemy chase': ['chase', 'pursuit', 'getaway'],
  'Rarity tiers': ['rarity', 'rare loot', 'legendary'], Collection: ['collect', 'collection', 'collector'],
  'Random upgrades': ['random upgrade', 'random perk'], 'Boss fights': ['boss fight', 'boss rush', 'boss battle'],
  'Wave survival': ['wave survival', 'enemy waves', 'hordes'], 'Persistent progression': ['progression', 'skill tree', 'permanent upgrade']
};
const THEMES = {
  Brainrot: ['brainrot'], Pets: ['pet', 'pets'], Food: ['food', 'pizza', 'restaurant', 'burger'],
  Space: ['space', 'alien', 'galaxy'], Fantasy: ['fantasy', 'dungeon', 'dragon', 'magic'],
  Vehicles: ['car', 'cars', 'vehicle', 'racing'], Horror: ['horror', 'scary', 'haunted'],
  Factory: ['factory', 'industrial'], Farming: ['farm', 'farming', 'harvest'],
  Robots: ['robot', 'robots', 'mech'], Monsters: ['monster', 'monsters', 'zombie', 'zombies'],
  'Treasure and artifacts': ['treasure', 'artifact', 'relic']
};
const normalize = (s: string) => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function hasTerm(text: string, term: string) {
  const normalized = normalize(term);
  return !!normalized && (' ' + normalize(text) + ' ').includes(' ' + normalized + ' ');
}
export function classify(island: Island, related = STEAL_KEYWORDS, manual?: { category?: string; tags?: string[] }) {
  const official = [island.title, island.category, island.genre, ...(island.tags || [])].join(' ');
  const text = [official, island.description, ...(manual?.tags || [])].join(' ');
  const hits = (terms: string[]) => terms.filter(term => hasTerm(text, term));
  const tycoon = hasTerm(text, 'tycoon') || /\b(shop|store|supermarket) simulator\b/.test(normalize(text));
  const exactSteal = hasTerm(text, 'steal');
  const stealRelated = hits(related).filter(term => !hasTerm(term, 'steal'));
  const rogueExact = hits(['Roguelike', 'Roguelite']).length > 0;
  const rogueRelated = hits(ROGUE_RELATED);
  const categories: Category[] = [];
  if (tycoon) categories.push('Tycoon');
  if (exactSteal || stealRelated.length) categories.push('Steal');
  if (rogueExact || rogueRelated.length) categories.push('Roguelike');
  return {
    categories: manual?.category === 'Unclassified' ? [] : CATEGORIES.includes(manual?.category as Category) ? [manual!.category as Category] : categories,
    verifiedCategory: CATEGORIES.includes(manual?.category as Category) ? manual?.category as Category : null,
    exactSteal, stealRelated, rogueExact, rogueRelated,
    subtypes: tycoon ? Object.entries(TYCOON_TYPES).filter(([, terms]) => hits(terms).length).map(([name]) => name) : [],
    mechanics: [...new Set([...Object.entries(SIGNALS).filter(([, terms]) => hits(terms).length).map(([label]) => label), ...(manual?.tags || [])])],
    themes: Object.entries(THEMES).filter(([, terms]) => hits(terms).length).map(([label]) => label)
  };
}
export const mean = (values: (number | null | undefined)[]) => {
  const observed = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
  return observed.length ? observed.reduce((a, b) => a + b, 0) / observed.length : null;
};
export const median = (values: (number | null | undefined)[]) => {
  const observed = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  return observed.length ? (observed[Math.floor((observed.length - 1) / 2)] + observed[Math.floor(observed.length / 2)]) / 2 : null;
};
export const change = (value: number | null | undefined, baseline: number | null | undefined) => value != null && baseline != null && baseline > 0 ? (value - baseline) / baseline * 100 : null;
export const clamp = (value: number) => Math.max(0, Math.min(100, value));
export const order = <T>(rows: T[], metric: (row: T) => number | null | undefined) => rows.filter(row => metric(row) != null).toSorted((a, b) => metric(b)! - metric(a)!);
export const time = (date?: string | null) => date ? Date.parse(date) : NaN;

export function summarize(sample: Sample, now: number, rules = DEFAULT_THRESHOLDS, peerPeak: number | null = null, profile = classify(sample.island)): Game {
  const { island, daily } = sample;
  const age = Number.isFinite(time(island.publishedAt)) && time(island.publishedAt) <= now ? (now - time(island.publishedAt)) / DAY : null;
  const releaseDay = island.publishedAt?.slice(0, 10);
  const observed = daily.filter(row => !releaseDay || row.date >= releaseDay);
  const today = Math.floor(now / DAY) * DAY;
  const dayAt = (offset: number) => observed.find(row => time(row.date) === today - offset * DAY);
  const latest = dayAt(1) || null;
  const prior = dayAt(2);
  const top = order(observed, row => row.peakCCU)[0]?.peakCCU ?? null;
  const hourly = sample.hourly.filter(point => point.value != null && (!island.publishedAt || time(point.timestamp) + HOUR > time(island.publishedAt)));
  const recentHours = hourly.slice(-3);
  const priorHours = hourly.length >= 6 ? hourly.slice(-6, -3) : [];
  const recent = mean(recentHours.map(point => point.value));
  const before = mean(priorHours.map(point => point.value));
  const comparableHours = recentHours.length >= 2 && priorHours.length === 3 && time(recentHours.at(-1)?.timestamp) - time(priorHours[0].timestamp) <= 8 * HOUR;
  const shortGrowth = comparableHours ? change(recent, before) : null;
  const growth = change(latest?.peakCCU, prior?.peakCCU);
  const delta = latest?.peakCCU != null && prior?.peakCCU != null ? latest.peakCCU - prior.peakCCU : null;
  const shortDelta = comparableHours && recent != null && before != null ? recent - before : null;
  const momentum = shortGrowth ?? growth;
  const signalGrowth = growth ?? shortGrowth;
  const signalGain = delta ?? shortDelta;
  const peak = order([top, ...hourly.map(point => point.value), island.concurrent], n => n)[0] ?? null;
  const current = island.concurrent ?? recent;
  const firstPeak = observed.find(row => row.peakCCU != null)?.peakCCU ?? null;
  const earlier = observed.filter(row => row.date < (latest?.date || ''));
  const trough = earlier.slice(-3).map(row => row.peakCCU);
  const past = earlier.slice(0, -3).map(row => row.peakCCU);
  const troughMean = mean(trough);
  const previousHigh = order(past, value => value)[0];
  const comeback = age != null && age > 7 && latest?.peakCCU != null && latest.peakCCU >= rules.breakout &&
    trough.length === 3 && trough.every(value => value != null) && troughMean != null &&
    latest.peakCCU >= Math.max(2 * troughMean, troughMean + rules.rising)
    ? previousHigh != null && previousHigh >= rules.breakout ? 'Secondary growth spike' : 'Growth after a quiet period' : null;
  let stage = 'Insufficient data';
  if (age != null && age <= 7 && peak != null && (momentum != null || observed.filter(row => row.peakCCU != null).length >= 3)) {
    const lastThree = [dayAt(1), dayAt(2), dayAt(3)];
    if (peak >= rules.breakout && current != null && current < peak * 0.25 && growth != null && growth < -25 && (shortGrowth ?? growth) < 0) stage = 'Cooling Down';
    else if (lastThree.every(row => row?.peakCCU != null && row.peakCCU >= rules.sustained)) stage = 'Sustained Hit';
    else if (current != null && current >= rules.breakout && (signalGrowth ?? -Infinity) >= rules.growth && (signalGain ?? 0) >= rules.rising) stage = 'Breakout';
    else if (current != null && current >= rules.rising && (signalGrowth ?? 0) > 0) stage = 'Rising';
    else if (current != null && current >= rules.signal && (signalGrowth ?? 0) > 0) stage = 'Early Signal';
    else stage = 'Monitoring';
  }
  const ratios = [latest?.d1, latest?.d7].map((value, index) => value == null ? null : clamp(value * (index === 0 ? 200 : 400)));
  const factors = {
    Velocity: mean([growth, shortGrowth].map(value => value == null ? null : clamp(value / 2))),
    'Absolute gain': signalGain == null ? null : clamp(signalGain / Math.max(1, rules.breakout) * 100),
    'Peak CCU': peak == null ? null : clamp(100 * Math.log1p(peak) / Math.log1p(rules.sustained * 4)),
    Recency: age == null ? null : clamp((1 - age / 10) * 100),
    Playtime: latest?.averageMinutesPerPlayer == null ? null : clamp(latest.averageMinutesPerPlayer * 3.33),
    Retention: mean(ratios),
    Sustained: peak && recent != null ? clamp(recent / peak * 100) : null,
    'Similar-age peers': peak != null && peerPeak != null && peerPeak > 0 ? clamp(50 * peak / peerPeak) : null
  };
  const weights = [15, 22, 20, 5, 10, 8, 12, 8];
  const weighted = Object.values(factors).map((value, index) => [value, weights[index]] as const).filter(([value]) => value != null);
  const score = stage === 'Insufficient data' || peak == null || peak < rules.signal ? null :
    Math.round(Math.min(peak < rules.rising ? 40 : peak < rules.breakout ? 68 : 100,
      weighted.reduce((sum, [value, weight]) => sum + value! * weight, 0) / weighted.reduce((sum, [, weight]) => sum + weight, 0)));
  return { ...sample, profile, age, latest, peak, growth, delta, momentum, firstPeak,
    sinceFirst: change(latest?.peakCCU, firstPeak), score, stage, comeback, factors };
}
