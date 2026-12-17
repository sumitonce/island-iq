import { database } from '../../../../lib/intelligence/store';
import { json } from '../../../../lib/epic.mjs';

export async function GET() {
  const db = database();
  if (!db) return json({ archived: false, reports: [] }, 180);
  const result = await db.from('iq_reports').select('body').order('report_date', { ascending: false }).limit(90);
  if (result.error) return Response.json({ error: 'Report archive unavailable' }, { status: 503 });
  return json({ archived: true, reports: result.data.map(row => row.body) }, 180);
}
