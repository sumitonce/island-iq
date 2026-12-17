'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, Bookmark, ChevronRight, Image, Info, LoaderCircle } from 'lucide-react';
import { Movement } from './shell';
import { useResearch } from './research-store';

const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
export const number = value => value == null ? '—' : num.format(value);
export const compact = value => value == null ? '—' : short.format(value);
export const utc = (value, time = false) => value ? new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(time && { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) }).format(new Date(value)) : '—';
export const ISLAND_METRICS = {
  uniquePlayers: ['Unique players', 'Distinct players in each interval. Daily buckets are daily active users.'],
  peakCCU: ['Peak concurrent', 'Highest number of players in the island at the same time.'],
  plays: ['Plays', 'Number of times players started the island.'],
  minutesPlayed: ['Minutes played', 'Total time players spent on the island.'],
  averageMinutesPerPlayer: ['Avg. minutes / player', 'Average playtime per unique player.'],
  favorites: ['Favorites', 'Times players added the island to favorites in the interval.'],
  recommendations: ['Recommendations', 'Times players recommended the island in the interval.'],
  retention: ['Retention', 'Share of previous players returning after one or seven days.']
};

export function useData(url, seed) {
  const [state, setState] = useState({ key: null, data: seed, loading: true, error: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    fetch(url, { signal: abort.signal }).then(async response => {
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error || 'Could not load Fortnite data');
      setState({ key: url, data: payload, loading: false, error: null });
    }).catch(error => {
      if (!abort.signal.aborted) setState({ key: url, data: seed, loading: false, error: error.message });
    });
    return () => abort.abort();
  }, [url, seed, attempt]);
  return { ...(state.key === url ? state : { data: seed, loading: true, error: null }), retry: () => {
    setState(previous => ({ ...previous, loading: true, error: null }));
    setAttempt(value => value + 1);
  } };
}

export function useWatchlist() {
  const research = useResearch();
  const [items, setItems] = useState([]);
  useEffect(() => {
    function refresh() {
      try { const data = JSON.parse(localStorage.getItem('island-iq-watchlist') || '[]'); setItems(Array.isArray(data) ? data : []); }
      catch { setItems([]); }
    }
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('iq-watchlist', refresh);
    return () => { window.removeEventListener('storage', refresh); window.removeEventListener('iq-watchlist', refresh); };
  }, []);
  const accountItems = research.user ? research.entries('watch').filter(row => row.body.target === 'Island code').map(row => row.body.island || { code: row.body.value, title: row.body.title || row.body.value }) : [];
  function toggle(item) {
    if (research.user) {
      const matching = research.entries('watch').filter(row => row.body.target === 'Island code' && row.body.value === item.code);
      if (matching.length) return Promise.all(matching.map(row => research.remove('watch', row.item_key)));
      return research.put('watch', item.code, { target: 'Island code', value: item.code, title: item.title, island: item });
    }
    const next = items.some(row => row.code === item.code) ? items.filter(row => row.code !== item.code) : [...items, item];
    localStorage.setItem('island-iq-watchlist', JSON.stringify(next));
    window.dispatchEvent(new Event('iq-watchlist'));
  }
  return { items: research.user ? [...new Map(accountItems.map(item => [item.code, item])).values()] : items, toggle };
}

export function Art({ item, className = '' }) {
  const query = new URLSearchParams({ code: item.code, creator: item.creatorCode || '' });
  if (item.image) query.set('image', item.image);
  const url = item.image || item.creatorCode ? '/api/art?' + query : null;
  const [failed, setFailed] = useState(null);
  return <span className={'art ' + className}>
    {url && url !== failed ? <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(url)}/> : <Image size={17} aria-hidden="true"/>}
  </span>;
}

export function Save({ item, watch, labelled = false }) {
  const saved = watch.items.some(row => row.code === item.code);
  return <button onClick={() => watch.toggle(item)} type="button" aria-label={labelled ? (saved ? 'Remove island from watchlist' : 'Save island to watchlist') : (saved ? 'Remove from watchlist' : 'Add to watchlist')} aria-pressed={saved} className={(labelled ? 'secondary-button' : 'icon-button') + (saved ? ' saved' : '')}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'}/>{labelled && (saved ? 'Saved' : 'Save island')}</button>;
}

export function Segments({ entries, value, change, label }) {
  return <div className="segments" aria-label={label} role="group">{entries.map(([id, name]) => <button key={id} type="button" className={value === id ? 'current' : ''} aria-pressed={value === id} onClick={() => change(id)}>{name}</button>)}</div>;
}

export const INTERVALS = [['day', '7D'], ['hour', '24H'], ['minute', '1H']];

function linePath(points) {
  let path = '';
  let previous;
  for (const point of points) {
    if (!point) { previous = null; continue; }
    if (!previous) path += ' M ' + point.x + ' ' + point.y;
    else {
      const mid = (previous.x + point.x) / 2;
      path += ' C ' + mid + ' ' + previous.y + ' ' + mid + ' ' + point.y + ' ' + point.x + ' ' + point.y;
    }
    previous = point;
  }
  return path;
}

export function Spark({ points, positive = true }) {
  const numbers = (points || []).map(point => point.value).filter(value => value != null);
  if (numbers.length < 2) return <span className="muted">—</span>;
  const low = Math.min(...numbers), delta = Math.max(...numbers) - low || 1;
  const coords = numbers.map((value, index) => ({ x: 2 + index / (numbers.length - 1) * 73, y: 24 - ((value - low) / delta) * 19 }));
  return <svg viewBox="0 0 78 28" className="spark" aria-hidden="true"><path d={linePath(coords)} fill="none" stroke={positive ? 'var(--lime)' : 'var(--rose)'} strokeWidth="1.7" strokeLinecap="round"/></svg>;
}

export function Chart({ series, interval = 'day', reverse = false, format = compact, grid = 5, showTime = false, axisLabel }) {
  const id = useId();
  const [hover, setHover] = useState(null);
  const svg = useRef(null);
  const [size, setSize] = useState({ width: 760, height: 223 });
  const timestamps = [...new Set(series.flatMap(line => (line.values || []).map(point => point.timestamp)))].sort();
  const values = series.flatMap(line => (line.values || []).map(point => point.value)).filter(Number.isFinite);
  const hasValues = timestamps.length > 0 && values.length > 0;
  useEffect(() => {
    if (!hasValues || !svg.current) return;
    const element = svg.current;
    function measure() {
      const { width, height } = element.getBoundingClientRect();
      if (width > 120 && height > 100) setSize({ width, height });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasValues]);
  if (!hasValues) return <div className="chart-empty"><Activity size={22}/><span>No reported values in this range</span></div>;
  const { width: W, height: H } = size;
  const left = W < 500 ? 42 : 54, top = 15, right = W - 12, floor = H - 27;
  const min = Math.min(...values), max = Math.max(...values);
  const unit = 10 ** Math.floor(Math.log10(Math.max((max - min) / 3, max * .05, .00001)));
  const step = Math.max(unit, Math.ceil((max - min || max || 1) / (grid - 1) / unit) * unit);
  const low = Math.max(0, Math.floor((min - step * .35) / step) * step);
  const high = Math.max(low + step * (grid - 1), Math.ceil(max / step) * step);
  const xAt = index => timestamps.length === 1 ? (left + right) / 2 : left + (right - left) * index / (timestamps.length - 1);
  const yAt = value => top + (floor - top) * (reverse ? (value - low) : (high - value)) / (high - low);
  const plotted = series.map(line => {
    const map = new Map((line.values || []).map(point => [point.timestamp, point.value]));
    return { ...line, points: timestamps.map((time, index) => Number.isFinite(map.get(time)) ? { x: xAt(index), y: yAt(map.get(time)), value: map.get(time) } : null) };
  });
  const active = hover != null && hover < timestamps.length ? hover : null;
  const ticks = Array.from({ length: grid }, (_, i) => reverse ? low + (high - low) * i / (grid - 1) : high - (high - low) * i / (grid - 1));
  const tickLabels = new Set();
  const count = Math.min(W < 500 ? 5 : 7, timestamps.length);
  for (let i = 0; i < count; i++) tickLabels.add(Math.round(i * (timestamps.length - 1) / Math.max(1, count - 1)));
  const timeLabel = value => axisLabel ? axisLabel(value) : interval === 'day' ? utc(value) : new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
  function pointer(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - rect.left) / rect.width * W;
    setHover(Math.max(0, Math.min(timestamps.length - 1, Math.round((position - left) / (right - left) * (timestamps.length - 1)))));
  }
  return <div className="plot">
    <svg ref={svg} viewBox={'0 0 '+W+' '+H} preserveAspectRatio="none" aria-label={series.map(line => line.name).join(', ') + ' over time'} role="img" onPointerMove={pointer} onPointerLeave={() => setHover(null)}>
      <defs>{plotted.map((line, index) => <linearGradient key={line.name} id={id + '-' + index} x1="0" x2="0" y1="0" y2="1"><stop stopColor={line.color} stopOpacity=".21"/><stop offset="100%" stopColor={line.color} stopOpacity=".015"/></linearGradient>)}</defs>
      {ticks.map((tick, index) => {
        const y = top + (floor - top) * index / (grid - 1);
        return <g key={index}><line x1={left} x2={right} y1={y} y2={y} className="grid-line"/><text x={left - 11} y={y + 4} textAnchor="end">{format(tick)}</text></g>;
      })}
      {[...tickLabels].map(index => <text key={index} x={xAt(index)} y={H - 8} textAnchor={index === 0 ? 'start' : index === timestamps.length - 1 ? 'end' : 'middle'}>{timeLabel(timestamps[index])}</text>)}
      {plotted.map((line, index) => {
        const path = linePath(line.points);
        const first = line.points.find(Boolean), last = line.points.findLast(Boolean);
        return <g key={line.name}>
          {index === 0 && first && last && line.points.every(Boolean) && <path d={path + ' L ' + last.x + ' ' + floor + ' L ' + first.x + ' ' + floor + ' Z'} fill={'url(#' + id + '-' + index + ')'}/>}
          <path d={path} fill="none" stroke={line.color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
          {line.points.map((point, i) => point && (line.points.length < 10 || (!line.points[i-1] && !line.points[i+1])) && <circle key={i} cx={point.x} cy={point.y} r="2.6" fill={line.color}/>)}
        </g>;
      })}
      {active != null && <g><line x1={xAt(active)} x2={xAt(active)} y1={top} y2={floor} className="hover-line"/>{plotted.map(line => line.points[active] && <circle key={line.name} cx={xAt(active)} cy={line.points[active].y} r="4" fill={line.color} stroke="var(--panel)" strokeWidth="1.6"/>)}</g>}
    </svg>
    {active != null && <div className="chart-tooltip" style={{ left: Math.min(77, xAt(active) / W * 100) + '%' }}><strong>{axisLabel ? axisLabel(timestamps[active]) : utc(timestamps[active], showTime || interval !== 'day') + ' UTC'}</strong>{plotted.map(line => <span key={line.name}><i style={{ background: line.color }}/>{line.name}<b>{line.points[active] ? format(line.points[active].value) : '—'}</b></span>)}</div>}
  </div>;
}

export function Loading() { return <div className="empty"><LoaderCircle size={22} className="spinner"/> Loading Fortnite data…</div>; }
export function ErrorState({ error, retry }) { return <div className="empty"><Info size={23}/><strong>{error}</strong><button className="secondary-button" onClick={retry}>Try again</button></div>; }
export function Table({ rows, mode = 'players', watch, showGenre = true }) {
  return <div className="table-scroll"><table><thead><tr><th>#</th><th>Island</th>{showGenre && <th>Genre</th>}{mode === 'players' && <><th className="numeric">Daily players</th><th className="numeric">Peak CCU</th><th>7D activity</th></>}{mode === 'movement' && <><th className="numeric">Previous rank</th><th className="numeric">Current rank</th><th>Movement</th></>}{mode === 'rank' && <th className="numeric">Genre rank</th>}<th><span className="sr-only">Action</span></th></tr></thead><tbody>
      {rows.map((item, index) => {
        const first = item.series?.[0]?.value, last = item.series?.at(-1)?.value;
        return <tr key={item.code}><td className="index">{String(index + 1).padStart(2, '0')}</td><td><Link href={'/island/' + item.code} className="island-cell"><Art item={item}/><span><strong>{item.title || item.code}</strong><small>{item.creatorCode ? '@' + item.creatorCode + ' · ' : ''}{item.code}</small></span></Link></td>{showGenre && <td><span className="tag">{item.genre || item.category || item.tags?.[0] || '—'}</span></td>}
          {mode === 'players' && <><td className="numeric">{number(item.players)}</td><td className="numeric">{number(item.peak)}</td><td><Spark points={item.series} positive={last >= first}/></td></>}
          {mode === 'movement' && <><td className="numeric">{item.oldRank ? '#' + number(item.oldRank) : '—'}</td><td className="numeric">{item.rank ? '#' + number(item.rank) : '—'}</td><td><Movement n={item.delta}/></td></>}
          {mode === 'rank' && <td className="numeric">{item.rank ? '#' + number(item.rank) : '—'}</td>}
          <td className="row-action">{watch ? <Save item={item} watch={watch}/> : <Link aria-label={'Open ' + item.title} href={'/island/' + item.code}><ChevronRight size={16}/></Link>}</td></tr>;
      })}
    </tbody></table></div>;
}

export function Change({ previous, current }) {
  if (previous == null || current == null || previous <= 0) return null;
  const percent = ((current - previous) / previous) * 100;
  const Icon = percent >= 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={'movement ' + (percent >= 0 ? 'up' : 'down')}><Icon size={14}/>{(percent >= 0 ? '+' : '') + number(percent)}%</span>;
}
