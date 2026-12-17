import { createClient } from '@supabase/supabase-js';
import { minDate, preferHistory, RawMetrics, readLive, sampleByCode } from './feed';
import { Daily, Island, Sample } from './model';

export function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}
type Database = NonNullable<ReturnType<typeof database>>;
type SavedIsland = { code: string; metadata: Island; error: string | null; published_at: string | null; updated_at: string | null };
type SavedDay = { code: string; metrics: Daily };

export async function archive(db: Database, codes?: string[], limit = 300): Promise<{ rows: Sample[]; tracked: number }> {
  let selection = db.from('iq_islands').select('code,metadata,error,published_at,updated_at', { count: 'exact' }).order('collected_at', { ascending: false }).order('code');
  if (codes) selection = selection.in('code', codes);
  const { data, count, error } = await selection.limit(limit);
  if (error) throw error;
  const groups = new Map((data as SavedIsland[]).map(row => [row.code, {
    island: { ...row.metadata, publishedAt: row.published_at, updatedAt: row.updated_at },
    daily: [], hourly: [], error: row.error
  } as Sample]));
  const keys = [...groups.keys()];
  for (let index = 0; index < keys.length; index += 30) {
    const batch = keys.slice(index, index + 30);
    for (let offset = 0; ; offset += 800) {
      const page = await db.from('iq_daily').select('code,metrics').in('code', batch).gte('bucket', minDate()).order('bucket').order('code').range(offset, offset + 799);
      if (page.error) throw page.error;
      for (const row of page.data as SavedDay[]) groups.get(row.code)?.daily.push(row.metrics);
      if (page.data.length < 800) break;
    }
  }
  if (codes?.length) {
    const images = await db.from('iq_thumbnails').select('code,image,observed_at').in('code', codes).order('observed_at', { ascending: false }).limit(80);
    if (images.error) throw images.error;
    for (const row of images.data) {
      const item = groups.get(row.code);
      if (item) (item.imageHistory ||= []).push({ image: row.image, observedAt: row.observed_at });
    }
  }
  return { rows: [...groups.values()], tracked: count || 0 };
}

async function archivedEcosystem(db: Database, live: RawMetrics) {
  const data = await db.from('iq_ecosystem').select('bucket,in_client,in_match').gte('bucket', minDate()).order('bucket');
  if (data.error) throw data.error;
  return Object.fromEntries([
    ['inClientPeakCCU', 'in_client'], ['inMatchPeakCCU', 'in_match']
  ].map(([key, field]) => {
    const days = new Map(data.data.map(row => [row.bucket, { timestamp: row.bucket + 'T00:00:00.000Z', value: row[field as 'in_client' | 'in_match'] }]));
    for (const row of live[key as keyof RawMetrics] || []) days.set(row.timestamp.slice(0, 10), row);
    return [key, [...days.values()].sort((a, b) => a.timestamp.localeCompare(b.timestamp))];
  })) as RawMetrics;
}

export async function marketFeed(mode: string, cursor?: string) {
  const db = database();
  const live = await readLive(mode, cursor).catch(error => {
    if (!db || cursor) throw error;
    return { rows: [], genres: [], ecosystem: {}, scanned: 0, cursor: null, at: new Date().toISOString() };
  });
  if (!db) return { ...live, archived: false, tracked: live.rows.length };
  try {
    const history = await archive(db, cursor ? live.rows.map(row => row.island.code) : undefined);
    const merged = new Map(history.rows.map(row => [row.island.code, row]));
    for (const item of live.rows) {
      const previous = merged.get(item.island.code);
      merged.set(item.island.code, previous ? preferHistory(item, previous) : item);
    }
    return { ...live, ecosystem: await archivedEcosystem(db, live.ecosystem), rows: [...merged.values()], archived: true, tracked: history.tracked || merged.size };
  } catch (error) {
    if (!live.rows.length) throw error;
    return { ...live, archived: false, tracked: live.rows.length, archiveError: true };
  }
}

export async function compareFeed(codes: string[]) {
  const db = database();
  const [live, stored] = await Promise.all([
    Promise.allSettled(codes.map(sampleByCode)),
    db ? archive(db, codes).catch(() => null) : null
  ]);
  const byCode = new Map<string, Sample>(stored?.rows.map(row => [row.island.code, row]));
  return {
    rows: codes.flatMap((code, index) => {
      const result = live[index];
      const archived = byCode.get(code);
      if (result.status === 'fulfilled') return [archived ? preferHistory(result.value, archived) : result.value];
      return archived ? [archived] : [];
    }),
    missing: codes.filter((code, index) => live[index].status === 'rejected' && !byCode.has(code))
  };
}
