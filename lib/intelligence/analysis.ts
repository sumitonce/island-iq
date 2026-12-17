import { CATEGORIES, Category, DAY, DEFAULT_THRESHOLDS, Game, Sample, Thresholds, change, clamp, classify, mean, median, order, summarize, time } from './model';

export function marketGames(samples: Sample[], now: number, rules: Thresholds = DEFAULT_THRESHOLDS, keywords?: string[], edits: Record<string, { category?: string; tags?: string[] }> = {}): Game[] {
  const initial = samples.map(row => summarize(row, now, rules, null, classify(row.island, keywords, edits[row.island.code])));
  return initial.map(game => {
    if (game.age == null || game.age > 7) return game;
    const peerPeak = median(initial.filter(peer => peer.island.code !== game.island.code && peer.age != null && Math.abs(peer.age - game.age!) <= 2).map(peer => peer.peak));
    return summarize(game, now, rules, peerPeak, game.profile);
  });
}

export function risingGames(games: Game[], age = 7, minimum = 0) {
  return order(games.filter(game => game.age != null && game.age <= age &&
    ['Early Signal', 'Rising', 'Breakout', 'Sustained Hit'].includes(game.stage) &&
    (minimum === 0 || (game.island.concurrent ?? -1) >= minimum)), game => game.score);
}

export function belongs(game: Game, category: Category, related = false) {
  if (!game.profile.categories.includes(category)) return false;
  if (related || category === 'Tycoon' || game.profile.verifiedCategory === category) return true;
  return category === 'Steal' ? game.profile.exactSteal : game.profile.rogueExact;
}

export function groupedHistory(games: Game[], metric: 'peakCCU' | 'uniquePlayers' = 'peakCCU') {
  const days = new Map<string, { total: number; samples: number }>();
  for (const game of games) for (const row of game.daily) {
    if (row[metric] == null) continue;
    const aggregate = days.get(row.date) || { total: 0, samples: 0 };
    aggregate.total += row[metric]!;
    aggregate.samples++;
    days.set(row.date, aggregate);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ timestamp: date + 'T00:00:00.000Z', value: value.total, samples: value.samples }));
}

export function sameCohortGrowth(games: Game[], days: number, now: number) {
  const end = Math.floor(now / DAY) * DAY;
  const latest = new Date(end - DAY).toISOString().slice(0, 10);
  const start = new Date(end - (days + 1) * DAY).toISOString().slice(0, 10);
  const pairs = games.map(game => [game.daily.find(row => row.date === latest)?.peakCCU, game.daily.find(row => row.date === start)?.peakCCU] as const)
    .filter(([current, previous]) => current != null && previous != null);
  const total = pairs.reduce((sum, pair) => sum + pair[0]!, 0);
  const baseline = pairs.reduce((sum, pair) => sum + pair[1]!, 0);
  return { growth: change(total, baseline), pairs: pairs.length };
}

export function tagEvidence(games: Game[], property: 'themes' | 'mechanics' | 'subtypes') {
  const groups = new Map<string, Game[]>();
  for (const game of games) for (const tag of game.profile[property]) groups.set(tag, [...(groups.get(tag) || []), game]);
  return [...groups].map(([label, rows]) => ({
    label, count: rows.length, medianCcu: median(rows.map(game => game.island.concurrent)), growth: median(rows.map(game => game.growth)),
    newCount: rows.filter(game => game.age != null && game.age <= 7).length
  })).sort((a, b) => b.count - a.count);
}

export function benchmarks(games: Game[]) {
  return { size: games.length, playtime: median(games.map(game => game.latest?.averageMinutesPerPlayer)),
    d1: median(games.map(game => game.latest?.d1)), d7: median(games.map(game => game.latest?.d7)) };
}

export function opportunities(games: Game[], complexity: number, weeks: number, now: number) {
  const result = CATEGORIES.flatMap(category => {
    const rows = games.filter(game => belongs(game, category));
    const groups = new Map<string, Game[]>();
    for (const game of rows) for (const label of [...game.profile.subtypes, ...game.profile.themes]) {
      groups.set(label, [...(groups.get(label) || []), game]);
    }
    return [...groups].filter(([, group]) => group.length >= 2).map(([theme, group]) => {
      const concurrent = order(group, item => item.island.concurrent);
      const demand = concurrent.reduce((sum, game) => sum + game.island.concurrent!, 0);
      const largestShare = demand > 0 ? concurrent[0].island.concurrent! / demand : null;
      const emerging = group.filter(game => game.age != null && game.age <= 7);
      const success = emerging.length ? risingGames(emerging).length / emerging.length : null;
      const bench = benchmarks(group);
      const growth = sameCohortGrowth(group, 1, now);
      const factors = {
        Demand: concurrent.length ? clamp(25 * Math.log10(1 + demand)) : null,
        Competition: clamp(100 - group.length * 4),
        Growth: growth.growth == null ? null : clamp(50 + growth.growth / 2),
        'New releases': success == null ? null : success * 100,
        Retention: mean([bench.d1 == null ? null : clamp(bench.d1 * 200), bench.d7 == null ? null : clamp(bench.d7 * 400)]),
        Playtime: bench.playtime == null ? null : clamp(bench.playtime * 3.33),
        Concentration: largestShare == null ? null : (1 - largestShare) * 100,
        'Theme saturation': (1 - group.length / rows.length) * 100,
        Complexity: clamp(110 - complexity * 20),
        'Build time': clamp(105 - weeks * 5)
      };
      const weights = [20, 10, 13, 8, 8, 8, 9, 8, 8, 8];
      const inputs = Object.values(factors).map((value, index) => [value, weights[index]] as const).filter(([value]) => value != null);
      const score = concurrent.length >= 2 && demand >= 25 ? Math.round(inputs.reduce((sum, [value, weight]) => sum + value! * weight, 0) / inputs.reduce((sum, [, weight]) => sum + weight, 0)) : null;
      return { theme, category, score, demand, competition: group.length, largestShare, growth: growth.growth, pairedIslands: growth.pairs, factors,
        examples: concurrent.slice(0, 3).map(game => ({ code: game.island.code, title: game.island.title })),
        playtime: bench.playtime, d1: bench.d1, d7: bench.d7, newCount: emerging.length, rising: risingGames(emerging).length };
    });
  });
  return order(result, row => row.score);
}

export function recentIn(game: Game, period: string, now: number) {
  const published = time(game.island.publishedAt);
  const utcDay = Math.floor(now / DAY) * DAY;
  if (!Number.isFinite(published) || published > now) return false;
  if (period === 'today') return published >= utcDay;
  if (period === 'yesterday') return published >= utcDay - DAY && published < utcDay;
  return published >= now - Number(period) * DAY;
}

export function makeReport(games: Game[], now: number, coverage: { scanned: number; at: string }) {
  const rising = risingGames(games);
  const take = (list: Game[], limit: number) => list.slice(0, limit).map(game => ({
    code: game.island.code, title: game.island.title, score: game.score, concurrent: game.island.concurrent, growth: game.growth
  }));
  return {
    date: new Date(now).toISOString().slice(0, 10), coverage, sampleSize: games.length,
    rising: take(rising, 10), breakout: take(rising.filter(game => game.stage === 'Breakout'), 10),
    categories: Object.fromEntries(CATEGORIES.map(category => [category, take(rising.filter(game => belongs(game, category)), 5)])),
    comebacks: take(order(games.filter(game => game.comeback), game => game.delta), 5),
    themes: tagEvidence(games.filter(game => game.age != null && game.age <= 7), 'themes').slice(0, 8),
    opportunities: opportunities(games, 3, 4, now).slice(0, 3), playtest: take(rising, 5),
    marketChange: sameCohortGrowth(games, 1, now)
  };
}
