import { CODE, SLUG, apiError, catalog, json } from '../../../lib/epic.mjs';
import snapshot from '../../../lib/snapshot.json';
const featured = [...snapshot.leaders, ...snapshot.rising, ...snapshot.falling];
export const maxDuration = 30;
export async function GET(request) {
  const { searchParams } = request.nextUrl;
  const genre = searchParams.get('genre');
  const after = searchParams.get('after')?.slice(0, 100);
  const before = searchParams.get('before')?.slice(0, 100);
  const at = searchParams.get('at')?.slice(0, 30);
  const search = searchParams.get('search')?.trim().slice(0, 100);
  if ((genre && !SLUG.test(genre)) || (search && CODE.test(search))) return Response.json({ error: 'Use an island code on the island page' }, { status: 400 });
  try { return json(await catalog({ genre, after, before, at, search, featured })); }
  catch (error) { return apiError(error); }
}
