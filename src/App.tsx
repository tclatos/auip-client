import React, { useEffect, useMemo, useState } from 'react';
import { AssistantRuntimeProvider, ExportedMessageRepository } from '@assistant-ui/react';
import { useAgUiRuntime } from '@assistant-ui/react-ag-ui';
import { HttpAgent } from '@ag-ui/client';
import { ChatThread } from './components/ChatThread';
import { Header } from './components/Header';
import { ThreadHistory } from './components/ThreadHistory';
import { availableHarnesses, normalizeUrl, parseCustomEvent, parseProfiles, parseSubagent, parseTasks, parseThreadDetail, parseTodos } from './protocol';
import type { Artifact, Clarification, PendingClarification, ProfileInfo, ServerHealth, Subagent, TaskInfo, ThreadDetail } from './types';

const DEFAULT_URL = import.meta.env.VITE_AUIP_URL || 'http://localhost:8000';

interface ChatThreadState {
  id: string;
  instance: string;
  messages: ThreadDetail['messages'];
  restored: boolean;
  resumable: boolean;
  pending: PendingClarification | null;
}

interface ChatSessionProps {
  url: string;
  token: string;
  profile: ProfileInfo;
  thread: ChatThreadState;
  onRestored: (detail: ThreadDetail) => void;
}

const ChatSession: React.FC<ChatSessionProps> = ({ url, token, profile, thread, onRestored }) => {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [clarification, setClarification] = useState<Clarification | null>(() =>
    thread.pending ? { ...thread.pending, context: '' } : null);
  const [error, setError] = useState('');
  const [resuming, setResuming] = useState(false);
  const [todos, setTodos] = useState<{ content: string; status: string }[] | null>(null);
  const [subagents, setSubagents] = useState<Subagent[]>([]);
  const agent = useMemo(() => new HttpAgent({
    url: `${url}/agent?profile=${encodeURIComponent(profile.key)}`,
    threadId: thread.id,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }), [url, token, profile.key, thread.id]);
  const history = useMemo(() => thread.restored ? {
    load: async () => ExportedMessageRepository.fromArray(thread.messages),
    append: async () => {},
  } : undefined, [thread]);
  // The adapter and client currently depend on different @ag-ui/core versions.
  const runtime = useAgUiRuntime({
    agent: agent as unknown as Parameters<typeof useAgUiRuntime>[0]['agent'],
    onError: (err) => setError(err.message),
    isSendDisabled: !thread.resumable || resuming ||
      (profile.capabilities?.clarification === true && !!clarification?.interrupt_id),
    adapters: { history },
  });

  useEffect(() => {
    const subscription = agent.subscribe({
      onRunInitialized: () => { setError(''); setClarification(null); },
      onCustomEvent: ({ event }) => {
        if (event.name === 'todos') setTodos(parseTodos(event.value));
        if (event.name === 'subagent') {
          const update = parseSubagent(event.value);
          if (update) setSubagents((items) => {
            const existing = items.find((item) => item.call_id === update.call_id);
            return [...items.filter((item) => item.call_id !== update.call_id), {
              ...update,
              agent: update.agent || existing?.agent || '',
              description: update.description || existing?.description || '',
            }];
          });
        }
        const result = parseCustomEvent(event.name, event.value);
        if (result && 'content' in result) setArtifacts((items) => [...items, result]);
        if (result && 'question' in result) setClarification(result);
      },
    });
    return () => { subscription.unsubscribe(); agent.abortRun(); };
  }, [agent]);

  async function resumeClarification(response: string) {
    if (!clarification?.interrupt_id) return;
    setResuming(true);
    setError('');
    try {
      const result = await fetch(`${url}/api/v1/auip/threads/${encodeURIComponent(thread.id)}/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ interrupt_id: clarification.interrupt_id, response }),
      });
      if (!result.ok) throw new Error(`Clarification response failed (HTTP ${result.status})`);
      const detail = parseThreadDetail(await result.json(), {
        thread_id: thread.id, profile: profile.key, created_at: '', updated_at: '', resumable: true,
      });
      onRestored(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clarification response failed');
    } finally {
      setResuming(false);
    }
  }

  const canResume = profile.capabilities?.clarification === true && !!clarification?.interrupt_id;
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatThread agentName={profile.name} backendUrl={url} artifacts={artifacts}
        clarification={clarification} error={error} readOnly={!thread.resumable} token={token} threadId={thread.id}
        fileEligible={thread.restored && thread.resumable && thread.messages.length > 0 && !clarification}
        canResume={canResume} resuming={resuming} onResume={resumeClarification}
        reportedTodos={todos} subagents={subagents}
        uploads={profile.capabilities?.uploads === true} fileArtifacts={profile.capabilities?.artifacts === true} />
    </AssistantRuntimeProvider>
  );
};

export const App: React.FC = () => {
  const [url, setUrl] = useState(() => {
    try { return normalizeUrl(localStorage.getItem('auip-url') || DEFAULT_URL); }
    catch { return 'http://localhost:8000'; }
  });
  const [token, setToken] = useState('');
  const [profiles, setProfiles] = useState<ProfileInfo[]>([]);
  const [tasks, setTasks] = useState<TaskInfo[]>([]);
  const [selectedProfile, setSelectedProfile] = useState('');
  const [selectedTask, setSelectedTask] = useState('');
  const [harness, setHarness] = useState('');
  const [online, setOnline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [thread, setThread] = useState<ChatThreadState>(() => ({ id: crypto.randomUUID(), instance: crypto.randomUUID(), messages: [], restored: false, resumable: true, pending: null }));

  useEffect(() => {
    const controller = new AbortController();
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
    async function discover() {
      setLoading(true);
      setOnline(false);
      setProfiles([]);
      setTasks([]);
      setSelectedProfile('');
      setSelectedTask('');
      setNotice('');
      try {
        const [healthResponse, profilesResponse, tasksResponse] = await Promise.all([
          fetch(`${url}/health`, { headers, signal: controller.signal }),
          fetch(`${url}/profiles`, { headers, signal: controller.signal }),
          fetch(`${url}/tasks`, { headers, signal: controller.signal }).catch(() => null),
        ]);
        if (!healthResponse.ok || !profilesResponse.ok) throw new Error(`Discovery failed (health ${healthResponse.status}, profiles ${profilesResponse.status})`);
        const health: ServerHealth = await healthResponse.json();
        const foundProfiles = parseProfiles(await profilesResponse.json());
        let foundTasks: TaskInfo[] = [];
        let taskNotice = '';
        if (tasksResponse?.ok) {
          try { foundTasks = parseTasks(await tasksResponse.json()); }
          catch { taskNotice = 'Task catalog response is invalid; select a profile instead.'; }
        } else if (tasksResponse && tasksResponse.status !== 404 && tasksResponse.status !== 405) {
          taskNotice = `Task catalog unavailable (HTTP ${tasksResponse.status}); select a profile instead.`;
        } else if (!tasksResponse) {
          taskNotice = 'Task catalog unavailable; select a profile instead.';
        }
        if (controller.signal.aborted) return;
        setProfiles(foundProfiles);
        setTasks(foundTasks);
        setSelectedProfile(foundProfiles.find((p) => p.key === health.default_profile)?.key || foundProfiles[0]?.key || '');
        setOnline(true);
        setNotice(taskNotice || (foundProfiles.length ? '' : 'No profiles are available on this server.'));
      } catch (error) {
        if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : 'Server discovery failed.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void discover();
    return () => controller.abort();
  }, [url, token, refresh]);

  const currentProfile = profiles.find((p) => p.key === selectedProfile);
  const currentTask = tasks.find((task) => task.key === selectedTask);
  const harnesses = currentTask ? availableHarnesses(currentTask, profiles) : [];
  const hasThreadHistory = online && profiles.some((profile) => profile.capabilities?.thread_history === true);

  function newThread() {
    setThread({ id: crypto.randomUUID(), instance: crypto.randomUUID(), messages: [], restored: false, resumable: true, pending: null });
  }

  function selectTask(key: string) {
    setSelectedTask(key);
    const task = tasks.find((item) => item.key === key);
    if (!task) return;
    const choices = availableHarnesses(task, profiles);
    const choice = choices.includes(harness) ? harness : choices[0] || '';
    setHarness(choice);
    if (choice && task.profiles[choice] !== selectedProfile) {
      setSelectedProfile(task.profiles[choice]);
      newThread();
    }
  }

  function selectHarness(choice: string) {
    setHarness(choice);
    if (currentTask && harnesses.includes(choice) && currentTask.profiles[choice] !== selectedProfile) {
      setSelectedProfile(currentTask.profiles[choice]);
      newThread();
    }
  }

  function connect(newUrl: string, newToken: string) {
    setOnline(false);
    setProfiles([]);
    setTasks([]);
    setUrl(newUrl);
    setToken(newToken);
    localStorage.setItem('auip-url', newUrl);
    newThread();
    setRefresh((n) => n + 1);
  }

  return (
    <div className="flex flex-col h-screen w-full bg-slate-950 text-slate-100 font-sans overflow-hidden">
      <Header url={url} onConnect={connect} profiles={profiles} selectedProfile={selectedProfile}
        onSelectProfile={(key) => { setSelectedTask(''); if (key !== selectedProfile) { setSelectedProfile(key); newThread(); } }}
        tasks={tasks} selectedTask={selectedTask} onSelectTask={selectTask}
        harnesses={harnesses} harness={harness} onSelectHarness={selectHarness}
        isOnline={online} isLoading={loading} />
      {notice && <div role="status" className="px-6 py-2 text-sm text-amber-300 bg-slate-900">{notice}</div>}
      {currentTask && <div className="px-6 py-2 text-xs text-slate-400 bg-slate-900">
        <span>{currentTask.description} {harnesses.length === 0 && 'No mapped profile is available on this server.'}</span>
        {(currentTask.skills.length > 0 || currentTask.mcp_servers.length > 0 || currentTask.sandbox) &&
          <span> · Skills: {currentTask.skills.join(', ') || 'none'} · MCP: {currentTask.mcp_servers.join(', ') || 'none'} · Sandbox: {currentTask.sandbox || 'none'}</span>}
      </div>}
      {currentProfile?.capabilities && <div className="px-6 py-1 text-xs text-slate-400">
        Advertised capabilities: {Object.entries(currentProfile.capabilities).map(([name, enabled]) => `${name}: ${enabled ? 'yes' : 'no'}`).join(' · ') || 'none'}
      </div>}
      <main className="flex flex-col md:flex-row flex-1 overflow-hidden relative">
        {hasThreadHistory && <ThreadHistory key={`${url}|${refresh}|${selectedProfile}`} url={url} token={token}
          profiles={profiles} activeId={thread.id} onNew={newThread} onOpen={(detail) => {
            setSelectedTask('');
            setSelectedProfile(detail.profile);
            setThread({ id: detail.thread_id, instance: crypto.randomUUID(), messages: detail.messages, restored: true, resumable: detail.resumable, pending: detail.pending_clarification });
          }} />}
        <div className="flex-1 min-h-0 overflow-hidden">
          {currentProfile && (!currentTask || harnesses.length > 0) ? (
            <ChatSession key={`${url}|${selectedProfile}|${refresh}|${thread.instance}`} url={url} token={token}
              profile={currentProfile} thread={thread} onRestored={(detail) => {
                setThread((current) => current.instance === thread.instance
                  ? { id: detail.thread_id, instance: crypto.randomUUID(), messages: detail.messages, restored: true,
                      resumable: detail.resumable, pending: detail.pending_clarification }
                  : current);
              }} />
          ) : <p className="p-8 text-slate-400">Connect to a server and select an available profile to begin.</p>}
        </div>
      </main>
    </div>
  );
};

export default App;
