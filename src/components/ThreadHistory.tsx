import React, { useEffect, useRef, useState } from 'react';
import { parseThreadDetail, parseThreads } from '../protocol';
import type { ProfileInfo, ThreadDetail, ThreadSummary } from '../types';

interface ThreadHistoryProps {
  url: string;
  token: string;
  profiles: ProfileInfo[];
  activeId: string;
  onOpen: (thread: ThreadDetail) => void;
  onNew: () => void;
}

export const ThreadHistory: React.FC<ThreadHistoryProps> = ({ url, token, profiles, activeId, onOpen, onNew }) => {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const detailRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
    fetch(`${url}/api/v1/auip/threads`, { headers, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Thread list failed (HTTP ${response.status})`);
        return parseThreads(await response.json());
      })
      .then((items) => { if (!controller.signal.aborted) setThreads(items); })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Thread list failed'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); detailRequest.current?.abort(); };
  }, [url, token, version]);

  async function openThread(thread: ThreadSummary) {
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setError('');
    try {
      const response = await fetch(`${url}/api/v1/auip/threads/${encodeURIComponent(thread.thread_id)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Could not open thread (HTTP ${response.status})`);
      const detail = parseThreadDetail(await response.json(), thread);
      if (!controller.signal.aborted) onOpen(detail);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not open thread');
    }
  }

  return <aside aria-label="Thread history" className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-950 p-3 overflow-y-auto max-h-48 md:max-h-none">
    <div className="flex items-center justify-between gap-2 text-sm">
      <h2 className="font-semibold">Threads</h2>
      <button className="text-indigo-300" onClick={() => { detailRequest.current?.abort(); onNew(); }}>New</button>
      <button className="text-indigo-300" onClick={() => { setLoading(true); setError(''); setVersion((n) => n + 1); }}>Refresh</button>
    </div>
    <p className="text-xs text-amber-300 mt-2">Shared, in-memory server history; use only with a trusted server.</p>
    {loading && <p className="text-xs text-slate-400 mt-2">Loading threads…</p>}
    {error && <p role="alert" className="text-xs text-rose-300 mt-2">{error}</p>}
    <ul className="mt-2 space-y-1">
      {threads.map((thread) => {
        const profile = profiles.find((item) => item.key === thread.profile);
        const available = profile?.capabilities?.thread_history === true;
        return <li key={thread.thread_id}>
          <button type="button" disabled={!available} aria-current={thread.thread_id === activeId ? 'page' : undefined}
            className="w-full text-left text-xs p-2 rounded bg-slate-900 hover:bg-slate-800 disabled:opacity-40 break-all"
            title={available ? thread.thread_id : 'Profile does not advertise thread history'}
            onClick={() => void openThread(thread)}>
            <span className="block font-medium">{profile?.name || thread.profile}</span>
            <span className="text-slate-400">{thread.thread_id}</span>
            {!thread.resumable && <span className="block text-amber-300">Read-only</span>}
          </button>
        </li>;
      })}
    </ul>
  </aside>;
};
