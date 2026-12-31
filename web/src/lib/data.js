import { useEffect, useState } from 'react';

export const CATEGORIES = [
  { id: 'news-media', title: 'News and media', short: 'News' },
  { id: 'car-retail', title: 'Car retail', short: 'Car retail' },
  { id: 'cpg', title: 'Packaged goods', short: 'Packaged goods', long: 'Consumer packaged goods (CPG)' },
  { id: 'events', title: 'Events', short: 'Events' },
  { id: 'casinos-hospitality', title: 'Casinos and hospitality', short: 'Casinos' },
];
export const catTitle = (id) => (CATEGORIES.find((c) => c.id === id) || {}).title || (id === 'sweepstakes' ? 'Sweepstakes' : id);

const cache = new Map();

export function getData(name) {
  if (!cache.has(name)) {
    const ari = window.ARI;
    const p = ari && ari.get ? ari.get(name) : Promise.reject(Object.assign(new Error('client missing'), { missing: true }));
    cache.set(name, p);
    p.catch(() => cache.delete(name));
  }
  return cache.get(name);
}

export function clearCache() { cache.clear(); }

// status: loading | ready | missing | error
export function useData(name) {
  const [state, setState] = useState(() => ({ status: name ? 'loading' : 'missing', data: null }));
  useEffect(() => {
    if (!name) return undefined;
    let live = true;
    setState({ status: 'loading', data: null });
    getData(name).then(
      (data) => live && setState({ status: 'ready', data }),
      (err) => live && setState({ status: err && err.missing ? 'missing' : 'error', data: null, error: err }),
    );
    return () => { live = false; };
  }, [name]);
  return state;
}

export function siteList(results) {
  if (!results) return [];
  return Array.isArray(results) ? results : results.sites || [];
}

const mean = (xs) => (xs.length ? Math.round(xs.reduce((a, s) => a + s.score, 0) / xs.length) : null);
export function summarize(results) {
  const sites = siteList(results);
  const done = sites.filter((s) => typeof s.score === 'number');
  const readable = done.filter((s) => s.status === 'complete' && !s.partial);
  const S = (results && results.summary) || {};
  const avg = typeof S.avgAll === 'number' ? Math.round(S.avgAll * 10) / 10 : mean(done);
  const avgReadable = typeof S.avgReadable === 'number' ? Math.round(S.avgReadable * 10) / 10 : mean(readable);
  const pool = readable.length ? readable : done;
  const sorted = [...pool].sort((a, b) => b.score - a.score);
  const guarded = sites.filter((s) => s.status === 'blocked' || ['blocked', 'challenged'].includes(s.signals && s.signals.aiAgents));
  return {
    total: sites.length,
    scanned: done.length,
    refused: sites.filter((s) => s.status === 'blocked').length,
    readable: typeof S.readable === 'number' ? S.readable : readable.length,
    readOwn: typeof S.readOwnScanner === 'number' ? S.readOwnScanner : readable.filter((s) => s.vantage !== 'assistant-fetch').length,
    readSecond: typeof S.readSecondOnly === 'number' ? S.readSecondOnly : readable.filter((s) => s.vantage === 'assistant-fetch').length,
    refusedBoth: typeof S.refusedBoth === 'number' ? S.refusedBoth : sites.filter((s) => s.status === 'blocked' && s.secondRead && s.secondRead.status === 'refused').length,
    blockedNow: typeof S.blocked === 'number' ? S.blocked : sites.filter((s) => s.status === 'blocked').length,
    unreachable: sites.filter((s) => s.status === 'unreachable' || s.status === 'error').length,
    avg,
    avgReadable,
    best: sorted[0] || null,
    worst: sorted[sorted.length - 1] || null,
    rankedReadable: readable.length > 0,
    guardedShare: sites.length ? Math.round((guarded.length / sites.length) * 100) : null,
    guardedCount: guarded.length,
  };
}

export const isSecondRead = (s) => !!s && s.vantage === 'assistant-fetch';
export const refusalLabel = (s) => (s && s.secondRead && s.secondRead.status === 'refused' ? 'Refused both reads' : 'Refused our scanner');
