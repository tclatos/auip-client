import type { Artifact, Clarification, ProfileInfo, Subagent, TaskInfo, ThreadDetail, ThreadFile, ThreadSummary } from './types.ts';

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function normalizeUrl(value: string): string {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTP(S) server URL without credentials, query, or fragment.');
  }
  return url.href.replace(/\/+$/, '');
}

export function parseProfiles(value: unknown): ProfileInfo[] {
  if (!Array.isArray(value)) throw new Error('Invalid profiles response');
  return value.flatMap((item) => {
    const obj = record(item);
    if (!obj || typeof obj.key !== 'string' || !obj.key) return [];
    const flags = record(obj.capabilities);
    return [{
      key: obj.key,
      name: typeof obj.name === 'string' ? obj.name : obj.key,
      kind: typeof obj.kind === 'string' ? obj.kind : '',
      description: typeof obj.description === 'string' ? obj.description : '',
      harness: typeof obj.harness === 'string' ? obj.harness : '',
      llm: typeof obj.llm === 'string' && obj.llm.trim() ? obj.llm : null,
      capabilities: flags ? Object.fromEntries(Object.entries(flags).filter(([, flag]) => typeof flag === 'boolean')) as Record<string, boolean> : undefined,
    }];
  });
}

export function parseTasks(value: unknown): TaskInfo[] {
  if (!Array.isArray(value)) throw new Error('Invalid tasks response');
  return value.flatMap((item) => {
    const obj = record(item);
    const profiles = record(obj?.profiles);
    if (!obj || typeof obj.key !== 'string' || !obj.key || !profiles) return [];
    return [{
      key: obj.key,
      name: typeof obj.name === 'string' ? obj.name : obj.key,
      description: typeof obj.description === 'string' ? obj.description : '',
      profiles: Object.fromEntries(Object.entries(profiles).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0)),
      skills: strings(obj.skills),
      mcp_servers: strings(obj.mcp_servers),
      sandbox: typeof obj.sandbox === 'string' ? obj.sandbox : null,
    }];
  });
}

export function availableHarnesses(task: TaskInfo, profiles: ProfileInfo[]): string[] {
  return Object.entries(task.profiles)
    .filter(([harness, key]) => profiles.some((profile) => profile.key === key && profile.harness === harness))
    .map(([harness]) => harness);
}

export function parseCustomEvent(name: string, value: unknown): Artifact | Clarification | null {
  const obj = record(value);
  if (!obj) return null;
  if (name === 'artifact' && typeof obj.content === 'string') {
    return {
      type: typeof obj.type === 'string' ? obj.type : 'text',
      title: typeof obj.title === 'string' ? obj.title : '',
      content: obj.content,
      language: typeof obj.language === 'string' ? obj.language : '',
    };
  }
  if (name === 'clarification' && typeof obj.question === 'string' && obj.question) {
    return {
      question: obj.question, context: typeof obj.context === 'string' ? obj.context : '',
      ...(typeof obj.interrupt_id === 'string' && obj.interrupt_id ? { interrupt_id: obj.interrupt_id } : {}),
    };
  }
  return null;
}

export function parseTodos(state: unknown): { content: string; status: string }[] {
  const todos = record(state)?.todos;
  if (!Array.isArray(todos)) return [];
  return todos.flatMap((item) => {
    const todo = record(item);
    if (!todo || typeof todo.content !== 'string') return [];
    return [{ content: todo.content, status: typeof todo.status === 'string' ? todo.status : '' }];
  });
}

export function parseSubagent(value: unknown): Subagent | null {
  const obj = record(value);
  if (!obj || typeof obj.call_id !== 'string' || !obj.call_id ||
      (obj.status !== 'running' && obj.status !== 'finished')) return null;
  return {
    call_id: obj.call_id, status: obj.status,
    agent: typeof obj.agent === 'string' ? obj.agent : '',
    description: typeof obj.description === 'string' ? obj.description : '',
  };
}

function threadSummary(value: unknown): ThreadSummary | null {
  const obj = record(value);
  if (!obj || typeof obj.thread_id !== 'string' || !obj.thread_id ||
      typeof obj.profile !== 'string' || !obj.profile ||
      typeof obj.created_at !== 'string' || typeof obj.updated_at !== 'string') return null;
  return {
    thread_id: obj.thread_id, profile: obj.profile, created_at: obj.created_at, updated_at: obj.updated_at,
    resumable: obj.resumable === true,
  };
}

export function parseThreads(value: unknown): ThreadSummary[] {
  if (!Array.isArray(value)) throw new Error('Invalid thread list response');
  return value.flatMap((item) => {
    const thread = threadSummary(item);
    return thread ? [thread] : [];
  });
}

export function parseThreadDetail(value: unknown, expected: ThreadSummary): ThreadDetail {
  const obj = record(value);
  const thread = threadSummary(value);
  if (!obj || !thread || thread.thread_id !== expected.thread_id || thread.profile !== expected.profile ||
      !Array.isArray(obj.messages)) throw new Error('Invalid thread detail response');
  const messages: ThreadDetail['messages'] = obj.messages.map((item) => {
    const message = record(item);
    if (!message || (message.role !== 'user' && message.role !== 'assistant') || typeof message.content !== 'string') {
      throw new Error('Invalid thread message');
    }
    return { role: message.role, content: message.content };
  });
  let pending_clarification: ThreadDetail['pending_clarification'] = null;
  if (obj.pending_clarification != null) {
    const pending = record(obj.pending_clarification);
    if (!pending || typeof pending.interrupt_id !== 'string' || !pending.interrupt_id ||
        typeof pending.question !== 'string' || !pending.question) {
      throw new Error('Invalid pending clarification');
    }
    pending_clarification = { interrupt_id: pending.interrupt_id, question: pending.question };
  }
  return { ...thread, messages, pending_clarification };
}

export function validFilename(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(name) && !name.includes('..');
}

export function parseThreadFile(value: unknown, directory: 'uploads' | 'outputs'): ThreadFile {
  const obj = record(value);
  if (!obj || typeof obj.filename !== 'string' || !validFilename(obj.filename) ||
      obj.virtual_path !== `/${directory}/${obj.filename}` ||
      typeof obj.size !== 'number' || !Number.isSafeInteger(obj.size) || obj.size < 0) {
    throw new Error('Invalid thread file response');
  }
  return { filename: obj.filename, virtual_path: obj.virtual_path, size: obj.size };
}

export function parseThreadFiles(value: unknown): ThreadFile[] {
  if (!Array.isArray(value)) throw new Error('Invalid artifact list response');
  return value.map((item) => parseThreadFile(item, 'outputs'));
}
