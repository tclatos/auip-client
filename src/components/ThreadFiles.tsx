import React, { useEffect, useRef, useState } from 'react';
import { useAuiState } from '@assistant-ui/react';
import { parseThreadFile, parseThreadFiles, validFilename } from '../protocol';
import type { ThreadFile } from '../types';

interface ThreadFilesProps {
  url: string;
  token: string;
  threadId: string;
  eligible: boolean;
  uploads: boolean;
  artifacts: boolean;
}

export const ThreadFiles: React.FC<ThreadFilesProps> = ({ url, token, threadId, eligible, uploads, artifacts }) => {
  const running = useAuiState((state) => state.thread.isRunning);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uploaded, setUploaded] = useState<ThreadFile | null>(null);
  const [outputs, setOutputs] = useState<ThreadFile[] | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  if (!uploads && !artifacts) return null;
  const base = `${url}/api/v1/auip/threads/${encodeURIComponent(threadId)}`;
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

  async function perform(action: (signal: AbortSignal) => Promise<void>) {
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try { await action(controller.signal); }
    catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'File operation failed');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      if (request.current === controller) request.current = null;
    }
  }

  async function upload(file: File) {
    if (!validFilename(file.name)) {
      setError('Filename must use ASCII letters, numbers, dot, underscore or hyphen, start with a letter or number, and contain no consecutive dots.');
      return;
    }
    await perform(async (signal) => {
      const response = await fetch(`${base}/uploads/${encodeURIComponent(file.name)}`, {
        method: 'PUT', headers: { ...headers, 'Content-Type': 'application/octet-stream' }, body: file, signal,
      });
      if (!response.ok) throw new Error(`Upload failed (HTTP ${response.status})`);
      const result = parseThreadFile(await response.json(), 'uploads');
      if (result.filename !== file.name) throw new Error('Upload returned a different filename');
      if (!signal.aborted) setUploaded(result);
    });
  }

  async function listArtifacts() {
    await perform(async (signal) => {
      const response = await fetch(`${base}/artifacts`, { headers, signal });
      if (!response.ok) throw new Error(`Artifact list failed (HTTP ${response.status})`);
      const result = parseThreadFiles(await response.json());
      if (!signal.aborted) setOutputs(result);
    });
  }

  async function download(file: ThreadFile) {
    await perform(async (signal) => {
      const response = await fetch(`${base}/artifacts/${encodeURIComponent(file.filename)}`, { headers, signal });
      if (!response.ok) throw new Error(`Artifact download failed (HTTP ${response.status})`);
      const blob = await response.blob();
      if (signal.aborted) return;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = file.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    });
  }

  return <section aria-label="Thread files" className="max-w-3xl mx-auto p-3 rounded-xl border border-slate-700 bg-slate-900 text-sm space-y-2">
    <h3 className="font-semibold">Thread files</h3>
    {!eligible ? <p className="text-xs text-slate-400">After a successful turn, refresh the thread list and reopen this thread to use files.</p> : <>
      {uploads && <label className="block text-xs">Upload file
        <input type="file" className="block mt-1 text-slate-300" disabled={busy || running}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(file);
          }} />
      </label>}
      {uploaded && <p className="text-xs text-emerald-300 break-all">Uploaded: {uploaded.virtual_path}. Include this path in your next message; it is not attached automatically.</p>}
      {artifacts && <>
        <button type="button" disabled={busy || running} className="text-indigo-300 disabled:opacity-40"
          onClick={() => void listArtifacts()}>Refresh output files</button>
        {outputs && (outputs.length ? <ul>{outputs.map((file) => <li key={file.filename}>
          <button type="button" disabled={busy || running} onClick={() => void download(file)}
            className="text-cyan-300 disabled:opacity-40 break-all">{file.filename} ({file.size} bytes)</button>
        </li>)}</ul> : <p className="text-xs text-slate-400">No output files.</p>)}
      </>}
    </>}
    {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
  </section>;
};
