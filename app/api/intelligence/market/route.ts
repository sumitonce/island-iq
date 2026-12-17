import { marketFeed } from '../../../../lib/intelligence/store';
import { apiError, json } from '../../../../lib/epic.mjs';

export const maxDuration = 60;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const requested = params.get('mode');
  const mode = ['releases', 'rising', 'tycoon', 'steal', 'roguelike'].includes(requested || '') ? requested! : 'market';
  const cursor = params.get('cursor') || undefined;
  if (cursor && (cursor.length > 100 || !/^[a-z0-9+/=]+$/i.test(cursor))) return Response.json({ error: 'Invalid release cursor' }, { status: 400 });
  try { return json(await marketFeed(mode, cursor), 300); }
  catch (error) { return apiError(error); }
}
