'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Art, Chart, compact, ErrorState, Loading, number, Segments, Spark, useData, utc } from './components';
import { sections } from '../lib/intelligence/sections.mjs';
import { belongs, benchmarks, groupedHistory, marketGames, opportunities, recentIn, risingGames, sameCohortGrowth, tagEvidence } from '../lib/intelligence/analysis';
import { CATEGORIES, DAY, DEFAULT_THRESHOLDS, order } from '../lib/intelligence/model';
import { defaultResearch, useResearch } from './research-store';
import { Alerts, Compare, Research, Reports, Settings, ThumbnailLibrary } from './intelligence-tools';

const colors = ['#c7f66d', '#a791fa', '#74d8f3', '#fcb879', '#fa8da2'];
const categoryMap = { tycoon: 'Tycoon', steal: 'Steal', roguelike: 'Roguelike' };
const about = {
  market: 'Compare demand, retention and momentum across the tracked Fortnite Creative sample.',
  rising: 'Find breakout candidates published in the last seven days using original Fortnite publication dates.',
  tycoon: 'Follow Tycoon launches, player demand and the mechanics that appear in public island listings.',
  steal: 'Explore exact Steal matches and related collection concepts.',
  roguelike: 'Research Roguelike and Roguelite islands and adjacent progression games.',
  releases: 'Track original publication dates, first observed peaks and launch trajectories.',
  comebacks: 'Find older games rebounding after a quiet period in their measured history.',
  opportunities: 'Compare observed demand, competition and engagement with your development effort.',
  compare: 'Compare up to five islands on a shared calendar or align their launch timelines.',
  thumbnails: 'Browse and save island covers, style tags and composition notes.',
  research: 'Record playtests, gameplay references and ideas for future islands.',
  alerts: 'Track games, creators, keywords and categories. Review alerts against your thresholds.',
  reports: 'Review daily findings, measured trends and areas to investigate.',
  settings: 'Manage your research account, thresholds and data collection coverage.',
  search: 'Search tracked game metadata and your personal research.'
};
export const na = value => value == null ? 'N/A' : number(value);
export const pct = value => value == null ? 'N/A' : number(value) + '%';
export const retention = value => value == null ? 'N/A' : pct(value * 100);
export const dateLabel = value => value ? utc(value) + ', ' + new Date(value).getUTCFullYear() : 'N/A';
export const pointSeries = (game, key = 'peakCCU') => game.daily.map(row => ({ timestamp: row.date + 'T00:00:00.000Z', value: row[key] }));
const audience = game => game.island.concurrent;
const titles = Object.entries(sections).filter(([key]) => !['search', 'settings'].includes(key));

export function Panel({ title, subtitle, children, action }) {
  return <section className="panel leaderboard iq-panel"><div className="panel-title"><div><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>{action}</div>{children}</section>;
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

function MetricTiles({ entries }) {
  return <div className="stats-grid iq-stats">{entries.map(([label, value, caption]) => <div key={label} className="panel stat"><div className="stat-top">{label}</div><div className="stat-bottom"><strong>{value}</strong></div>{caption && <p>{caption}</p>}</div>)}</div>;
}

export function GameTable({ games, limit = 10, label = 'Tracked islands', release = false }) {
  if (!games.length) return <Empty>No islands meet these criteria in the available sample.</Empty>;
  return <div className="table-scroll"><table aria-label={label}><thead><tr><th>Island</th><th>Original release</th><th>Latest CCU</th><th>Peak CCU</th><th>Daily users</th><th>Minutes played</th><th>Avg. min</th><th>D1 / D7</th><th>24h peak growth</th><th>{release ? 'First peak / growth' : 'Momentum / score'}</th></tr></thead><tbody>
    {games.slice(0, limit).map(game => {
      const { island, latest, profile } = game;
      return <tr key={island.code}>
        <td><Link className="island-cell" href={'/island/' + island.code}><Art item={island}/><span><strong>{island.title}</strong><small>{island.code} · {island.creatorName || island.creatorCode || 'N/A'} · {profile.categories.join(', ') || island.genre || island.tags?.[0] || 'N/A'}</small></span></Link></td>
        <td>{dateLabel(island.publishedAt)}<small className="iq-secondary">{game.age == null ? 'Date unavailable' : Math.floor(game.age) + ' days since release'}</small></td>
        <td>{na(island.concurrent)}<small className="iq-secondary">{island.observedAt ? utc(island.observedAt, true) + ' UTC' : 'Time unavailable'}</small></td>
        <td>{na(game.peak)}</td><td>{na(latest?.uniquePlayers)}</td><td>{na(latest?.minutesPlayed)}</td><td>{na(latest?.averageMinutesPerPlayer)}</td>
        <td>{retention(latest?.d1)} / {retention(latest?.d7)}</td>
        <td><span className={game.growth > 0 ? 'movement up' : game.growth < 0 ? 'movement down' : ''}>{pct(game.growth)}</span><Spark points={pointSeries(game)} positive={game.growth >= 0}/></td>
        <td>{release ? <>{na(game.firstPeak)} / {pct(game.sinceFirst)}</> : <><strong>{game.stage}</strong><small className="iq-secondary">{pct(game.momentum)} · {game.score == null ? 'N/A' : game.score + '/100'}</small></>}</td>
      </tr>;
    })}
  </tbody></table></div>;
}

function Coverage({ data }) {
  return <div className="panel-foot">{data.archived ? 'Supabase archive and live sample' : 'Live sample · Epic supplies up to seven days of metrics'} · {number(data.scanned)} releases scanned on this page · {utc(data.at, true)} UTC. Latest CCU is the Fortnite listing’s reported count. Daily figures use completed UTC intervals. N/A means the source or a comparison period was unavailable.</div>;
}

function RisingCards({ games }) {
  if (!games.length) return <Empty>No qualifying rise in this sample. Try another release page, time range or CCU threshold.</Empty>;
  return <div className="iq-cards">{games.slice(0, 12).map(game => <article key={game.island.code} className="iq-card">
    <Link href={'/island/' + game.island.code}><Art item={game.island} className="iq-cover"/><strong>{game.island.title}</strong></Link>
    <small>{game.island.code} · {game.island.creatorName || game.island.creatorCode} · {game.profile.categories.join(', ') || game.island.genre || game.island.tags?.[0] || 'Unclassified'}</small>
    <small>{dateLabel(game.island.publishedAt)} · {Math.floor(game.age)} days since release</small>
    <div className="iq-card-stat"><b>{na(game.island.concurrent)} <small>CCU</small></b><span className="tag">{game.stage}</span></div>
    <dl className="iq-readings">
      <div><dt>Peak</dt><dd>{na(game.peak)}</dd></div><div><dt>Daily users</dt><dd>{na(game.latest?.uniquePlayers)}</dd></div>
      <div><dt>Minutes</dt><dd>{na(game.latest?.minutesPlayed)}</dd></div><div><dt>Avg. minutes</dt><dd>{na(game.latest?.averageMinutesPerPlayer)}</dd></div>
      <div><dt>D1 / D7</dt><dd>{retention(game.latest?.d1)} / {retention(game.latest?.d7)}</dd></div><div><dt>24h peak growth</dt><dd>{pct(game.growth)}</dd></div>
      <div><dt>Momentum</dt><dd>{pct(game.momentum)}</dd></div><div><dt>Breakout score</dt><dd>{game.score == null ? 'N/A' : game.score + '/100'}</dd></div>
    </dl>
    <div className="iq-card-stat"><small>{game.island.observedAt ? utc(game.island.observedAt, true) + ' UTC' : 'Freshness unavailable'}</small><Spark points={game.hourly.some(point => point.value != null) ? game.hourly : pointSeries(game)} positive={game.momentum >= 0}/></div>
    <details><summary>Score inputs</summary><p>{Object.entries(game.factors).map(([label, value]) => label + ' ' + na(value)).join(' · ')}</p></details>
  </article>)}</div>;
}

function FilterCategory({ value, setValue }) {
  return <label>Category <select value={value} onChange={event => setValue(event.target.value)}><option value="">All categories</option>{CATEGORIES.map(category => <option key={category}>{category}</option>)}</select></label>;
}

function ReleaseView({ games, data, rising, cursor, setCursor }) {
  const [period, setPeriod] = useState('7');
  const [minimum, setMinimum] = useState(0);
  const [category, setCategory] = useState('');
  const [keyword, setKeyword] = useState('');
  const now = Date.now();
  const matching = games.filter(game => (!category || game.profile.categories.includes(category)) &&
    (!keyword || [game.island.title, game.island.creatorCode, game.island.description, ...(game.island.tags || [])].join(' ').toLowerCase().includes(keyword.toLowerCase())));
  const verified = matching.filter(game => recentIn(game, period, now));
  const selected = rising ? risingGames(verified, 7, minimum) : verified.toSorted((a, b) => Date.parse(b.island.publishedAt) - Date.parse(a.island.publishedAt));
  const missing = matching.filter(game => game.age == null || (game.age <= 7 && game.stage === 'Insufficient data'));
  const choices = [['today', 'Today'], ...(!rising ? [['yesterday', 'Yesterday']] : []), ['3','Last 3 days'], ['7','Last 7 days'], ...(!rising ? [['30','Last 30 days']] : [])];
  return <>
    <Panel title={rising ? 'Breakout candidates' : 'Publication tracker'} subtitle={rising ? 'Scores combine volume, measured momentum, engagement, sustained play and similarly aged peers.' : 'First reported daily peak, growth since first observation and daily history.'}>
      <div className="iq-controls"><Segments entries={choices} value={period} change={setPeriod} label="Release window"/><FilterCategory value={category} setValue={setCategory}/>
        {rising ? <label>Minimum latest CCU <select value={minimum} onChange={event => setMinimum(+event.target.value)}>{[0, 50, 100, 500, 1000].map(value => <option value={value} key={value}>{value ? number(value) : 'Any'}</option>)}</select></label> : <label>Keyword <input value={keyword} onChange={event => setKeyword(event.target.value)} placeholder="Title, creator or mechanic"/></label>}
      </div>
      {rising ? <RisingCards games={selected}/> : <GameTable games={selected} limit={40} release/>}
      <div className="pagination"><button className="secondary-button" onClick={() => setCursor(null)} disabled={!cursor}><ChevronLeft size={15}/> Newest page</button><button className="secondary-button" onClick={() => setCursor(data.cursor)} disabled={!data.cursor}>Older releases <ChevronRight size={15}/></button></div>
      <Coverage data={data}/>
    </Panel>
    {!rising && <Panel title="Early signals" subtitle="Promising releases still below the Rising threshold"><GameTable games={risingGames(verified).filter(game => game.stage === 'Early Signal')}/></Panel>}
    <Panel title="Insufficient data" subtitle="These records need a verified publication date or enough reported CCU history."><GameTable games={missing} release={!rising}/></Panel>
  </>;
}

function EvidenceTable({ rows }) {
  return rows.length ? <div className="table-scroll"><table><thead><tr><th>Listing signal</th><th>Games in sample</th><th>New this week</th><th>Median latest CCU</th><th>Median 24h growth</th></tr></thead><tbody>{rows.map(row => <tr key={row.label}><td>{row.label}</td><td>{row.count}</td><td>{row.newCount}</td><td>{na(row.medianCcu)}</td><td>{pct(row.growth)}</td></tr>)}</tbody></table></div> : <Empty>No matching listing terms in this sample.</Empty>;
}

function CategoryView({ games, category, data }) {
  const [related, setRelated] = useState(false);
  const [subtype, setSubtype] = useState('');
  const exact = games.filter(game => belongs(game, category));
  const adjacent = games.filter(game => belongs(game, category, true) && !belongs(game, category));
  const types = tagEvidence(exact, 'subtypes');
  const selected = (related ? adjacent : exact).filter(game => !subtype || game.profile.subtypes.includes(subtype));
  const bench = benchmarks(selected);
  const themes = tagEvidence(selected, 'themes');
  const mechanics = tagEvidence(selected, 'mechanics');
  return <>
    <MetricTiles entries={[[category + ' tracked', na(bench.size)], ['Median playtime', na(bench.playtime), 'Minutes per player'], ['Median D1', retention(bench.d1)], ['Median D7', retention(bench.d7)]]}/>
    <Panel title={category + ' performance'} subtitle="Compare observed activity, growth and retention in the tracked sample">
      <div className="iq-controls">
        {category !== 'Tycoon' && <Segments label="Classification" entries={[[false, category === 'Steal' ? 'Exact Steal' : 'Roguelike / Roguelite'], [true, 'Related concepts']]} value={related} change={setRelated}/>}
        {category === 'Tycoon' && <label>Subtype <select value={subtype} onChange={event => setSubtype(event.target.value)}><option value="">All Tycoon games</option>{types.map(row => <option key={row.label}>{row.label}</option>)}</select></label>}
      </div>
      <GameTable games={order(selected, audience)}/><Coverage data={data}/>
    </Panel>
    <Panel title="Rising releases" subtitle="Verified releases in the past seven days"><RisingCards games={risingGames(selected)}/></Panel>
    <div className="detail-grid">
      <Panel title="Fastest growers"><GameTable games={order(selected.filter(game => game.growth > 0), game => game.growth)} limit={5}/></Panel>
      <Panel title="Highest D1 retention"><GameTable games={order(selected, game => game.latest?.d1)} limit={5}/></Panel>
    </div>
    <Panel title="Recently published"><GameTable games={selected.filter(game => recentIn(game, '30', Date.now())).toSorted((a,b) => a.age - b.age)} release/></Panel>
    <Panel title="Tracked category history" subtitle="Sum of reported daily island peaks. Sample coverage can change each day."><div className="iq-chart"><Chart series={[{ name: category, color: colors[0], values: groupedHistory(selected) }]}/></div></Panel>
    <Panel title="Themes and collectibles" subtitle="Signals found in public listing text and tags. Counts describe this sample."><EvidenceTable rows={themes}/></Panel>
    <Panel title="Gameplay mechanics" subtitle="Terms in listing descriptions and your manual gameplay tags"><EvidenceTable rows={mechanics}/></Panel>
    {!!types.length && <Panel title="Tycoon subtypes"><EvidenceTable rows={types}/></Panel>}
    <Panel title="Emerging themes" subtitle="Themes with verified new releases and positive median growth"><EvidenceTable rows={themes.filter(row => row.newCount && row.growth > 0)}/></Panel>
    <Panel title="Declining themes" subtitle="Themes with negative median growth"><EvidenceTable rows={themes.filter(row => row.growth < 0)}/></Panel>
    <Panel title="Concepts to investigate" subtitle="Editorial hypotheses for playtesting"><ul className="iq-list">{(category === 'Steal' ? [
      'Test a heist built around recovering exhibits or lost artifacts.',
      'Try collecting parts that unlock escape routes and change the chase.'
    ] : category === 'Tycoon' ? [
      'Prototype a shop with hands-on restocking and short customer queues.',
      'Test a production chain where players choose which machines to automate.'
    ] : ['Playtest a compact boss route with randomized abilities.', 'Compare branching upgrade choices with a persistent unlock track.']).map(idea => <li key={idea}>{idea}</li>)}</ul><div className="panel-foot">Validate the concept against the observed sample and competitor playtests.</div></Panel>
  </>;
}

function OverviewMarket({ games, data }) {
  const [period, setPeriod] = useState('7');
  const now = Date.now();
  const days = period === '24h' ? 1 : Number(period);
  const after = new Date(now - (days + 1) * DAY).toISOString().slice(0, 10);
  const active = games.filter(game => game.island.concurrent != null && Date.parse(game.island.observedAt) > now - DAY);
  const concurrent = active.length ? active.reduce((sum, game) => sum + game.island.concurrent, 0) : null;
  const genreGroups = new Map();
  for (const game of games) {
    const genre = game.island.genre || game.profile.categories[0] || 'Other / unclassified';
    genreGroups.set(genre, [...(genreGroups.get(genre) || []), game]);
  }
  const groups = [...genreGroups].map(([genre, rows]) => {
    const observed = rows.filter(game => active.includes(game));
    return { genre, rows, concurrent: observed.length ? observed.reduce((sum, game) => sum + game.island.concurrent, 0) : null, change: sameCohortGrowth(rows, days, now) };
  });
  const ecosystem = data.ecosystem.inMatchPeakCCU || [];
  const range = ecosystem.filter(point => point.timestamp.slice(0, 10) > after);
  const liveHistory = range.length === 1 && period === '24h' ? ecosystem.slice(-2) : range;
  const daily = sameCohortGrowth(games, 1, now), weekly = sameCohortGrowth(games, 7, now);
  return <>
    <MetricTiles entries={[[data.archived ? 'Archived islands' : 'Sampled islands', na(data.tracked)], ['Tracked latest CCU', na(concurrent), active.length + ' recent observations'], ['Official genres', na(data.genres.length)], ['Verified new releases', na(games.filter(game => recentIn(game, period === '24h' ? 'today' : period, now)).length), 'In selected window']]}/>
    <Panel title="Market growth" subtitle="Epic’s ecosystem peak in-match concurrency" action={<Segments entries={[[ '24h','24H'],['7','7D'],['30','30D'],['90','90D']]} value={period} change={setPeriod} label="Market history range"/>}>
      <div className="iq-chart"><Chart series={[{ name: 'In-match peak', color: colors[0], values: liveHistory }]}/></div>
      <div className="panel-foot">{liveHistory.length} daily points available · Same-island peak growth {pct(sameCohortGrowth(games, days, now).growth)} across {sameCohortGrowth(games, days, now).pairs} comparable islands.</div>
      <Coverage data={data}/>
    </Panel>
    <Panel title="Genre distribution and momentum" subtitle="Each island contributes to one sample group. Sorting uses observed current CCU.">
      <div className="table-scroll"><table><thead><tr><th>Genre</th><th>Tracked</th><th>Reported CCU</th><th>Share</th><th>Peak growth</th><th>Comparable islands</th></tr></thead><tbody>{[...groups].sort((a,b) => (b.concurrent ?? -1) - (a.concurrent ?? -1)).map(group => <tr key={group.genre}><td>{group.genre}</td><td>{group.rows.length}</td><td>{na(group.concurrent)}</td><td>{pct(concurrent && group.concurrent != null ? group.concurrent / concurrent * 100 : null)}</td><td className={group.change.growth > 0 ? 'movement up' : group.change.growth < 0 ? 'movement down' : ''}>{pct(group.change.growth)}</td><td>{group.change.pairs}</td></tr>)}</tbody></table></div>
    </Panel>
    <MetricTiles entries={[[ 'Daily same-island growth', pct(daily.growth), daily.pairs + ' matched islands'], ['Weekly same-island growth', pct(weekly.growth), weekly.pairs + ' matched islands']]}/>
    <Panel title="Top 10 by latest concurrency"><GameTable games={order(active, audience)}/></Panel>
    <Panel title="Top 10 by daily unique players"><GameTable games={order(games, game => game.latest?.uniquePlayers)}/></Panel>
    <Panel title="Top 10 by player growth" subtitle="Largest absolute gains in daily peak CCU"><GameTable games={order(games.filter(game => game.delta > 0), game => game.delta)}/></Panel>
    <Panel title="Top 10 by Day 1 retention"><GameTable games={order(games, game => game.latest?.d1)}/></Panel>
    <Panel title="Newest verified releases"><GameTable games={games.filter(game => recentIn(game, '7', now)).toSorted((a,b) => a.age - b.age)} release/></Panel>
  </>;
}

function Comebacks({ games }) {
  const selected = order(games.filter(game => game.comeback), game => game.delta);
  return <Panel title="Comeback signals" subtitle="Older islands with a meaningful new peak at least twice their preceding three-day average">
    {selected.length ? selected.slice(0, 12).map(game => <div className="iq-comeback" key={game.island.code}>
      <Link className="island-cell" href={'/island/' + game.island.code}><Art item={game.island}/><span><strong>{game.island.title}</strong><small>{game.comeback} · Latest peak {na(game.latest?.peakCCU)} · 24h {pct(game.growth)}</small></span></Link>
      <Chart series={[{ name: 'Daily peak CCU', color: colors[0], values: pointSeries(game).slice(-30) }]}/>
      <p className="panel-foot">Latest known update {dateLabel(game.island.updatedAt)}. {game.imageHistory?.length > 1 ? 'A thumbnail change is present in the archive. ' : ''}The chart shows timing and activity.</p>
    </div>) : <Empty>No comeback matches in the available history.</Empty>}
  </Panel>;
}

function Opportunities({ games }) {
  const [complexity, setComplexity] = useState(3), [weeks, setWeeks] = useState(4);
  const results = opportunities(games, complexity, weeks, Date.now());
  return <Panel title="Evidence-backed opportunities" subtitle="Track demand relative to the number and strength of observed competitors">
    <div className="iq-controls"><label>Complexity (1–5) <input type="number" min="1" max="5" value={complexity} onChange={event => setComplexity(Math.max(1, Math.min(5, +event.target.value)))}/></label><label>Build time (weeks) <input type="number" min="1" max="52" value={weeks} onChange={event => setWeeks(Math.max(1, Math.min(52, +event.target.value)))}/></label></div>
    {results.length ? <div className="iq-cards">{results.slice(0, 18).map(row => <article className="iq-card" key={row.category + row.theme}><small>{row.category}</small><h3>{row.theme}</h3><div className="iq-card-stat"><b>{row.score}/100</b><span className="tag">{row.largestShare >= 0.75 ? 'Leader-dominated' : row.growth > 20 ? 'Growing' : row.competition <= 3 ? 'Few sampled competitors' : 'Established sample'}</span></div>
      <dl className="iq-readings"><div><dt>Observed CCU</dt><dd>{na(row.demand)}</dd></div><div><dt>Competitors</dt><dd>{row.competition}</dd></div><div><dt>Growth</dt><dd>{pct(row.growth)}</dd></div><div><dt>New rising games</dt><dd>{row.rising}/{row.newCount}</dd></div><div><dt>Median playtime</dt><dd>{na(row.playtime)}</dd></div><div><dt>Median D1</dt><dd>{retention(row.d1)}</dd></div></dl>
      <ul className="iq-list">{row.examples.map(item => <li key={item.code}><Link href={'/island/' + item.code}>{item.title}</Link></li>)}</ul>
      <p>Prototype a {row.category.toLowerCase()} loop around {row.theme.toLowerCase()} and compare it with the strongest observed islands.</p>
      <details><summary>Calculation and risks</summary><p>{Object.entries(row.factors).map(([key, value], index) => key + ' ' + na(value) + ' (weight ' + [20,10,13,8,8,8,9,8,8,8][index] + ')').join(' · ')}</p><p>Available factors are reweighted to 100. Growth uses {row.pairedIslands} matched islands. Coverage and listing classifications limit this research estimate.</p></details>
    </article>)}</div> : <Empty>At least two qualifying islands with reported demand are needed for a scored concept.</Empty>}
  </Panel>;
}

const filtersInitial = { q: '', category: '', creator: '', age: '', since: '', min: '', growth: '', playtime: '', retention: '', score: '' };
function SearchView({ games, query, research }) {
  const [filters, setFilters] = useState({ ...filtersInitial, q: typeof query.q === 'string' ? query.q : '' });
  const [name, setName] = useState('');
  const update = (key, value) => setFilters(current => ({ ...current, [key]: value }));
  const indexed = (game) => [game.island.title, game.island.code, game.island.creatorCode, game.island.creatorName, game.island.description, game.island.genre, ...game.profile.categories, ...game.profile.mechanics, ...(game.island.tags || [])].join(' ').toLowerCase();
  const selected = games.filter(game => indexed(game).includes(filters.q.toLowerCase()) &&
    (!filters.category || game.profile.categories.includes(filters.category)) &&
    (!filters.creator || [game.island.creatorCode, game.island.creatorName].join(' ').toLowerCase().includes(filters.creator.toLowerCase())) &&
    (!filters.age || game.age != null && game.age <= +filters.age) &&
    (!filters.since || game.island.publishedAt >= filters.since) &&
    [[filters.min, game.island.concurrent], [filters.growth, game.growth], [filters.playtime, game.latest?.averageMinutesPerPlayer], [filters.retention, game.latest?.d1 == null ? null : game.latest.d1 * 100], [filters.score, game.score]].every(([value, metric]) => value === '' || metric != null && metric >= +value));
  const saved = research.entries('filter');
  const notes = filters.q.trim() ? research.entries('notes').filter(row => JSON.stringify(row.body).toLowerCase().includes(filters.q.toLowerCase())) : [];
  return <Panel title="Search and saved filters" subtitle="Searches the tracked dataset and your own notes." action={<Link className="text-link" href={'/islands?q=' + encodeURIComponent(filters.q)}>Browse Epic catalogue</Link>}>
    <form onSubmit={event => event.preventDefault()} className="iq-controls">
      <label>Search <input value={filters.q} onChange={event => update('q', event.target.value)} placeholder="Title, code, metadata or tags"/></label>
      <FilterCategory value={filters.category} setValue={value => update('category', value)}/>
      {Object.entries({creator:'Creator',age:'Max. age (days)',min:'Min. CCU',growth:'Min. growth %',playtime:'Min. avg. minutes',retention:'Min. D1 %',score:'Min. score'}).map(([key, label]) => <label key={key}>{label} <input value={filters[key]} type={key === 'creator' ? 'text' : 'number'} onChange={event => update(key, event.target.value)}/></label>)}
      <label>Released after <input type="date" value={filters.since} onChange={event => update('since', event.target.value)}/></label>
    </form>
    <div className="iq-controls"><label>Filter name <input value={name} onChange={event => setName(event.target.value)} maxLength={100}/></label><button className="secondary-button" disabled={!name.trim()} onClick={() => { research.put('filter', name.trim(), filters); setName(''); }}>Save filter</button><label>Saved filters <select value="" onChange={event => { const item = saved.find(row => row.item_key === event.target.value); if (item) setFilters({ ...filtersInitial, ...item.body }); }}><option value="">Choose filter</option>{saved.map(row => <option key={row.item_key}>{row.item_key}</option>)}</select></label></div>
    <GameTable games={selected} limit={100}/>
    {!!notes.length && <ul className="iq-list">{notes.map(row => <li key={row.item_key}><Link href={'/intelligence/research?note=' + encodeURIComponent(row.item_key)}>{row.body.title || row.item_key}</Link></li>)}</ul>}
  </Panel>;
}

export function Intelligence({ section, query }) {
  const research = useResearch();
  const [cursor, setCursor] = useState(null);
  const standalone = ['settings', 'research', 'compare'].includes(section);
  const releaseMode = ['rising', 'releases'].includes(section);
  const url = standalone ? null : '/api/intelligence/market?' + new URLSearchParams({ mode: releaseMode || categoryMap[section] ? section : 'market', ...(cursor ? {cursor} : {}) });
  const { data, loading, error, retry } = useData(url);
  const config = research.get('settings', 'market') || defaultResearch;
  const games = useMemo(() => data ? marketGames(data.rows, Date.now(), { ...DEFAULT_THRESHOLDS, ...config.thresholds }, config.keywords, Object.fromEntries(research.entries('classification').map(item => [item.item_key, item.body]))) : [], [data, config, research.items]);
  return <>
    <div className="page-heading"><div><div className="eyebrow"><i/>MARKET INTELLIGENCE</div><h1>{sections[section]}</h1><p>{about[section]}</p></div></div>
    <nav aria-label="Market tools" className="iq-nav">{titles.map(([key, title]) => <Link key={key} href={'/intelligence/' + key} aria-current={key === section ? 'page' : undefined} className={key === section ? 'selected' : ''}>{title}</Link>)}<Link href="/intelligence/settings">Settings</Link></nav>
    {section === 'settings' ? <Settings research={research}/> : section === 'research' ? <Research research={research} code={query.code} note={query.note}/> : section === 'compare' ? <Compare query={query} research={research}/> :
      loading ? <Loading/> : error ? <ErrorState error={error} retry={retry}/> : data ? <>
        {section === 'market' && <OverviewMarket games={games} data={data}/>}
        {releaseMode && <ReleaseView games={games} data={data} rising={section === 'rising'} cursor={cursor} setCursor={setCursor}/>}
        {categoryMap[section] && <CategoryView games={games} data={data} category={categoryMap[section]}/>}
        {section === 'comebacks' && <Comebacks games={games}/>}
        {section === 'opportunities' && <Opportunities games={games}/>}
        {section === 'thumbnails' && <ThumbnailLibrary games={games} research={research}/>}
        {section === 'alerts' && <Alerts games={games} research={research}/>}
        {section === 'reports' && <Reports games={games} data={data}/>}
        {section === 'search' && <SearchView games={games} query={query} research={research}/>}
      </> : null}
  </>;
}
