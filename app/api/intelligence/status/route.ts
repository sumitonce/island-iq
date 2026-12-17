import { database } from '../../../../lib/intelligence/store';

export async function GET(request: Request) {
  const db = database();
  if (!db) return Response.json({ configured: false });
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  const ids = (process.env.IQ_ADMIN_USER_IDS || '').split(',').map(id => id.trim()).filter(Boolean);
  const count = await db.from('iq_islands').select('code', { count: 'exact', head: true });
  if (count.error) return Response.json({ error: 'Supabase schema is unavailable' }, { status: 503 });
  if (!token || !ids.length) return Response.json({ configured: true, tracked: count.count });
  const { data, error } = await db.auth.getUser(token);
  if (error || !ids.includes(data.user?.id || '')) return Response.json({ configured: true, tracked: count.count });
  const { data: runs } = await db.from('iq_collection_runs').select('id,started_at,finished_at,details').order('id', { ascending: false }).limit(12);
  return Response.json({ configured: true, tracked: count.count, runs }, { headers: { 'Cache-Control': 'private, no-store' } });
}
