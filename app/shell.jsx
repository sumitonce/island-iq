'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, ChartNoAxesCombined, Compass, ExternalLink, LayoutDashboard, Menu, Search, Telescope, X, Boxes, Flame, Gem, Swords } from 'lucide-react';

const nav = [
  ['/', 'Overview', LayoutDashboard],
  ['/intelligence/market', 'Market intelligence', Boxes],
  ['/intelligence/rising', 'Rising games', Flame],
  ['/intelligence/tycoon', 'Tycoon', Boxes],
  ['/intelligence/steal', 'Steal games', Gem],
  ['/intelligence/roguelike', 'Roguelike', Swords],
  ['/islands', 'Island explorer', Compass],
  ['/trends', 'Trend radar', ChartNoAxesCombined],
  ['/watchlist', 'Watchlist', Bookmark]
];

export function Shell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState('');
  const input = useRef(null);
  useEffect(() => {
    const hotkey = event => {
      if (((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') ||
        (event.key === '/' && !event.target.closest?.('input, textarea, [contenteditable]'))) {
        event.preventDefault();
        input.current?.focus();
      }
      if (event.key === 'Escape') input.current?.blur();
    };
    window.addEventListener('keydown', hotkey);
    return () => window.removeEventListener('keydown', hotkey);
  }, []);
  function search(event) {
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    const code = term.match(/(?:^|\/)(\d{4}-\d{4}-\d{4})(?:$|[/?#])/);
    router.push(code ? '/island/' + code[1] : '/intelligence/search?q=' + encodeURIComponent(term));
    input.current?.blur();
    setQuery('');
  }
  const active = nav.find(([path]) => path === pathname);
  return <div className="app">
    {menu && <button className="scrim" onClick={() => setMenu(false)} aria-label="Close navigation"/>}
    <aside className={'sidebar' + (menu ? ' open' : '')}>
      <Link href="/" className="brand" onClick={() => setMenu(false)}><span className="brand-mark"><Activity size={23} strokeWidth={2.7}/></span><span>island<span className="brand-iq">iq</span><small>FORTNITE ANALYTICS</small></span></Link>
      <div className="nav-caption">WORKSPACE</div>
      <nav aria-label="Workspace">
        {nav.map(([path, label, Icon]) => {
          const selected = path === pathname || (path === '/islands' && pathname.startsWith('/island/'));
          return <Link key={path} href={path} aria-current={selected ? 'page' : undefined} className={selected ? 'nav-link selected' : 'nav-link'} onClick={() => setMenu(false)}><Icon size={18}/><span>{label}</span></Link>;
        })}
      </nav>
      <div className="sidebar-bottom">
        <a className="source-link" href="https://api.fortnite.com/ecosystem/v1/docs" target="_blank" rel="noreferrer"><span className="source-icon"><Activity size={16}/></span><span>Fortnite Data API<small>Official Epic Games source</small></span><ExternalLink size={12}/></a>
        <div className="independent">Independent analytics for Fortnite Creative.</div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <button className="icon-button hamburger" onClick={() => setMenu(!menu)} aria-label="Toggle navigation">{menu ? <X size={21}/> : <Menu size={21}/>}</button>
        <div className="breadcrumb"><Compass size={16}/><span>Workspace</span><span className="crumb-slash">/</span><strong>{active?.[1] || (pathname.startsWith('/intelligence/') ? 'Market tools' : 'Island analysis')}</strong></div>
        <form className="search" onSubmit={search}><Search size={16}/><input aria-label="Search islands" ref={input} placeholder="Search islands or enter a code…" value={query} onChange={event => setQuery(event.target.value)} maxLength={180}/><kbd>⌘ K</kbd></form>
        <Link href="/islands" className="top-explore" aria-label="Open Island explorer"><Telescope size={17}/> Explore</Link>
      </header>
      <main className="main">{children}</main>
    </div>
  </div>;
}

export function Dot({ stale }) { return <i className={'status-dot' + (stale ? ' stale' : '')}/>; }
export function BackLink() { return <Link className="text-link back" href="/islands"><ArrowLeft size={15}/> Island explorer</Link>; }
export function More({ href, children }) { return <Link href={href} className="text-link">{children}<ArrowRight size={15}/></Link>; }
export function Movement({ n, label = false }) {
  if (!n) return <span className="muted">—</span>;
  const Icon = n > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={'movement '+ (n > 0 ? 'up' : 'down')}><Icon size={15}/>{Math.abs(n)}{label ? ' ranks' : ''}</span>;
}
