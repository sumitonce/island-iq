'use client';

import { IslandResearch } from './intelligence-tools';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bookmark, ChartNoAxesCombined, ChevronLeft, ChevronRight, Clock3, Copy, Crosshair, ExternalLink, Flame, Gamepad2, Layers3, Search, Users } from 'lucide-react';
import { BackLink, Dot, More, Movement } from './shell';
import { Art, Change, Chart, compact, ErrorState, INTERVALS, ISLAND_METRICS, Loading, number, Save, Segments, Table, useData, useWatchlist, utc } from './components';

const TREND_TABS = [['rising', 'Rising'], ['falling', 'Falling'], ['entering', 'Entering'], ['exiting', 'Exiting']];
const COLORS = ['#c7f66d', '#a791fa', '#74d8f3', '#fcb879'];
const CODE = /^\d{4}-\d{4}-\d{4}$/;
const ISLAND_ID = /^(?:\d{4}-\d{4}-\d{4}|experience_[a-z0-9_]{1,50}|[a-z0-9]+(?:-[a-z0-9]+){0,5})$/;
const percent = value => value == null ? '—' : number(value * 100) + '%';
const last = points => points?.at(-1)?.value;
const previous = points => points?.at(-2)?.value;

function Header({ marker, title, description, children }) {
  return <div className="page-heading"><div><div className="eyebrow"><i/>{marker}</div><h1>{title}</h1><p>{description}</p></div>{children}</div>;
}

function PanelTitle({ title, subtitle, icon: Icon, children }) {
  return <div className="panel-title"><div>{Icon && <span className="section-icon"><Icon size={18}/></span>}<div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>{children}</div>;
}

function Stat({ icon: Icon, color, name, value, children, note }) {
  return <div className="stat panel"><div className="stat-top"><span className={'stat-icon '+color}><Icon size={17}/></span><span>{name}</span></div><div className="stat-bottom"><strong>{value}</strong>{children}</div><p>{note}</p></div>;
}

function Status({ data, loading, error }) {
  return <div className="feed-status" title={error || 'Time of the latest genre ranking in UTC'}><Dot stale={!!error}/>{error ? 'Saved snapshot' : loading ? 'Syncing data' : 'Data feed active'} <span>{utc(data?.snapshot, true)} UTC</span></div>;
}

function TrendList({ rows = [] }) {
  return rows.length ? <div className="mini-list">{rows.map(row =>
    <Link key={row.code} className="mini-row" href={'/island/' + row.code}>
      <Art item={row}/><span className="mini-name"><strong>{row.title}</strong><small>{row.genre}</small></span><Movement n={row.delta}/>
    </Link>
  )}</div> : <div className="empty inline">No matching rank changes in this snapshot.</div>;
}

export function Overview({ initial }) {
  const [interval, setInterval] = useState('day');
  const [tab, setTab] = useState('rising');
  const watch = useWatchlist();
  const feed = useData('/api/pulse', initial);
  const slice = useData(interval !== 'day' ? '/api/pulse?interval=' + interval : null);
  const data = feed.data || initial;
  const matches = data.metrics?.inMatchPeakCCU;
  const clients = data.metrics?.inClientPeakCCU;
  const market = interval === 'day' ? data.metrics : slice.data?.metrics;
  const topMove = data.rising[0];
  return <>
    <Header marker="FORTNITE CREATIVE" title="Ecosystem overview" description="Track player activity, discover islands and see what’s moving up the ranks."><div className="iq-overview-link"><Status data={data} {...feed}/><More href="/intelligence/market">Market intelligence</More></div></Header>
    <div className="stats-grid">
      <Stat icon={Users} color="green" name="Peak in-client" value={compact(last(clients))} note="Last complete UTC day"><Change current={last(clients)} previous={previous(clients)}/></Stat>
      <Stat icon={Gamepad2} color="purple" name="Peak in-match" value={compact(last(matches))} note="Last complete UTC day"><Change current={last(matches)} previous={previous(matches)}/></Stat>
      <Stat icon={Layers3} color="blue" name="Genres tracked" value={number(data.genres.length)} note="Official Epic genre leaderboards"/>
      <Stat icon={Flame} color="orange" name="Biggest climber" value={topMove ? '+' + topMove.delta : '—'} note={topMove?.title || '24-hour genre rank change'}/>
    </div>
    <div className="overview-grid">
      <section className="panel activity-panel">
        <PanelTitle title="Player activity" subtitle="Fortnite ecosystem · peak concurrent players"><Segments entries={INTERVALS} value={interval} change={setInterval} label="Activity time range"/></PanelTitle>
        <div className="legend"><span><i style={{background: COLORS[0]}}/> In-client</span><span><i style={{background: COLORS[1]}}/> In-match</span></div>
        {interval !== 'day' && slice.loading ? <Loading/> : interval !== 'day' && slice.error ? <ErrorState error={slice.error} retry={slice.retry}/> :
          <Chart interval={interval} series={[{ name: 'In-client', color: COLORS[0], values: market?.inClientPeakCCU }, { name: 'In-match', color: COLORS[1], values: market?.inMatchPeakCCU }]}/>}
        <div className="chart-footer"><Clock3 size={13}/> Completed intervals · UTC</div>
      </section>
      <section className="panel radar-panel">
        <PanelTitle title="Trend radar" subtitle="24-hour genre rank movement" icon={ChartNoAxesCombined}/>
        <Segments entries={TREND_TABS.slice(0,2)} value={tab} change={setTab} label="Rank direction"/>
        <TrendList rows={data[tab].slice(0, 4)}/>
        <div className="radar-footer"><More href={'/trends?view=' + tab}>Open trend radar</More></div>
      </section>
    </div>
    <section className="panel leaderboard">
      <PanelTitle title="Top islands" subtitle={'Daily active players among top-ranked islands across Epic genres'}><More href="/islands">Explore islands</More></PanelTitle>
      <Table rows={data.leaders.slice(0, 8)} watch={watch}/>
      <div className="panel-foot">Based on the top three candidates from each available genre leaderboard. Daily figures are from the last complete UTC day.</div>
    </section>
  </>;
}

export function Trends({ initial, view }) {
  const [tab, setTab] = useState(TREND_TABS.some(([key]) => key === view) ? view : 'rising');
  const feed = useData('/api/pulse', initial);
  const data = feed.data || initial;
  const watch = useWatchlist();
  const lead = data.rising[0], fall = data.falling[0];
  return <>
    <Header marker="MARKET INTELLIGENCE" title="Trend radar" description="See which islands climbed, slipped or broke into their genre’s top ranks."><Status data={data} {...feed}/></Header>
    <div className="stats-grid">
      <Stat icon={ArrowUpRight} color="green" name="Largest rise" value={lead ? '+' + lead.delta : '—'} note={lead?.title || 'No comparable movement'}/>
      <Stat icon={ArrowDownRight} color="orange" name="Largest fall" value={fall ? fall.delta : '—'} note={fall?.title || 'No comparable movement'}/>
      <Stat icon={Layers3} color="purple" name="Comparable genres" value={number(data.comparedGenres)} note="Genre snapshots available 24h apart"/>
      <Stat icon={Clock3} color="blue" name="Lookback" value="24h" note="Between official hourly snapshots"/>
    </div>
    <section className="panel leaderboard">
      <PanelTitle title="Genre rank movers" subtitle="Islands compared across a 24-hour window"><Segments entries={TREND_TABS} change={setTab} value={tab} label="Rank movement"/></PanelTitle>
      {data[tab].length ? <Table rows={data[tab]} mode="movement" watch={watch}/> : <div className="empty">No comparable islands for this view.</div>}
      <div className="panel-foot">Rising and falling compare islands present in the top 60 at both snapshots. Entering and exiting show islands crossing between the top 18 and outside the top 60. If an island qualifies in several genres, its strongest result is shown.</div>
    </section>
    <section className="panel leaderboard">
      <PanelTitle title="Genre coverage" subtitle="Open a genre to browse its official leaderboard"/>
      <div className="genre-grid">{data.genres.map(genre => <Link href={'/islands?genre=' + genre.slug} key={genre.slug}><Layers3 size={17}/><span><strong>{genre.displayName}</strong><small>{number(genre.total)} ranked islands</small></span><ChevronRight size={16}/></Link>)}</div>
    </section>
  </>;
}

export function Directory() {
  const params = useSearchParams(), router = useRouter();
  const search = params.get('q') || '', genre = params.get('genre') || '';
  const [query, setQuery] = useState(search);
  useEffect(() => setQuery(search), [search]);
  const watch = useWatchlist();
  const url = new URLSearchParams();
  for (const [input, key] of [['after', 'after'], ['before', 'before'], ['at', 'at']]) if (params.get(input)) url.set(key, params.get(input));
  if (genre) url.set('genre', genre);
  if (search && !CODE.test(search)) url.set('search', search);
  const { data, loading, error, retry } = useData('/api/catalog?' + url);
  function navigate(values) {
    const next = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
    router.push('/islands' + (next.size ? '?' + next : ''));
  }
  function submit(event) {
    event.preventDefault();
    const term = query.trim();
    if (CODE.test(term)) router.push('/island/' + term);
    else navigate({ q: term });
  }
  const page = data?.page;
  return <>
    <Header marker="ISLAND DISCOVERY" title="Island explorer" description="Browse public islands by release or open an official genre leaderboard."/>
    <section className="panel leaderboard">
      <div className="directory-tools">
        <form className="search directory-search" onSubmit={submit}><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Filter by title, creator or tag…" aria-label="Filter island catalogue"/><button className="secondary-button" type="submit">Search</button></form>
        <label className="sr-only" htmlFor="genre-select">Genre</label>
        <select id="genre-select" value={genre} onChange={event => navigate({ genre: event.target.value })}><option value="">All islands · newest first</option>{genre && !data && <option value={genre}>{genre}</option>}{data?.genres?.map(item => <option key={item.slug} value={item.slug}>{item.displayName}</option>)}</select>
      </div>
      {loading ? <Loading/> : error ? <ErrorState error={error} retry={retry}/> : <>
        <PanelTitle title={search ? 'Search results' : (data.genres.find(item => item.slug === genre)?.displayName || 'Newest releases')} subtitle={search ? 'Matches in ' + data.scanned + (genre ? ' ranked islands on this page.' : ' releases on this page and featured islands when available.') : genre ? number(data.total) + ' ranked islands · ' + utc(data.snapshot, true) + ' UTC' : 'Ordered by first publication in Epic’s public catalogue'}/>
        {data.items.length ? <Table rows={data.items} mode={genre ? 'rank' : 'catalog'} watch={watch} showGenre={!genre}/> : <div className="empty">{data.snapshotAvailable === false ? 'No ranking snapshot was recorded for this hour.' : 'No islands found on this page.'}</div>}
        <div className="pagination"><button className="secondary-button" disabled={!page?.prevCursor} onClick={() => navigate({ genre, q: search, before: page.prevCursor, at: data.snapshot })}><ChevronLeft size={16}/> Previous</button><button className="secondary-button" disabled={!page?.nextCursor} onClick={() => navigate({ genre, q: search, after: page.nextCursor, at: data.snapshot })}>Next <ChevronRight size={16}/></button></div>
      </>}
    </section>
  </>;
}

export function Watchlist() {
  const watch = useWatchlist();
  return <>
    <Header marker="TRACKED ISLANDS" title="Watchlist" description="Keep your go-to islands together and set up market alerts."/>
    <section className="panel leaderboard"><PanelTitle title="Saved islands" subtitle={number(watch.items.length) + (watch.items.length === 1 ? ' island' : ' islands')}><More href="/intelligence/alerts">Watch targets and alerts</More></PanelTitle>
      {watch.items.length ? <Table rows={watch.items} mode="catalog" watch={watch}/> : <div className="empty"><Bookmark size={26}/><strong>Your watchlist is empty</strong><More href="/islands">Find an island to save</More></div>}
    </section>
  </>;
}

function metricFormat(key, value) {
  return key === 'retention' ? percent(value) : key === 'averageMinutesPerPlayer' ? number(value) + (value != null ? ' min' : '') : number(value);
}

function metricSummary(key, rows) {
  return key === 'retention' ? percent(rows?.at(-1)?.d1) : metricFormat(key, last(rows));
}

function metricSeries(key, points) {
  if (key === 'retention') return ['d1', 'd7'].map((retention, index) => ({ name: index === 0 ? 'Day 1' : 'Day 7', color: COLORS[index], values: points?.map(row => ({ timestamp: row.timestamp, value: row[retention] })) }));
  return [{ name: ISLAND_METRICS[key][0], color: COLORS[0], values: points }];
}

function exportCsv(metrics, code, interval) {
  const keys = Object.keys(ISLAND_METRICS).filter(key => metrics[key]);
  const timestamps = [...new Set(keys.flatMap(key => metrics[key].map(point => point.timestamp)))].sort();
  const rows = timestamps.map(time => [time, ...keys.flatMap(key => {
    const point = metrics[key].find(row => row.timestamp === time);
    return key === 'retention' ? [point?.d1, point?.d7] : [point?.value];
  })].join(','));
  const header = ['timestamp', ...keys.flatMap(key => key === 'retention' ? ['retentionD1', 'retentionD7'] : [key])].join(',');
  const url = URL.createObjectURL(new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = code + '-' + interval + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Island({ code }) {
  const [interval, setInterval] = useState('day');
  const [metric, setMetric] = useState('uniquePlayers');
  const [genre, setGenre] = useState('');
  const [copied, setCopied] = useState(false);
  const watch = useWatchlist();
  const valid = code.length <= 60 && ISLAND_ID.test(code);
  const dataUrl = valid ? '/api/island?' + new URLSearchParams({ code, interval, ...(genre && { genre }) }) : null;
  const { data, error, loading, retry } = useData(dataUrl);
  const baseUrl = valid ? '/api/island?code=' + code + '&interval=day' : null;
  const { data: base } = useData(baseUrl === dataUrl ? null : baseUrl);
  const shown = data || base;
  if (!valid || (!shown && (loading || error))) return <><BackLink/>{!valid ? <section className="panel empty">That island code is invalid.</section> : loading ? <Loading/> : <ErrorState error={error} retry={retry}/>}</>;
  if (!shown) return null;
  const island = shown.island, points = data?.metrics;
  const daily = interval === 'day' ? points || base?.metrics : base?.metrics;
  const dailyPlayers = daily?.uniquePlayers;
  const trend = shown.rankHistory;
  const prevRank = trend?.findLast(row => Date.parse(row.timestamp) <= Date.parse(shown.snapshot) - 86400000)?.value;
  const direction = prevRank && shown.genre ? prevRank - shown.genre.rank : null;
  const key = points?.[metric] ? metric : 'uniquePlayers';
  const active = daily?.uniquePlayers?.at(-1)?.value;
  const starts = daily?.plays?.at(-1)?.value;
  const playsPerPlayer = starts != null && active ? starts / active : null;
  const favorites = daily?.favorites?.at(-1)?.value;
  const favoriteShare = favorites != null && active ? favorites / active : null;
  const rankDisplay = shown.genre?.rank;
  const official = CODE.test(island.code) ? 'https://www.fortnite.com/@' + encodeURIComponent(island.creatorCode) + '/' + island.code : 'https://www.fortnite.com/' + (island.displayName || '');
  return <>
    <BackLink/>
    <section className="panel island-hero">
      <Art item={island} className="hero-art"/>
      <div className="island-heading"><div className="eyebrow"><i/> ISLAND ANALYSIS</div><h1>{island.title}</h1>
        <div className="island-meta"><a href={'https://www.fortnite.com/@' + encodeURIComponent(island.creatorCode)} target="_blank" rel="noreferrer">@{island.creatorCode}</a><span>·</span><button className="copy-code" onClick={async () => { try { await navigator.clipboard.writeText(island.displayName || island.code); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); } }}><Copy size={14}/>{copied ? 'Copied' : island.displayName || island.code}</button>{island.createdIn && <span className="tag">{island.createdIn}</span>}</div>
        {island.description && !island.description.startsWith("Come play in Fortnite.") && <p className="island-description">{island.description}</p>}
        <div className="iq-secondary">Original release {island.publishedAt ? new Date(island.publishedAt).toISOString().slice(0,10) : 'N/A'} · Latest update {island.updatedAt ? new Date(island.updatedAt).toISOString().slice(0,10) : 'N/A'} · Latest CCU {island.concurrent == null ? 'N/A' : number(island.concurrent)}</div>
        <div className="tag-row">{[...new Set([island.category, ...(island.tags || [])].filter(Boolean))].map(tag => <span key={tag} className="tag">{tag}</span>)}</div>
        <div className="hero-actions"><Save item={island} watch={watch} labelled/><a className="secondary-button" href={official} target="_blank" rel="noreferrer">View on Fortnite <ExternalLink size={14}/></a>{CODE.test(island.code) && <a className="secondary-button" href={'https://fortnite.gg/island?code=' + island.code} target="_blank" rel="noreferrer">Fortnite.GG <ExternalLink size={14}/></a>}</div>
      </div>
      <div className="score" title="Genre success score is 100 × (total ranked islands − island rank) ÷ (total ranked islands − 1). Rounded to two decimal places.">
        <Crosshair size={18}/><small>Genre success score</small><strong>{shown.score ?? "—"}<span> / 100</span></strong><span>{shown.genre?.genre || 'No rank reported'}</span>
      </div>
    </section>
    <div className="stats-grid">
      <Stat icon={Users} color="green" name="Daily active users" value={number(active)} note="Last complete UTC day"><Change previous={previous(dailyPlayers)} current={active}/></Stat>
      <Stat icon={Activity} color="purple" name="Peak concurrent" value={number(last(daily?.peakCCU))} note="Last complete UTC day"/>
      <Stat icon={Clock3} color="blue" name="Avg. minutes / player" value={metricFormat('averageMinutesPerPlayer', last(daily?.averageMinutesPerPlayer))} note="Last complete UTC day"/>
      <Stat icon={Layers3} color="orange" name="Genre rank" value={rankDisplay ? '#' + number(rankDisplay) : '—'} note={shown.total ? 'Of ' + number(shown.total) + ' ranked islands' : 'Latest Epic snapshot'}><Movement n={direction}/></Stat>
    </div>
    <section className="panel activity-panel island-activity">
      <PanelTitle title={key === 'uniquePlayers' && interval === 'day' ? 'Daily active users' : ISLAND_METRICS[key][0]} subtitle={ISLAND_METRICS[key][1]}><Segments entries={INTERVALS} value={interval} change={setInterval} label="Island history range"/></PanelTitle>
      {loading ? <Loading/> : error ? <ErrorState error={error} retry={retry}/> : data?.metricsError ? <ErrorState error="Epic did not return metrics for this interval" retry={retry}/> : <>
        <div className="metric-tabs">{Object.keys(ISLAND_METRICS).filter(id => points?.[id]).map(id => <button type="button" key={id} className={key === id ? 'active' : ''} aria-pressed={key === id} onClick={() => setMetric(id)}><small>{ISLAND_METRICS[id][0]}</small><strong>{metricSummary(id, points[id])}</strong></button>)}</div>
        {key === 'retention' && <div className="legend"><span><i style={{background: COLORS[0]}}/> Day 1</span><span><i style={{background: COLORS[1]}}/> Day 7</span></div>}
        <Chart interval={interval} format={key === 'retention' ? percent : compact} series={metricSeries(key, points?.[key])}/>
        <div className="chart-footer"><span><Clock3 size={13}/> UTC · Missing values are gaps</span>{points && <button className="quiet-button" onClick={() => exportCsv(points, code, interval)}>Download CSV <ArrowRight size={14}/></button>}</div>
      </>}
    </section>
    <div className="detail-grid">
      <section className="panel activity-panel">
        <PanelTitle title="Genre benchmark" subtitle="Rank history · lower rank is better">{shown.latest?.length > 1 && <select aria-label="Benchmark genre" value={shown.genre?.genreSlug || ''} onChange={event => setGenre(event.target.value)}>{shown.latest.map(item => <option key={item.genreSlug} value={item.genreSlug}>{item.genre}</option>)}</select>}</PanelTitle>
        {shown.genre ? <><div className="legend"><span><i style={{background: COLORS[1]}}/> {shown.genre.genre}</span><Movement n={direction} label/></div><Chart interval="day" showTime series={[{ name: 'Genre rank', color: COLORS[1], values: trend }]} reverse format={value => '#' + number(Math.round(value))}/><div className="chart-footer">Hourly Epic snapshots · {utc(shown.snapshot, true)} UTC</div></> : <div className="empty">Epic has no genre rank for this island.</div>}
      </section>
      <section className="panel insight-panel">
        <PanelTitle title="Engagement breakdown" subtitle="Last complete UTC day" icon={Activity}/>
        <dl className="detail-list"><div><dt>Plays per active player</dt><dd>{number(playsPerPlayer)}</dd></div><div><dt>Favorites per active player</dt><dd>{percent(favoriteShare)}</dd></div><div><dt>Day 1 retention</dt><dd>{percent(daily?.retention?.at(-1)?.d1)}</dd></div><div><dt>Day 7 retention</dt><dd>{percent(daily?.retention?.at(-1)?.d7)}</dd></div></dl>
        <div className="panel-foot">The success score places the island within its genre at the latest matching Epic snapshot. Epic hides low-volume activity.</div>
      </section>
    </div>
    {!!shown.peers?.length && <section className="panel leaderboard">
      <PanelTitle title={'Compare with ' + shown.genre.genre} subtitle="Last complete UTC day · leading islands in the same genre"><More href={'/islands?genre=' + shown.genre.genreSlug}>Genre leaderboard</More></PanelTitle>
      <Table rows={[{ ...island, genre: shown.genre.genre, players: active, peak: last(daily?.peakCCU), series: dailyPlayers }, ...shown.peers]} watch={watch} showGenre={false}/>
    </section>}
    {CODE.test(island.code) && <IslandResearch island={island}/>}
  </>;
}
