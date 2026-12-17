import { cached, genres, islandArt, islandMetrics, listingFeed, metadata, platformMetrics, rankings, releasePage } from '../epic.mjs';
import { DAY, Daily, Island, METRICS, Metric, Point, Sample } from './model';

type RawPoint = Point & { d1?: number | null; d7?: number | null };
export type RawMetrics = Partial<Record<Metric | 'retention' | 'inClientPeakCCU' | 'inMatchPeakCCU', RawPoint[]>>;
type Genre = { slug: string; displayName: string };
type Ranked = { islandCode: string };
type Page = { data: Island[]; meta: { page: { nextCursor?: string; prevCursor?: string } } };

export function dailyRows(metrics: RawMetrics): Daily[] {
  const dates = [...new Set(Object.values(metrics).flatMap(points => points.map(point => point.timestamp.slice(0, 10))))].sort();
  const retention = new Map(metrics.retention?.map(point => [point.timestamp.slice(0, 10), point]));
  const byMetric = new Map(METRICS.map(key => [key, new Map(metrics[key]?.map(point => [point.timestamp.slice(0, 10), point.value]))]));
  return dates.map(date => ({
    date,
    ...Object.fromEntries(METRICS.map(key => [key, key === 'd1' || key === 'd7' ? retention.get(date)?.[key] ?? null : byMetric.get(key)?.get(date) ?? null]))
  } as Daily));
}

export async function getSample(item: Island, includeHourly = true): Promise<Sample> {
  const [publicListing, daily, hourly] = await Promise.allSettled([
    islandArt(item.code, item.creatorCode),
    islandMetrics(item.code, 'day') as Promise<RawMetrics>,
    includeHourly ? islandMetrics(item.code, 'hour') as Promise<RawMetrics> : Promise.resolve(null)
  ]);
  const art = publicListing.status === 'fulfilled' ? publicListing.value : null;
  const rows = daily.status === 'fulfilled' ? dailyRows(daily.value) : [];
  const issues = [
    !art?.publishedAt && 'Publication date unavailable',
    daily.status === 'rejected' && 'Daily metrics request failed',
    hourly.status === 'rejected' && 'Hourly metrics request failed',
    daily.status === 'fulfilled' && !rows.some(row => row.peakCCU != null) && 'Epic returned no eligible daily CCU'
  ].filter(Boolean).join(' · ');
  return { island: { ...item, ...art }, daily: rows, hourly: hourly.status === 'fulfilled' ? hourly.value?.peakCCU || [] : [], error: issues || null };
}

async function topIslands(catalogue: Genre[], count: number): Promise<Island[]> {
  const boards = await Promise.allSettled(catalogue.map(async genre => {
    const board = await rankings(genre.slug, { size: count });
    return (board.data as Ranked[]).map(row => ({ code: row.islandCode, genre: genre.displayName }));
  }));
  const candidates = new Map<string, { code: string; genre: string }>();
  for (const board of boards) if (board.status === 'fulfilled') {
    for (const item of board.value) if (!candidates.has(item.code)) candidates.set(item.code, item);
  }
  const items = await Promise.allSettled([...candidates.values()].map(async row => ({ ...await metadata(row.code), genre: row.genre } as Island)));
  return items.flatMap(item => item.status === 'fulfilled' ? [item.value] : []);
}

export async function batches<T, U>(rows: T[], size: number, action: (row: T) => Promise<U>) {
  const results: U[] = [];
  for (let index = 0; index < rows.length; index += size) results.push(...await Promise.all(rows.slice(index, index + size).map(action)));
  return results;
}

export async function readLive(mode = 'market', cursor?: string, size = ['releases', 'rising'].includes(mode) ? 40 : 28) {
  return cached('intelligence:' + mode + ':' + (cursor || '') + ':' + size, 480, async () => {
    const [releases, allGenres, ecosystem] = await Promise.all([
      releasePage(size, cursor) as Promise<Page>,
      (genres() as Promise<Genre[]>).catch(() => [] as Genre[]),
      (platformMetrics('day') as Promise<RawMetrics>).catch(() => ({} as RawMetrics))
    ]);
    const researchGenres: Record<string, string[]> = {
      tycoon: ['simulation-tycoon'], steal: ['simulation-tycoon', 'party-mini-games'],
      roguelike: ['roguelike', 'adventure-rpg']
    };
    const lookingForLaunches = mode === 'rising' && !cursor;
    const mirrored = lookingForLaunches || mode === 'releases' && !cursor ? await listingFeed() : [];
    const feedHasRankedLaunches = lookingForLaunches && mirrored.some(row => row.item?.genre &&
      Date.parse(row.listing?.publishedAt || '') >= Date.now() - 7 * DAY);
    const priorityGenres = mode === 'market' || lookingForLaunches && !feedHasRankedLaunches
      ? allGenres : allGenres.filter(genre => researchGenres[mode]?.includes(genre.slug));
    const ranked = await topIslands(priorityGenres, lookingForLaunches ? 4 : mode === 'market' ? 2 : 12);
    const knownLaunches = (mirrored as { item: Island; listing: Partial<Island> }[])
      .filter(row => Date.parse(row.listing.publishedAt || '') >= Date.now() - (lookingForLaunches ? 7 : 30) * DAY)
      .sort((a, b) => (b.listing.concurrent ?? 0) - (a.listing.concurrent ?? 0))
      .slice(0, 18).map(row => ({ ...row.item, ...row.listing }));
    const releaseCodes = new Set(releases.data.map(row => row.code));
    const leaders = lookingForLaunches ? (await batches(ranked, 12, async item => {
      if (releaseCodes.has(item.code)) return item;
      const listing = await islandArt(item.code, item.creatorCode);
      const published = Date.parse(listing?.publishedAt || '');
      return published >= Date.now() - 7 * DAY ? { ...item, ...listing } : null;
    })).filter((item): item is Island => item != null) : ranked;
    const byCode = new Map(releases.data.map(item => [item.code, item]));
    for (const item of [...knownLaunches, ...leaders]) byCode.set(item.code, { ...byCode.get(item.code), ...item });
    const recent = new Set(releases.data.map(row => row.code));
    const knownCodes = new Set([...knownLaunches, ...leaders].map(item => item.code));
    const rows = await batches([...byCode.values()], 12, item => {
      const includeHourly = mode === 'rising' && !cursor && feedHasRankedLaunches ? knownCodes.has(item.code) : recent.has(item.code) || lookingForLaunches;
      return getSample(item, includeHourly);
    });
    return { rows, genres: allGenres, ecosystem, scanned: releases.data.length, cursor: releases.meta.page.nextCursor || null, at: new Date().toISOString() };
  }) as Promise<{ rows: Sample[]; genres: Genre[]; ecosystem: RawMetrics; scanned: number; cursor: string | null; at: string }>;
}

export async function sampleByCode(code: string) {
  return cached('intelligence:code:' + code, 300, async () => getSample(await metadata(code))) as Promise<Sample>;
}

export function preferHistory(live: Sample, history: Sample): Sample {
  const byDate = new Map(history.daily.map(row => [row.date, row]));
  for (const row of live.daily) {
    const archived = byDate.get(row.date);
    byDate.set(row.date, Object.fromEntries(Object.entries(row).map(([key, value]) => [
      key, value ?? archived?.[key as keyof Daily] ?? null
    ])) as Daily);
  }
  return {
    ...live, island: { ...history.island, ...live.island, publishedAt: history.island.publishedAt || live.island.publishedAt },
    daily: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    hourly: live.hourly.length ? live.hourly : history.hourly, imageHistory: history.imageHistory
  };
}
export const minDate = (days = 91) => new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
