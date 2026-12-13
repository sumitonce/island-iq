import { ISLAND_ID, SLUG, apiError, detail, intervalOf, json } from '../../../lib/epic.mjs';
export const maxDuration = 30;
export async function GET(request) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code') || '';
  const genre = searchParams.get('genre');
  if (code.length > 60 || !ISLAND_ID.test(code) || (genre && !SLUG.test(genre))) return Response.json({ error: 'Enter a valid island code' }, { status: 400 });
  try { return json(await detail(code, intervalOf(searchParams.get('interval')), genre)); }
  catch (error) { return apiError(error); }
}
