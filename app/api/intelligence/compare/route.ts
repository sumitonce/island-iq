import { compareFeed } from '../../../../lib/intelligence/store';
import { CODE, apiError, json } from '../../../../lib/epic.mjs';

export const maxDuration = 30;

export async function GET(request: Request) {
  const codes = [...new Set(new URL(request.url).searchParams.getAll('code'))];
  if (!codes.length || codes.length > 5 || codes.some(code => !CODE.test(code))) return Response.json({ error: 'Enter one to five island codes' }, { status: 400 });
  try { return json(await compareFeed(codes), 180); }
  catch (error) { return apiError(error); }
}
