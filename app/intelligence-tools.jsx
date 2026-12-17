'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Art, Chart, ErrorState, Loading, useData, utc } from './components';
import { Empty, Panel, dateLabel, na, pct, pointSeries, retention } from './intelligence-ui';
import { defaultResearch, useResearch } from './research-store';
import { belongs, benchmarks, makeReport, marketGames, risingGames } from '../lib/intelligence/analysis';
import { alertMatches, EVENTS, TARGETS } from '../lib/intelligence/alerts';
import { CATEGORIES, DAY, DEFAULT_THRESHOLDS, order } from '../lib/intelligence/model';

const CODE = /^\d{4}-\d{4}-\d{4}$/;
const colors = ['#c7f66d', '#a791fa', '#74d8f3', '#fcb879', '#fa8da2'];
const comparisons = { peakCCU:'Peak CCU', uniquePlayers:'Unique players', minutesPlayed:'Minutes played', averageMinutesPerPlayer:'Average minutes per player', d1:'Day 1 retention', d7:'Day 7 retention' };
const playtestFields = ['First 30 seconds', 'First minute', 'First 5 minutes', 'First 10 minutes', 'First 20 minutes', 'First 30 minutes', 'Reward frequency', 'Progression speed', 'Reasons to continue playing', 'Reasons to quit', 'Reasons to return tomorrow', 'Controller experience', 'Overall design rating'];
const observationFields = ['Gameplay observations', 'Interesting mechanics', 'Progression systems', 'Economy systems', 'Level design references', 'UI references', 'Retention mechanics', 'Thumbnail references', 'Future game ideas'];

function downloads(filename, body, mime) {
  const url = URL.createObjectURL(new Blob([body], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function commas(value) { return [...new Set(value.split(',').map(part => part.trim()).filter(Boolean))].slice(0, 35); }
function alertText(value) { return value.replace(/\s+/g, ' ').trim(); }

export function Compare({ query, research }) {
  const initial = (typeof query.codes === 'string' ? query.codes : '').split(',').filter(code => CODE.test(code)).slice(0, 5);
  const [input, setInput] = useState(initial.join(', '));
  const [codes, setCodes] = useState(initial);
  const [formError, setFormError] = useState('');
  const [metric, setMetric] = useState('peakCCU');
  const [align, setAlign] = useState(false);
  const [limit, setLimit] = useState(7);
  const lookup = new URLSearchParams(codes.map(code => ['code', code]));
  const { data, loading, error, retry } = useData(codes.length ? '/api/intelligence/compare?' + lookup : null);
  const { data: market } = useData(data?.rows?.length ? '/api/intelligence/market' : null);
  const games = data ? marketGames(data.rows, Date.now(), DEFAULT_THRESHOLDS, undefined, Object.fromEntries(research.entries('classification').map(row => [row.item_key, row.body]))) : [];
  const cohort = market ? marketGames(market.rows, Date.now()) : [];
  const ageLabel = stamp => 'Day ' + Math.floor(Date.parse(stamp) / DAY);
  const series = games.map((game, index) => {
    const published = game.island.publishedAt?.slice(0, 10);
    const cutoff = new Date(Date.now() - (limit + 1) * DAY).toISOString().slice(0, 10);
    const values = align ? (published ? game.daily.flatMap(row => {
      const day = (Date.parse(row.date) - Date.parse(published)) / DAY;
      return day >= 0 && day < limit ? [{ timestamp: new Date(day * DAY).toISOString(), value: row[metric] }] : [];
    }) : []) : pointSeries(game, metric).filter(row => row.timestamp.slice(0, 10) > cutoff);
    return { name: game.island.title + ' · ' + game.island.code, color: colors[index], values };
  });
  function submit(event) {
    event.preventDefault();
    const requested = [...new Set(input.trim().split(/[\s,]+/).filter(Boolean))];
    if (!requested.length || requested.length > 5 || requested.some(code => !CODE.test(code))) {
      setFormError('Enter one to five island codes separated by commas or spaces.');
      return;
    }
    setFormError('');
    setCodes(requested);
  }
  return <>
    <Panel title="Comparison set" subtitle="Enter island codes from Island Explorer or an island detail page.">
      <form className="iq-controls" onSubmit={submit}><label>Island codes <input value={input} onChange={event => setInput(event.target.value)} placeholder="1234-5678-9012, 2345-6789-0123" size={35}/></label><button className="secondary-button">Compare</button></form>
      {formError && <p className="iq-alert" role="alert">{formError}</p>}
    </Panel>
    {codes.length > 0 && (loading ? <Loading/> : error ? <ErrorState error={error} retry={retry}/> : <>
      {!!data.missing.length && <p className="iq-alert">Unavailable island data for {data.missing.join(', ')}.</p>}
      <Panel title="Synchronized performance" subtitle={align ? 'Aligns each island by original publication day. Missing dates or launch history produce gaps.' : 'Completed UTC days. The archive expands coverage over time.'}>
        <div className="iq-controls"><label>Metric <select value={metric} onChange={event => setMetric(event.target.value)}>{Object.entries(comparisons).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label><label>Align by <select value={String(align)} onChange={event => setAlign(event.target.value === 'true')}><option value="false">Calendar date</option><option value="true">Days since release</option></select></label><label>Window <select value={limit} onChange={event => setLimit(+event.target.value)}>{[7,30,90].map(days => <option key={days}>{days}</option>)}</select></label></div>
        <div className="iq-chart"><div className="legend">{series.map(line => <span key={line.name}><i style={{background:line.color}}/>{line.name}</span>)}</div><Chart series={series} axisLabel={align ? ageLabel : undefined} format={metric === 'd1' || metric === 'd7' ? retention : na}/></div>
      </Panel>
      <Panel title="Side-by-side metrics" subtitle="Latest listing CCU and the most recent complete UTC day for each island">
        <div className="table-scroll"><table><thead><tr><th>Metric</th>{games.map(game => <th key={game.island.code}><Link className="island-cell" href={'/island/' + game.island.code}><Art item={game.island}/><span><strong>{game.island.title}</strong><small>{game.island.code}</small></span></Link></th>)}</tr></thead><tbody>
          {[
            ['Latest CCU', game => na(game.island.concurrent)], ['Peak observed CCU', game => na(game.peak)],
            ...Object.entries(comparisons).map(([id,label]) => [label, game => id.startsWith('d') ? retention(game.latest?.[id]) : na(game.latest?.[id])]),
            ['Daily peak growth', game => pct(game.growth)], ['Age in days', game => game.age == null ? 'N/A' : Math.floor(game.age)],
            ['First reported daily peak', game => na(game.firstPeak)], ['Growth since first peak', game => pct(game.sinceFirst)],
            ['Gameplay features', game => game.profile.mechanics.join(', ') || 'N/A'],
            ['Category median playtime', game => {
              const group = game.profile.categories[0];
              return group ? na(benchmarks(cohort.filter(peer => belongs(peer, group))).playtime) : 'N/A';
            }]
          ].map(([label, getter]) => <tr key={label}><td>{label}</td>{games.map(game => <td key={game.island.code}>{getter(game)}</td>)}</tr>)}
        </tbody></table></div>
      </Panel>
    </>)}
  </>;
}

function Photo({ entry, research }) {
  const [source, setSource] = useState(entry.data || null);
  useEffect(() => {
    if (entry.data || !entry.path) return;
    let live = true;
    research.imageUrl(entry).then(url => { if (live) setSource(url); });
    return () => { live = false; };
  }, [entry.path, entry.data, research.user?.id]);
  return source ? <img className="iq-note-photo" src={source} alt={entry.name || 'Saved screenshot'}/> : <small>{entry.name}</small>;
}

export function Research({ research, code, note }) {
  const [id, setId] = useState(typeof note === 'string' ? note : '');
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState('');
  const stored = id ? research.get('notes', id) : null;
  const form = draft || stored || { title: '', island: CODE.test(code || '') ? code : '', fields: {}, screenshots: [] };
  const fields = form.fields || {};
  const entries = research.entries('notes');
  const edit = (field, value) => setDraft({ ...form, [field]: value });
  function start() { setId(''); setDraft({ title: '', island: CODE.test(code || '') ? code : '', fields: {}, screenshots: [] }); setStatus(''); }
  async function save(event) {
    event.preventDefault();
    if (!form.title.trim() || (form.island && !CODE.test(form.island))) { setStatus('Enter a title and a valid optional island code.'); return; }
    const next = id || crypto.randomUUID();
    if (await research.put('notes', next, form)) {
      setId(next);
      setDraft(null);
      setStatus('Research saved.');
    }
  }
  async function attach(event) {
    const file = event.target.files[0];
    if (!file) return;
    if ((form.screenshots || []).length >= 6) { setStatus('A note can contain up to six screenshots.'); return; }
    try {
      const photo = await research.upload(file);
      if (photo) edit('screenshots', [...(form.screenshots || []), photo]);
    } catch { setStatus('Could not open this screenshot.'); }
    event.target.value = '';
  }
  function exportAll(format) {
    const notes = entries.map(item => ({ id: item.item_key, modified: item.updated_at, ...item.body }));
    const visuals = research.entries('thumbnail').map(item => ({ code: item.item_key, ...item.body }));
    if (format === 'json') downloads('island-iq-research.json', JSON.stringify({ notes, visuals }, null, 2), 'application/json');
    else downloads('island-iq-research.md', ['# Island IQ research', ...notes.flatMap(item => [
      '## ' + item.title, item.island ? 'Island ' + item.island : '', ...Object.entries(item.fields || {}).filter(([,value]) => value).map(([label,value]) => '### ' + label + '\n\n' + value),
      ...(item.screenshots || []).map(photo => 'Screenshot · ' + photo.name)
    ]), '## Thumbnail references', ...visuals.map(item => '- ' + item.code + ' · ' + (item.tags || []).join(', ') + ' · ' + (item.notes || '') + (item.image ? ' · ' + item.image : ''))].filter(Boolean).join('\n\n'), 'text/markdown');
  }
  return <>
    <Panel title="Saved research" subtitle={research.user ? 'Synced to your Supabase account' : 'Saved in this browser'}>
      <div className="iq-controls"><label>Open note <select value={id} onChange={event => { setId(event.target.value); setDraft(null); setStatus(''); }}><option value="">New note</option>{entries.map(item => <option key={item.item_key} value={item.item_key}>{item.body.title}</option>)}</select></label><button className="secondary-button" onClick={start}>New research note</button><button className="secondary-button" onClick={() => exportAll('markdown')}>Export Markdown</button><button className="secondary-button" onClick={() => exportAll('json')}>Export JSON</button></div>
    </Panel>
    <Panel title="Competitor playtest" subtitle="Record what you see while playing and attach screenshots you capture.">
      <form onSubmit={save}>
        <div className="iq-fields"><label>Title <input required maxLength={180} value={form.title} onChange={event => edit('title', event.target.value)}/></label><label>Island code <input value={form.island} onChange={event => edit('island', event.target.value)}/></label>
          {[...playtestFields, ...observationFields].map(label => <label key={label}>{label}<textarea maxLength={3500} value={fields[label] || ''} onChange={event => edit('fields', { ...fields, [label]: event.target.value })}/></label>)}
          <label className="iq-field-wide">Attach screenshot <input type="file" accept="image/jpeg,image/png,image/webp" onChange={attach}/></label>
          {(form.screenshots || []).map((image, index) => <div key={(image.path || image.name) + index}><Photo entry={image} research={research}/><button type="button" className="quiet-button" onClick={() => edit('screenshots', form.screenshots.filter((_, position) => position !== index))}>Remove screenshot</button></div>)}
        </div>
        <div className="iq-controls"><button className="secondary-button" disabled={!research.ready}>Save research</button>{id && <button className="secondary-button" type="button" onClick={async () => { if (await research.remove('notes', id)) start(); }}>Delete saved note</button>}<span role="status">{research.error || status}</span></div>
      </form>
    </Panel>
  </>;
}

async function extractPalette(island) {
  const params = new URLSearchParams({ code: island.code, creator: island.creatorCode || '', ...(island.image ? { image: island.image } : {}) });
  const image = new Image();
  image.src = '/api/art?' + params;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 36;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, 64, 36);
  const pixels = context.getImageData(0, 0, 64, 36).data;
  const buckets = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 160) continue;
    const color = [pixels[i], pixels[i+1], pixels[i+2]].map(value => Math.min(255, Math.floor(value / 48) * 48 + 24));
    const hex = '#' + color.map(value => value.toString(16).padStart(2, '0')).join('');
    buckets.set(hex, (buckets.get(hex) || 0) + 1);
  }
  return [...buckets].sort((a,b) => b[1] - a[1]).slice(0, 5).map(([color]) => color);
}

export function ThumbnailLibrary({ games, research }) {
  const [view, setView] = useState('trending');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState([]);
  const [compareOnly, setCompareOnly] = useState(false);
  const [code, setCode] = useState('');
  const [note, setNote] = useState(null);
  const [message, setMessage] = useState('');
  const saved = research.entries('thumbnail');
  const selectedGame = games.find(game => game.island.code === code);
  const { data: archived } = useData(CODE.test(code) ? '/api/intelligence/history?code=' + code : null);
  const imageHistory = archived?.rows?.[0]?.imageHistory || [];
  const stored = research.get('thumbnail', code);
  const edit = note || stored || { tags: [], rating: 0, notes: '', palette: [] };
  const pool = (view === 'rising' ? risingGames(games) : view === 'saved' ? saved.map(item => ({ island: item.body.island || { code: item.item_key, title: item.item_key }, profile: { categories: item.body.categories || [] } })) : order(games, game => game.island.concurrent)).filter(game => !category || game.profile.categories.includes(category));
  const gallery = compareOnly ? selected.map(island => ({ island })) : pool.slice(0, 24);
  const repeated = new Map();
  for (const row of saved) for (const tag of row.body.tags || []) repeated.set(tag, (repeated.get(tag) || 0) + 1);
  return <>
    <Panel title="Thumbnail gallery" subtitle="Inspect covers side by side or save a reference with your own visual observations">
      <div className="iq-controls"><label>Gallery <select value={view} onChange={event => { setView(event.target.value); setCompareOnly(false); }}><option value="trending">Trending by latest CCU</option><option value="rising">Verified rising releases</option><option value="saved">Saved references</option></select></label><label>Category <select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{CATEGORIES.map(value => <option key={value}>{value}</option>)}</select></label>{selected.length > 0 && <button className="secondary-button" onClick={() => setCompareOnly(!compareOnly)}>{compareOnly ? "Show full gallery" : "Compare selected (" + selected.length + ")"}</button>}</div>
      {gallery.length ? <div className="iq-cards">{gallery.map(({ island }) => <article className="iq-card" key={island.code}><Link href={'/island/' + island.code}><Art item={island} className="iq-cover"/><strong>{island.title}</strong></Link><div className="iq-controls"><button className="secondary-button" onClick={() => { setCode(island.code); setNote(null); setMessage(''); }}>Review cover</button><button className="secondary-button" aria-pressed={selected.some(item => item.code === island.code)} onClick={() => setSelected(previous => previous.some(item => item.code === island.code) ? previous.filter(item => item.code !== island.code) : [...previous.slice(0, 4), island])}>Compare cover</button></div></article>)}</div> : <Empty>No covers match the current view.</Empty>}
    </Panel>
    {code && <Panel title={'Thumbnail review · ' + (selectedGame?.island.title || stored?.island?.title || code)} subtitle="Ratings, tags and notes are your own research. Palette colors are sampled from artwork pixels.">
      <form onSubmit={async event => {
        event.preventDefault();
        const island = selectedGame?.island || stored?.island;
        if (await research.put('thumbnail', code, { ...edit, island, image: island?.image, categories: selectedGame?.profile.categories || stored?.categories })) setMessage('Thumbnail saved.');
      }}>
        <div className="iq-fields"><label>Rating (1–5) <input type="number" min="0" max="5" value={edit.rating} onChange={event => setNote({ ...edit, rating: +event.target.value })}/></label><label>Visual style tags <input value={edit.tagText ?? edit.tags.join(', ')} onChange={event => setNote({ ...edit, tagText: event.target.value, tags: commas(event.target.value.toLowerCase()) })}/></label><label className="iq-field-wide">Composition, theme and subject notes <textarea maxLength={4000} value={edit.notes} onChange={event => setNote({ ...edit, notes: event.target.value })}/></label></div>
        <div className="iq-controls"><button className="secondary-button">Save reference</button><button type="button" className="secondary-button" onClick={async () => { try { setNote({ ...edit, palette: await extractPalette(selectedGame?.island || stored?.island) }); } catch { setMessage('This artwork could not be analyzed.'); } }}>Analyze colors</button><div className="iq-swatches">{edit.palette.map(color => <span title={color} aria-label={color} key={color} style={{background:color}}/>)}</div><span role="status">{research.error || message}</span></div>
      </form>
      {!!imageHistory.length && <div className="iq-cards">{imageHistory.map(item => <div className="iq-card" key={item.observedAt}><Art item={{...(selectedGame?.island || stored?.island), code, image:item.image}} className="iq-cover"/><small>Observed {utc(item.observedAt, true)} UTC</small></div>)}</div>}
    </Panel>}
    <Panel title="Repeated styles in your references"><ul className="iq-list">{[...repeated].filter(([,count]) => count > 1).sort((a,b) => b[1]-a[1]).map(([tag,count]) => <li key={tag}>{tag} · {count} saved covers</li>)}</ul>{![...repeated.values()].some(count => count > 1) && <Empty>Tag at least two references with a shared style to identify repetition.</Empty>}</Panel>
  </>;
}

const defaultRule = { target:'All islands', value:'', event:'New release CCU', threshold:100 };
export function Alerts({ games, research }) {
  const [rule, setRule] = useState(defaultRule);
  const [status, setStatus] = useState('');
  const rules = research.entries('rule');
  const notices = research.entries('notice');
  const watches = research.entries('watch');
  const fresh = alertMatches(games, rules.map(row => ({ id: row.item_key, body: row.body })));
  const merged = [...new Map([...fresh, ...notices.map(row => row.body)].map(item => [item.id, item])).values()].sort((a,b) => b.at.localeCompare(a.at));
  const picked = games.filter(game => watches.some(({body}) => body.target === 'Island code' ? game.island.code === body.value : body.target === 'Creator' ? [game.island.creatorName, game.island.creatorCode].some(value => value?.toLowerCase() === body.value.toLowerCase()) : body.target === 'Category' ? game.profile.categories.includes(body.value) : [game.island.title, game.island.description, ...(game.island.tags || [])].join(' ').toLowerCase().includes(body.value.toLowerCase())));
  function changeRule(key, value) { setRule({ ...rule, [key]: value }); }
  async function save(kind) {
    const value = alertText(rule.value);
    if (rule.target !== 'All islands' && !value) { setStatus('Enter a target to save.'); return; }
    if (rule.target === 'Island code' && !CODE.test(value)) { setStatus('Enter a valid island code.'); return; }
    const id = crypto.randomUUID();
    if (await research.put(kind, id, { ...rule, value })) setStatus(kind === 'watch' ? 'Watch target saved.' : 'Alert rule saved.');
  }
  return <>
    <Panel title="Watch targets and alert rules" subtitle={research.user ? 'Rules sync to your account. Scheduled collection checks them when the archive is connected.' : 'Guest rules are stored in this browser. Opening this page checks the current live sample.'}>
      <form onSubmit={event => { event.preventDefault(); save('rule'); }} className="iq-controls">
        <label>Target <select value={rule.target} onChange={event => changeRule('target', event.target.value)}>{TARGETS.map(target => <option key={target}>{target}</option>)}</select></label>
        {rule.target !== 'All islands' && (rule.target === 'Category' ? <label>Category <select value={rule.value} onChange={event => changeRule('value', event.target.value)}><option value="">Choose category</option>{CATEGORIES.map(value => <option key={value}>{value}</option>)}</select></label> : <label>Target value <input maxLength={120} value={rule.value} onChange={event => changeRule('value', event.target.value)}/></label>)}
        <label>Event <select value={rule.event} onChange={event => changeRule('event', event.target.value)}>{EVENTS.map(value => <option key={value}>{value}</option>)}</select></label><label>Threshold <input type="number" min="0" max="10000000" required value={rule.threshold} onChange={event => changeRule('threshold', +event.target.value)}/></label>
        <button className="secondary-button" disabled={!research.ready}>Save alert</button><button type="button" className="secondary-button" disabled={!research.ready || rule.target === 'All islands'} onClick={() => save('watch')}>Watch target</button>
      </form>
      <div className="iq-controls">{[100,500,1000].map(value => <button className="secondary-button" key={value} onClick={() => setRule({ ...defaultRule, threshold:value })}>New release at {value} CCU</button>)}<span role="status">{research.error || status}</span></div>
      <ul className="iq-list">{[...watches,...rules].map(row => <li key={row.item_key}>{row.body.target} {row.body.value} {row.kind === 'rule' ? ' · ' + row.body.event + ' ≥ ' + row.body.threshold : ''} <button className="quiet-button" onClick={() => research.remove(row.kind, row.item_key)}>Remove</button></li>)}</ul>
    </Panel>
    <Panel title="Notification center" subtitle="Matching events from live data and saved account alerts">
      {merged.length ? <ul className="iq-list">{merged.slice(0, 60).map(item => <li key={item.id}><Link href={'/island/' + item.code}>{item.title}</Link> · {item.event} · {na(item.value)} · {utc(item.at, true)} UTC</li>)}</ul> : <Empty>No alert matches yet.</Empty>}
    </Panel>
    <Panel title="Islands matching your watch targets">
      {picked.length ? <ul className="iq-list">{picked.map(game => <li key={game.island.code}><Link href={'/island/' + game.island.code}>{game.island.title}</Link> · {na(game.island.concurrent)} CCU</li>)}</ul> : <Empty>Save a watch target to see matching islands here.</Empty>}
    </Panel>
  </>;
}

function ReportList({ items }) {
  return items.length ? <ol className="iq-list">{items.map(item => <li key={item.code}><Link href={'/island/' + item.code}>{item.title}</Link> · {na(item.concurrent)} CCU · {item.score == null ? 'N/A' : item.score + '/100'}</li>)}</ol> : <Empty>Insufficient matching evidence in this edition.</Empty>;
}

export function Reports({ games, data }) {
  const { data: feed, error } = useData('/api/intelligence/reports');
  const [date, setDate] = useState('');
  const recent = useData('/api/intelligence/market?mode=rising');
  const reportGames = recent.data ? marketGames([...new Map([...games, ...recent.data.rows].map(row => [row.island.code, row])).values()], Date.now()) : games;
  const current = makeReport(reportGames, Date.now(), { scanned:recent.data?.scanned || data.scanned, at:recent.data?.at || data.at });
  const report = feed?.reports.find(item => item.date === date) || current;
  return <>
    <Panel title="Report edition" subtitle={feed?.archived ? 'Daily editions are retained after scheduled collection.' : 'On-demand edition calculated from live data.'}>
      <div className="iq-controls"><label>Edition <select value={date} onChange={event => setDate(event.target.value)}><option value="">Live · {current.date}</option>{feed?.reports.map(item => <option key={item.date}>{item.date}</option>)}</select></label><button className="secondary-button" onClick={() => downloads('island-iq-' + report.date + '.json', JSON.stringify(report, null, 2), 'application/json')}>Export report</button></div>
      <div className="panel-foot">{report.sampleSize} tracked islands · Compiled from data collected {utc(report.coverage.at, true)} UTC · {error ? 'Stored editions unavailable.' : 'Observed metrics and calculated insights are labeled below.'}</div>
    </Panel>
    <Panel title="Observed market signals"><ul className="iq-list">{report.themes.map(item => <li key={item.label}>{item.label} · {item.count} matching new listings · Median latest CCU {na(item.medianCcu)}</li>)}</ul></Panel>
    <Panel title="Top 10 rising games"><ReportList items={report.rising}/></Panel>
    <Panel title="New breakouts"><ReportList items={report.breakout}/></Panel>
    {Object.entries(report.categories).map(([category, items]) => <Panel key={category} title={'Top 5 rising ' + category + ' games'}><ReportList items={items}/></Panel>)}
    <Panel title="Calculated market changes"><p className="panel-foot">Same-island 24-hour daily peak growth {pct(report.marketChange.growth)} across {report.marketChange.pairs} comparable islands.</p><ReportList items={report.comebacks}/></Panel>
    <Panel title="Evidence-backed opportunities">
      {report.opportunities.length ? <ol className="iq-list">{report.opportunities.map(item => <li key={item.category + item.theme}>{item.category} · {item.theme} · {item.score}/100 · {item.competition} observed competitors · {na(item.demand)} reported CCU</li>)}</ol> : <Empty>There is insufficient evidence for a scored opportunity.</Empty>}
    </Panel>
    {report.interpretation && <Panel title="AI-generated interpretation" subtitle="Hypotheses to verify through playtests"><p className="panel-foot" style={{whiteSpace:"pre-wrap"}}>{report.interpretation}</p></Panel>}
    <Panel title="Competitor playtests to prioritize" subtitle="Suggestions based on the calculated rising-game ranking"><ReportList items={report.playtest}/></Panel>
  </>;
}

export function Settings({ research }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState(null);
  const config = draft || research.get('settings', 'market') || defaultResearch;
  const [logs, setLogs] = useState(null);
  const [logMessage, setLogMessage] = useState('');
  async function auth(create) {
    const result = await (create ? research.signUp(email, password) : research.signIn(email, password));
    setMessage(result.error?.message || (create && !result.data.session ? 'Check your email to confirm the account.' : 'Signed in.'));
    if (!result.error) setPassword('');
  }
  async function status() {
    setLogMessage('');
    const result = await fetch('/api/intelligence/status', { headers: research.token ? { Authorization: 'Bearer ' + research.token } : {} });
    const detail = await result.json();
    if (!result.ok) setLogMessage(detail.error);
    else setLogs(detail);
  }
  return <>
    <Panel title="Research account" subtitle="Sync notes, watch targets, alerts, classifications and saved filters across devices">
      {research.user ? <div className="iq-controls"><span>{research.user.email}</span><button className="secondary-button" onClick={() => research.signOut()}>Sign out</button></div> : research.configured ?
        <form className="iq-controls" onSubmit={event => { event.preventDefault(); auth(false); }}><label>Email <input type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="email"/></label><label>Password <input type="password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password"/></label><button className="secondary-button">Sign in</button><button className="secondary-button" type="button" disabled={!email || password.length < 8} onClick={() => auth(true)}>Create account</button></form> :
        <div className="panel-foot">Supabase sign-in is awaiting a project connection. Guest research is stored in this browser.</div>}
      {(message || research.error) && <p className="panel-foot" role="status">{research.error || message}</p>}
    </Panel>
    <Panel title="Rising Games settings" subtitle="Set the volume and growth thresholds used to classify newly published islands">
      <form onSubmit={async event => { event.preventDefault(); const thresholds = { ...DEFAULT_THRESHOLDS, ...config.thresholds }; if (thresholds.signal > thresholds.rising || thresholds.rising > thresholds.breakout || thresholds.breakout > thresholds.sustained) { setMessage('Use ascending player thresholds from Early Signal to Sustained Hit.'); return; } if (await research.put('settings', 'market', { keywords:config.keywords, thresholds })) setMessage('Market settings saved.'); }}>
        <div className="iq-fields">{Object.entries({ signal:'Early Signal CCU', rising:'Rising CCU', breakout:'Breakout CCU', sustained:'Sustained Hit CCU', growth:'Breakout growth %' }).map(([key,label]) => <label key={key}>{label}<input type="number" required min="1" max="1000000" value={config.thresholds[key]} onChange={event => setDraft({ ...config, thresholds:{...config.thresholds,[key]:+event.target.value} })}/></label>)}<label className="iq-field-wide">Related Steal keywords <input value={config.keywordText ?? config.keywords.join(', ')} onChange={event => setDraft({ ...config, keywordText:event.target.value, keywords:commas(event.target.value) })}/></label></div><div className="iq-controls"><button className="secondary-button">Save thresholds and keywords</button></div>
      </form>
    </Panel>
    <Panel title="Collection status" subtitle="Archive connection, record counts and recent runs">
      <div className="iq-controls"><button className="secondary-button" onClick={status}>Check status</button><span role="status">{logMessage}</span></div>
      {logs && <div className="panel-foot">{logs.configured ? 'Supabase archive configured' : 'Live-data mode · Supabase connection pending'} {logs.tracked != null && '· ' + logs.tracked + ' tracked islands'}</div>}
      {!!logs?.runs?.length && <div className="table-scroll"><table><thead><tr><th>Run started</th><th>Completed</th><th>Result</th></tr></thead><tbody>{logs.runs.map(run => <tr key={run.id}><td>{utc(run.started_at,true)} UTC</td><td>{run.finished_at ? utc(run.finished_at,true) + ' UTC' : 'In progress'}</td><td>{JSON.stringify(run.details)}</td></tr>)}</tbody></table></div>}
    </Panel>
  </>;
}

export function IslandResearch({ island }) {
  const research = useResearch();
  const stored = research.get('classification', island.code);
  const [editing, setEditing] = useState(null);
  const current = editing || stored || { category:'', tags:[], notes:'' };
  const [message, setMessage] = useState('');
  const item = research.get('watch', island.code);
  const { data } = useData(CODE.test(island.code) ? '/api/intelligence/history?code=' + island.code : null);
  return <>
    {!!data?.rows?.[0]?.daily?.length && <Panel title="Archived performance timeline" subtitle="Completed UTC days recorded in the research archive"><div className="iq-chart"><Chart series={[{ name:'Daily peak CCU', color:colors[0], values:pointSeries(data.rows[0]) }]}/></div></Panel>}
    {!!data?.rows?.[0]?.imageHistory?.length && <Panel title="Observed thumbnail history"><div className="iq-cards">{data.rows[0].imageHistory.map(row => <div className="iq-card" key={row.observedAt}><Art item={{...island,image:row.image}} className="iq-cover"/><small>{utc(row.observedAt,true)} UTC</small></div>)}</div></Panel>}
    <Panel title="Game research" subtitle="Your private classification, mechanics and playtest notes">
      <form onSubmit={async event => { event.preventDefault(); if (await research.put('classification', island.code, current)) setMessage('Research tags saved.'); }}>
        <div className="iq-fields"><label>Verified category <select value={current.category} onChange={event => setEditing({...current,category:event.target.value})}><option value="">Use listing classification</option><option>Unclassified</option>{CATEGORIES.map(value => <option key={value}>{value}</option>)}</select></label><label>Gameplay features <input value={current.tagText ?? current.tags.join(', ')} onChange={event => setEditing({...current,tagText:event.target.value,tags:commas(event.target.value)})} placeholder="Green pads, droppers, rebirths"/></label><label className="iq-field-wide">Personal research notes <textarea maxLength={6000} value={current.notes || ''} onChange={event => setEditing({...current,notes:event.target.value})}/></label></div>
        <div className="iq-controls"><button className="secondary-button">Save notes and tags</button><Link className="secondary-button" href={'/intelligence/research?code=' + island.code}>Open playtest template</Link><Link className="secondary-button" href={'/intelligence/compare?codes=' + island.code}>Compare island</Link><button type="button" className="secondary-button" onClick={() => item ? research.remove('watch', island.code) : research.put('watch', island.code, {target:'Island code',value:island.code,title:island.title})}>{item ? 'Remove research watch' : 'Watch in market alerts'}</button><span role="status">{research.error || message}</span></div>
      </form>
    </Panel>
  </>;
}
