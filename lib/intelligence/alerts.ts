import { Game, hasTerm } from './model';
import { belongs } from './analysis';

export const TARGETS = ['All islands', 'Island code', 'Creator', 'Keyword', 'Category'] as const;
export const EVENTS = ['New release CCU', 'Daily peak growth %', 'New observed peak', 'Comeback', 'Category gaining traction'] as const;
export type Rule = { target: string; value: string; event: string; threshold: number };
export type Notice = { id: string; title: string; code: string; event: string; value: number; at: string };
export function alertMatches(games: Game[], rules: { id: string; body: Rule }[]): Notice[] {
  return rules.flatMap(rule => games.flatMap(game => {
    const { target, value, event, threshold } = rule.body;
    if (!TARGETS.some(item => item === target) || !EVENTS.some(item => item === event) || !Number.isFinite(threshold)) return [];
    const island = game.island;
    const condition = target === 'All islands' || (target === 'Island code' && island.code === value) ||
      (target === 'Creator' && [island.creatorCode, island.creatorName].some(creator => creator?.toLowerCase() === value.toLowerCase())) ||
      (target === 'Keyword' && hasTerm([island.title, island.description, ...(island.tags || [])].join(' '), value)) ||
      (target === 'Category' && game.profile.categories.some(category => category.toLowerCase() === value.toLowerCase() && belongs(game, category)));
    if (!condition) return [];
    const previous = game.daily.filter(row => row.date !== game.latest?.date && row.peakCCU != null).map(row => row.peakCCU!);
    const current = island.concurrent ?? null;
    const recent = game.age != null && game.age <= 7;
    const fresh = !!island.observedAt && Date.parse(island.observedAt) > Date.now() - 86_400_000;
    let measured: number | null = null;
    if (event === 'New release CCU' && recent && fresh) measured = current;
    if (event === 'Daily peak growth %') measured = game.growth;
    if (event === 'New observed peak' && previous.length && game.latest?.peakCCU != null && game.latest.peakCCU > Math.max(...previous)) measured = game.latest.peakCCU;
    if (event === 'Comeback' && game.comeback) measured = game.latest?.peakCCU ?? null;
    if (event === 'Category gaining traction' && recent && fresh && ['Rising', 'Breakout', 'Sustained Hit'].includes(game.stage)) measured = current;
    if (measured == null || measured < threshold) return [];
    const at = event === 'New release CCU' || event === 'Category gaining traction' ? island.observedAt! : game.latest?.date || '';
    if (!at) return [];
    const signature = event === 'New release CCU' || event === 'Category gaining traction' ? 'lifetime' : at.slice(0, 10);
    return [{ id: [rule.id, island.code, signature].join(':'), title: island.title, code: island.code, event, value: measured, at }];
  }));
}
