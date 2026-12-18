export interface ProfileInfo {
  key: string;
  name: string;
  kind: string;
  description: string;
  harness: string;
  llm: string | null;
  capabilities?: Record<string, boolean>;
}

export interface TaskInfo {
  key: string;
  name: string;
  description: string;
  profiles: Record<string, string>;
  skills: string[];
  mcp_servers: string[];
  sandbox: string | null;
}

export interface ServerHealth {
  status: string;
  protocol: string;
  default_profile: string;
}

export interface Artifact {
  type: string;
  title: string;
  content: string;
  language: string;
}

export interface Clarification {
  question: string;
  context: string;
  interrupt_id?: string;
}

export interface PendingClarification {
  interrupt_id: string;
  question: string;
}

export interface Subagent {
  call_id: string;
  status: 'running' | 'finished';
  agent: string;
  description: string;
}

export interface ThreadSummary {
  thread_id: string;
  profile: string;
  created_at: string;
  updated_at: string;
  resumable: boolean;
}

export interface ThreadDetail extends ThreadSummary {
  messages: { role: 'user' | 'assistant'; content: string }[];
  pending_clarification: PendingClarification | null;
}

export interface ThreadFile {
  filename: string;
  virtual_path: string;
  size: number;
}
