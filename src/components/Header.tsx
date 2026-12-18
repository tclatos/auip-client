import React, { useState } from 'react';
import { Bot, Wifi, WifiOff } from 'lucide-react';
import { normalizeUrl } from '../protocol';
import type { ProfileInfo, TaskInfo } from '../types';

interface HeaderProps {
  url: string;
  onConnect: (url: string, token: string) => void;
  profiles: ProfileInfo[];
  selectedProfile: string;
  onSelectProfile: (key: string) => void;
  tasks: TaskInfo[];
  selectedTask: string;
  onSelectTask: (key: string) => void;
  harnesses: string[];
  harness: string;
  onSelectHarness: (harness: string) => void;
  isOnline: boolean;
  isLoading: boolean;
}

export const Header: React.FC<HeaderProps> = (props) => {
  const [url, setUrl] = useState(props.url);
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const selectClass = 'bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm';
  const profile = props.profiles.find((item) => item.key === props.selectedProfile);
  return (
    <header className="px-4 md:px-6 py-3 border-b border-slate-800 bg-slate-950 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Bot className="w-6 h-6 text-indigo-400" />
        <h1 className="font-bold">GenAI Toolkit · AUIP</h1>
        <span className="flex items-center gap-1 text-xs text-slate-400" title={props.url}>
          {props.isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
          {props.isLoading ? 'Connecting' : props.isOnline ? 'Online' : 'Offline'}
        </span>
        <details className="text-sm">
          <summary className="cursor-pointer text-indigo-300">Server settings</summary>
          <form className="flex flex-wrap items-end gap-2 mt-2" onSubmit={(event) => {
            event.preventDefault();
            try { props.onConnect(normalizeUrl(url), token.trim()); setError(''); }
            catch (err) { setError(err instanceof Error ? err.message : 'Invalid URL'); }
          }}>
            <label className="flex flex-col gap-1">Server URL
              <input className={selectClass} value={url} onChange={(event) => setUrl(event.target.value)} />
            </label>
            <label className="flex flex-col gap-1">Bearer token (optional)
              <input className={selectClass} type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
            </label>
            <button className="bg-indigo-600 rounded px-3 py-1" type="submit">Connect</button>
            {error && <span role="alert" className="text-rose-300">{error}</span>}
          </form>
        </details>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {props.tasks.length > 0 && <label>Task{' '}
          <select className={selectClass} value={props.selectedTask} onChange={(event) => props.onSelectTask(event.target.value)}>
            <option value="">Direct profile</option>
            {props.tasks.map((task) => <option key={task.key} value={task.key}>{task.name}</option>)}
          </select>
        </label>}
        {props.selectedTask && <label>Harness{' '}
          <select className={selectClass} value={props.harnesses.includes(props.harness) ? props.harness : ''}
            onChange={(event) => props.onSelectHarness(event.target.value)} disabled={!props.harnesses.length}>
            {!props.harnesses.length && <option value="">Unavailable</option>}
            {props.harnesses.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>}
        <label>Profile{' '}
          <select className={selectClass} value={props.selectedProfile} onChange={(event) => props.onSelectProfile(event.target.value)} disabled={!props.profiles.length}>
            {!props.profiles.length && <option value="">Unavailable</option>}
            {props.profiles.map((profile) => <option key={profile.key} value={profile.key}>{profile.name} ({profile.harness || profile.kind})</option>)}
          </select>
        </label>
        {profile && <span className="text-sm text-cyan-300" aria-label="Selected LLM">
          LLM: {profile.llm || 'Not reported by server'}
        </span>}
        <span className="text-xs text-slate-500">Changing server or profile starts a new conversation.</span>
      </div>
    </header>
  );
};
