import { timingSafeEqual } from 'node:crypto';
import { collect } from '../../../../lib/intelligence/collector';
import { database } from '../../../../lib/intelligence/store';

export const maxDuration = 60;

export async function GET(request: Request) {
  const db = database();
  if (!db) return new Response(null, { status: 204 });
  const secret = process.env.CRON_SECRET;
  const received = request.headers.get('authorization') || '';
  const expected = secret ? Buffer.from('Bearer ' + secret) : null;
  const provided = Buffer.from(received);
  if (!expected || expected.length !== provided.length || !timingSafeEqual(expected, provided)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  try { return Response.json(await collect(db)); }
  catch { return Response.json({ error: 'Collection failed. See collection status for the run record.' }, { status: 503 }); }
}
