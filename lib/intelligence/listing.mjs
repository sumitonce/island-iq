// The public Fortnite island page serializes its loader data as an indexed table.
// Read only the matching public island object. If the page format changes, return no dates.
export function listingFields(html, code, now = Date.now()) {
  const encoded = html.match(/streamController\.enqueue\(("(?:\\.|[^"\\])*")\)/)?.[1];
  if (!encoded) return {};
  try {
    const values = JSON.parse(JSON.parse(encoded));
    if (!Array.isArray(values)) return {};
    const record = (entry) => Object.fromEntries(Object.entries(entry || {}).flatMap(([key, index]) => {
      const name = /^_\d+$/.test(key) ? values[Number(key.slice(1))] : null;
      return typeof name === 'string' && Number.isInteger(index) && index >= 0 ? [[name, values[index]]] : [];
    }));
    const mnemonic = values.indexOf('mnemonic');
    if (mnemonic < 0) return {};
    const raw = values.find(entry => entry && typeof entry === 'object' && !Array.isArray(entry) && values[entry['_' + mnemonic]] === code);
    if (!raw) return {};
    const island = record(raw);
    const details = record(island.metadata);
    const date = value => typeof value === 'string' && /^20\d\d-\d\d-\d\dT/.test(value) && Date.parse(value) <= now ? new Date(value).toISOString() : null;
    const text = value => typeof value === 'string' ? value : null;
    return {
      publishedAt: date(island.published),
      updatedAt: date(island.lastActivatedDate),
      creatorName: text(island.creatorName),
      concurrent: Number.isInteger(island.ccu) && island.ccu >= 0 ? island.ccu : null,
      description: text(details.introduction) || text(details.description) || null,
      observedAt: new Date(now).toISOString(),
      dateSource: date(island.published) ? 'Fortnite public island listing' : null
    };
  } catch {
    return {};
  }
}
