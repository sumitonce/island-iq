// The public Fortnite island page serializes its loader data as an indexed table.
// Read only the matching public island object. If the page format changes, return no dates.
export function listingFields(body, code, now = Date.now()) {
  try {
    const encoded = body.match(/streamController\.enqueue\(("(?:\\.|[^"\\])*")\)/)?.[1];
    const values = encoded ? JSON.parse(JSON.parse(encoded)) : JSON.parse(body.split('\n', 1)[0]);
    if (!Array.isArray(values)) return {};
    const record = (entry) => Object.fromEntries(Object.entries(entry || {}).flatMap(([key, index]) => {
      const name = /^_\d+$/.test(key) ? values[Number(key.slice(1))] : null;
      return typeof name === 'string' && Number.isInteger(index) && index >= 0 ? [[name, values[index]]] : [];
    }));
    const mnemonic = values.indexOf('mnemonic');
    if (mnemonic < 0) return {};
    const matching = values.filter(entry => entry && typeof entry === 'object' && !Array.isArray(entry) && values[entry['_' + mnemonic]] === code);
    const raw = matching.find(entry => record(entry).linkType === 'valkyrie:application');
    if (!raw) return {};
    const island = record(raw);
    const details = record(island.metadata);
    const date = value => typeof value === 'string' && /^20\d\d-\d\d-\d\dT/.test(value) && Date.parse(value) <= now ? new Date(value).toISOString() : null;
    const text = value => typeof value === 'string' ? value : null;
    return {
      publishedAt: date(island.published),
      updatedAt: date(island.lastActivatedDate),
      creatorName: text(island.creatorName),
      image: text(details.image_url),
      concurrent: Number.isInteger(island.ccu) && island.ccu >= 0 ? island.ccu : null,
      description: text(details.introduction) || text(details.description) || null,
      observedAt: new Date(now).toISOString(),
      dateSource: date(island.published) ? 'Fortnite public island listing' : null
    };
  } catch {
    return {};
  }
}
