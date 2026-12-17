export interface ProfileInfo {
  key: string;
  name: string;
  kind: string;
  description: string;
  harness: string;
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
}

export interface ThreadFile {
  filename: string;
  virtual_path: string;
  size: number;
}
