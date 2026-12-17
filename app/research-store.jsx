'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_THRESHOLDS, STEAL_KEYWORDS } from '../lib/intelligence/model';

const LOCAL = 'island-iq-research-v1';
const ResearchContext = createContext(null);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const client = url && key ? createClient(url, key) : null;
export const defaultResearch = { thresholds: DEFAULT_THRESHOLDS, keywords: STEAL_KEYWORDS };

function guestItems() {
  try { return JSON.parse(localStorage.getItem(LOCAL) || '[]'); }
  catch { return []; }
}

export function ResearchProvider({ children }) {
  const [items, setItems] = useState([]);
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const current = useRef([]);
  const identity = useRef(null);
  const userId = session?.user.id;
  const requestVersion = useRef(0);

  function replace(value) {
    current.current = value;
    setItems(value);
  }

  useEffect(() => {
    if (!client) {
      replace(guestItems());
      setReady(true);
      return;
    }
    const { data } = client.auth.onAuthStateChange((event, next) => {
      const id = next?.user.id || null;
      if (identity.current !== id || event === 'INITIAL_SESSION') {
        identity.current = id;
        requestVersion.current++;
        replace(id ? [] : guestItems());
        setReady(!id);
      }
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    async function reload() {
      const version = requestVersion.current;
      const result = await client.from('iq_research').select('kind,item_key,body,updated_at').order('updated_at', { ascending: false });
      if (cancelled || version !== requestVersion.current) return;
      if (result.error) setError('Could not load account research. Check the Supabase schema.');
      else replace(result.data);
      setReady(true);
    }
    reload();
    window.addEventListener('focus', reload);
    return () => { cancelled = true; window.removeEventListener('focus', reload); };
  }, [userId]);

  useEffect(() => {
    if (userId) return;
    const refresh = event => { if (event.key === LOCAL) replace(guestItems()); };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [userId]);

  async function mutate(kind, item_key, body) {
    setError('');
    const version = ++requestVersion.current;
    const previous = current.current;
    const matches = row => row.kind === kind && row.item_key === item_key;
    const row = { kind, item_key, body, updated_at: new Date().toISOString() };
    const next = body === undefined ? previous.filter(item => !matches(item)) : [row, ...previous.filter(item => !matches(item))];
    if (!userId) {
      try { localStorage.setItem(LOCAL, JSON.stringify(next)); replace(next); return true; }
      catch { setError('Browser storage is unavailable or full. Remove old screenshots or sign in.'); return false; }
    }
    const result = body === undefined
      ? await client.from('iq_research').delete().eq('owner', userId).eq('kind', kind).eq('item_key', item_key)
      : await client.from('iq_research').upsert({ ...row, owner: userId });
    if (identity.current !== userId) return false;
    if (result.error) { setError('Supabase could not save this change.'); return false; }
    const latest = current.current.filter(item => !matches(item));
    replace(body === undefined ? latest : [row, ...latest]);
    if (requestVersion.current === version) requestVersion.current++;
    return true;
  }

  async function upload(file) {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Choose a JPG, PNG or WebP screenshot up to 5 MB.');
      return null;
    }
    if (!userId) {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return { data: canvas.toDataURL('image/webp', .72), name: file.name };
    }
    const path = userId + '/' + crypto.randomUUID();
    const result = await client.storage.from('iq-research').upload(path, file);
    if (result.error) { setError('The screenshot could not be uploaded.'); return null; }
    return { path, name: file.name };
  }

  async function imageUrl(item) {
    if (item.data) return item.data;
    if (!client || !item.path) return null;
    const result = await client.storage.from('iq-research').createSignedUrl(item.path, 900);
    return result.data?.signedUrl || null;
  }

  return <ResearchContext.Provider value={{
    items, user: session?.user, token: session?.access_token, ready, error, configured: !!client,
    entries: kind => items.filter(row => row.kind === kind),
    get: (kind, id) => items.find(row => row.kind === kind && row.item_key === id)?.body,
    put: (kind, id, body) => mutate(kind, id, body), remove: (kind, id) => mutate(kind, id),
    signIn: (email, password) => client.auth.signInWithPassword({ email, password }),
    signUp: (email, password) => client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + '/intelligence/settings' } }),
    signOut: () => client.auth.signOut(),
    upload, imageUrl
  }}>{children}</ResearchContext.Provider>;
}

export function useResearch() {
  return useContext(ResearchContext);
}
