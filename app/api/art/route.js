import { islandArt } from '../../../lib/epic.mjs';

const publicArt = /^https:\/\/cdn-[0-9]+\.qstv\.on\.epicgames\.com\/[a-zA-Z0-9]+\/image\/[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp)$/;

export async function GET(request) {
  const { searchParams } = request.nextUrl;
  const candidate = searchParams.get('image');
  const art = candidate && publicArt.test(candidate) ? { image: candidate } : await islandArt(searchParams.get('code') || '', searchParams.get('creator') || '');
  if (art?.image) {
    try {
      const upstream = await fetch(art.image, { redirect: 'error', signal: AbortSignal.timeout(6500) });
      const type = upstream.headers.get('content-type');
      if (upstream.ok && /^image\/(?:jpeg|png|webp|avif)(?:;|$)/.test(type || '')) {
        return new Response(upstream.body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
      }
      await upstream.body?.cancel();
    } catch { /* Use the missing artwork state if Epic's CDN is unavailable. */ }
  }
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=120, s-maxage=600' } });
}
