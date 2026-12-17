import { CODE, json } from '../../../../lib/epic.mjs';
import { archive, database } from '../../../../lib/intelligence/store';

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code') || '';
  if (!CODE.test(code)) return Response.json({ error: 'Invalid island code' }, { status: 400 });
  const db = database();
  if (!db) return json({ rows: [] }, 180);
  try { return json(await archive(db, [code]), 180); }
  catch { return Response.json({ error: 'Archive unavailable' }, { status: 503 }); }
}
