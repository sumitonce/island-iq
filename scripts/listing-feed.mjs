import { readFile, writeFile } from 'node:fs/promises';
import { CODE, genres, metadata, publicListing, rankings, releasePage } from '../lib/epic.mjs';

const destination = process.argv[2];
if (!destination) throw new Error('Provide an output path for listings.json');
const found = new Map();
const recent = await releasePage(100);
for (const item of recent.data) if (CODE.test(item.code)) found.set(item.code, item);
const catalogue = await genres();
const boards = await Promise.allSettled(catalogue.map(async genre => {
  const board = await rankings(genre.slug, { size: 5 });
  return board.data.map(row => [row.islandCode, genre.displayName]);
}));
const leaders = new Map(boards.flatMap(board => board.status === 'fulfilled' ? board.value : []));
const metadataResults = await Promise.allSettled([...leaders].filter(([code]) => CODE.test(code)).map(async ([code, genre]) => {
  const item = found.get(code) || await metadata(code);
  found.set(code, { ...item, genre });
}));
const collected = [];
const targets = [...found.values()];
for (let offset = 0; offset < targets.length; offset += 7) {
  const results = await Promise.all(targets.slice(offset, offset + 7).map(async item => {
    const listing = await publicListing(item.code, item.creatorCode);
    return listing?.publishedAt ? { code: item.code, item, listing } : null;
  }));
  collected.push(...results.filter(Boolean));
}
if (collected.length < 18) throw new Error('Too few verified public listings. The previous feed was retained.');
const previous = await readFile(destination, 'utf8').then(JSON.parse).catch(() => ({ items: [] }));
const earliest = Date.now() - 30 * 86_400_000;
const rows = new Map(previous.items.filter(row => Date.parse(row.listing.observedAt) >= earliest).map(row => [row.code, row]));
for (const row of collected) {
  const old = rows.get(row.code);
  rows.set(row.code, {
    ...row,
    listing: {
      ...row.listing,
      publishedAt: old?.listing?.publishedAt || row.listing.publishedAt,
      concurrent: row.listing.concurrent ?? old?.listing?.concurrent ?? null,
      observedAt: row.listing.concurrent == null ? old?.listing?.observedAt || row.listing.observedAt : row.listing.observedAt
    }
  });
}
const items = [...rows.values()].sort((a, b) => Date.parse(b.listing.observedAt) - Date.parse(a.listing.observedAt)).slice(0, 1100);
await writeFile(destination, JSON.stringify({ collectedAt: new Date().toISOString(), updated: collected.length, items }) + '\n');
console.log('Collected', collected.length, 'verified public listings.', metadataResults.filter(item => item.status === 'rejected').length, 'ranking metadata requests failed.');
