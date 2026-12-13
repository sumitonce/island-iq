import { apiError, intervalOf, json, platformMetrics, pulse } from '../../../lib/epic.mjs';
export const maxDuration = 30;
export async function GET(request) {
  const interval = intervalOf(request.nextUrl.searchParams.get('interval'));
  try { return json(interval === 'day' ? await pulse(interval) : { interval, metrics: await platformMetrics(interval) }); }
  catch (error) { return apiError(error); }
}
