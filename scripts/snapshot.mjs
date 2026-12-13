import { writeFile } from 'node:fs/promises';
import { pulse } from '../lib/epic.mjs';
const data = await pulse();
if (!data.metrics || !data.leaders.length) throw new Error('Snapshot is incomplete');
await writeFile(new URL('../lib/snapshot.json', import.meta.url), JSON.stringify(data));
console.log(data.snapshot, data.leaders.map(item => [item.title, item.players, !!item.image]));
