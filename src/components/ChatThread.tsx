import React, { useState } from 'react';
import {
  ThreadPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
  useAuiState,
  useAui,
} from '@assistant-ui/react';
import ReactMarkdown from 'react-markdown';
import { useAgUiState } from '@assistant-ui/react-ag-ui';
import { User, Bot, Send, Square, Sparkles } from 'lucide-react';
import { ReasoningBlock } from './ReasoningBlock';
import { ToolCallBadge } from './ToolCallBadge';
import { ThreadFiles } from './ThreadFiles';
import { parseTodos } from '../protocol';
import { PromptHistory } from '../promptHistory';
import type { Artifact, Clarification, Subagent } from '../types';

const UserMessage: React.FC = () => {
  return (
    <div className="flex justify-end items-start gap-3 my-4 max-w-3xl ml-auto">
      <div className="bg-indigo-600 text-white px-4 py-3 rounded-2xl rounded-tr-sm shadow-md shadow-indigo-500/10 text-sm leading-relaxed max-w-[85%] break-words">
        <MessagePrimitive.Parts
          components={{
            Text: ({ text }) => <span className="whitespace-pre-wrap">{text}</span>,
          }}
        />
      </div>
      <div className="w-8 h-8 rounded-full bg-indigo-500/30 border border-indigo-400/40 flex items-center justify-center shrink-0 text-indigo-300">
        <User className="w-4 h-4" />
      </div>
    </div>
  );
};

const AssistantMessage: React.FC = () => {
  return (
    <div className="flex justify-start items-start gap-3 my-4 max-w-3xl mr-auto">
      <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center shrink-0 shadow-sm shadow-cyan-500/20 text-white">
        <Bot className="w-4 h-4" />
      </div>

      <div className="flex-1 bg-slate-900/90 border border-slate-800 px-4 py-3.5 rounded-2xl rounded-tl-sm shadow-md text-sm text-slate-200 leading-relaxed max-w-[90%] break-words">
        <MessagePrimitive.Parts
          components={{
            Text: ({ text }) => (
              <div className="prose prose-invert prose-sm max-w-none space-y-2">
                <ReactMarkdown>{text}</ReactMarkdown>
              </div>
            ),
            Reasoning: ({ text }) => <ReasoningBlock text={text} />,
            tools: {
              Fallback: ({ toolName, args, result }) => (
                <ToolCallBadge toolName={toolName} args={args} result={result} />
              ),
            },
          }}
        />
      </div>
    </div>
  );
};

interface ChatThreadProps {
  agentName: string;
  backendUrl: string;
  artifacts: Artifact[];
  clarification: Clarification | null;
  error: string;
  readOnly: boolean;
  token: string;
  threadId: string;
  fileEligible: boolean;
  uploads: boolean;
  fileArtifacts: boolean;
  canResume: boolean;
  resuming: boolean;
  onResume: (response: string) => Promise<void>;
  reportedTodos: { content: string; status: string }[] | null;
  subagents: Subagent[];
}

export const ChatThread: React.FC<ChatThreadProps> = ({ agentName, backendUrl, artifacts, clarification, error, readOnly, token, threadId, fileEligible, uploads, fileArtifacts, canResume, resuming, onResume, reportedTodos, subagents }) => {
  const state = useAgUiState<unknown>();
  const running = useAuiState((current) => current.thread.isRunning);
  const [answer, setAnswer] = useState('');
  const aui = useAui();
  const [savedHistory] = useState(() => {
    const history = new PromptHistory();
    try {
      history.load(localStorage);
      return { history, error: '' };
    }
    catch (err) {
      return { history, error: `Prompt history could not be loaded: ${err instanceof Error ? err.message : String(err)}` };
    }
  });
  const [historyError, setHistoryError] = useState(savedHistory.error);

  function rememberPrompt() {
    const composer = aui.composer.getState();
    if (!composer.canSend) return;
    try {
      savedHistory.history.remember(composer.text, localStorage);
      setHistoryError('');
    } catch (err) {
      setHistoryError(`Prompt history could not be saved: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function navigateHistory(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing ||
        event.shiftKey || event.ctrlKey || event.metaKey || event.altKey ||
        (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    const input = event.currentTarget;
    const { value, selectionStart, selectionEnd } = input;
    if (selectionStart !== selectionEnd) return;
    const up = event.key === 'ArrowUp';
    if (up ? value.slice(0, selectionStart).includes('\n') : value.slice(selectionEnd).includes('\n')) return;
    const text = savedHistory.history.navigate(up ? 'up' : 'down', value);
    if (text === null) return;
    event.preventDefault();
    aui.composer.setText(text);
    requestAnimationFrame(() => {
      const caret = up ? 0 : text.length;
      input.setSelectionRange(caret, caret);
    });
  }

  const todos = reportedTodos ?? parseTodos(state);
  return (
    <ThreadPrimitive.Root className="flex flex-col h-full bg-slate-950 text-slate-100 relative">
      <ThreadPrimitive.Viewport className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-4">
        <ThreadPrimitive.Empty>
          <div className="flex flex-col items-center justify-center min-h-[50vh] text-center max-w-md mx-auto space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shadow-xl">
              <Sparkles className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-100">Ready to chat with {agentName}</h2>
              <p className="text-xs text-slate-400 mt-1">
                Powered by GenAI Toolkit AUIP & AG-UI streaming protocol.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 w-full pt-4 text-left">
              <div className="bg-slate-900/60 border border-slate-800/80 p-3 rounded-xl text-xs text-slate-300">
                <span className="font-semibold text-indigo-400 block mb-0.5">⚡ Real-time Token Streaming</span>
                Stream assistant output incrementally over Server-Sent Events.
              </div>
              <div className="bg-slate-900/60 border border-slate-800/80 p-3 rounded-xl text-xs text-slate-300">
                <span className="font-semibold text-cyan-400 block mb-0.5">🧠 Reasoning</span>
                Inspect reasoning when the server emits it.
              </div>
              <div className="bg-slate-900/60 border border-slate-800/80 p-3 rounded-xl text-xs text-slate-300">
                <span className="font-semibold text-amber-400 block mb-0.5">🛠️ Tool & Sandbox Execution</span>
                Inspect tool names, execution parameters, and returned outcomes.
              </div>
            </div>
          </div>
        </ThreadPrimitive.Empty>

        <ThreadPrimitive.Messages
          components={{
            UserMessage,
            AssistantMessage,
          }}
        />

        <ThreadFiles url={backendUrl} token={token} threadId={threadId} eligible={fileEligible} uploads={uploads} artifacts={fileArtifacts} />
        {todos.length > 0 && <section aria-label="Agent todos" className="max-w-3xl mx-auto p-4 rounded-xl border border-slate-700 bg-slate-900">
          <h3 className="font-semibold text-sm mb-2">Plan</h3>
          <ul className="space-y-1 text-sm">{todos.map((todo, index) =>
            <li key={`${index}-${todo.content}`}><span className="text-cyan-400">{todo.status || 'pending'}</span> · {todo.content}</li>)}</ul>
        </section>}
        {subagents.length > 0 && <section aria-label="Delegated tasks" className="max-w-3xl mx-auto p-4 rounded-xl border border-slate-700 bg-slate-900">
          <h3 className="font-semibold text-sm mb-2">Delegated tasks</h3>
          <ul className="space-y-1 text-sm">{subagents.map((task) =>
            <li key={task.call_id}><span className="text-cyan-400">{task.status}</span> · {task.agent} {task.description}</li>)}</ul>
        </section>}
        {artifacts.length > 0 && <section aria-label="Artifacts" className="max-w-3xl mx-auto space-y-2">
          <h3 className="font-semibold text-sm">Artifacts</h3>
          {artifacts.map((artifact, index) => <details key={index} className="p-3 rounded-xl border border-slate-700 bg-slate-900">
            <summary className="cursor-pointer text-sm">{artifact.title || `Artifact ${index + 1}`} ({artifact.type})</summary>
            <pre className="mt-2 text-xs whitespace-pre-wrap break-words overflow-auto">{artifact.content}</pre>
          </details>)}
        </section>}
        {clarification && <section role="status" className="max-w-3xl mx-auto p-4 rounded-xl border border-amber-700 bg-amber-950/30">
          <h3 className="font-semibold text-amber-300">Clarification requested</h3>
          <p className="text-sm whitespace-pre-wrap">{clarification.question}</p>
          {clarification.context && <p className="text-xs text-slate-400 whitespace-pre-wrap mt-1">{clarification.context}</p>}
          {canResume && !readOnly ? <form className="mt-2 flex gap-2" onSubmit={(event) => {
            event.preventDefault();
            if (answer.trim()) void onResume(answer);
          }}>
            <label className="sr-only" htmlFor="clarification-answer">Clarification response</label>
            <input id="clarification-answer" value={answer} onChange={(event) => setAnswer(event.target.value)}
              className="flex-1 rounded bg-slate-900 p-2 text-sm" maxLength={16000}
              disabled={running || resuming} />
            <button type="submit" disabled={running || resuming || !answer.trim()} className="text-amber-300 disabled:opacity-40">Resume</button>
          </form> : <p className="text-xs text-slate-400 mt-2">This clarification cannot be resumed through this gateway.</p>}
        </section>}
        {error && <p role="alert" className="max-w-3xl mx-auto text-sm text-rose-300">{error}</p>}

        <ThreadPrimitive.If running>
          <div className="flex items-center gap-2 max-w-3xl mr-auto ml-11 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="animate-pulse">{agentName} is working… (the first response may take a few seconds while the agent starts)</span>
          </div>
        </ThreadPrimitive.If>
      </ThreadPrimitive.Viewport>

      {/* Composer Input Area */}
      <div className="p-4 md:px-8 border-t border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="max-w-3xl mx-auto">
          {readOnly && <p role="status" className="text-sm text-amber-300 mb-2">This thread cannot be resumed. Its completed messages are read-only; choose New to continue.</p>}
          {historyError && <p role="alert" className="text-sm text-amber-300 mb-2">{historyError}</p>}
          <ComposerPrimitive.Root onSubmit={rememberPrompt} className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-2 focus-within:border-indigo-500/80 focus-within:ring-1 focus-within:ring-indigo-500/40 transition-all shadow-lg">
            <ComposerPrimitive.Input
              placeholder={`Message ${agentName}...`}
              className="flex-1 bg-transparent border-none outline-none text-slate-100 placeholder-slate-500 px-3 py-2 text-sm resize-none"
              rows={1}
              disabled={readOnly || canResume || resuming}
              autoFocus={!readOnly && !canResume}
              onKeyDown={navigateHistory}
              aria-describedby="prompt-history-hint"
            />

            <ComposerPrimitive.Send onClick={rememberPrompt} className="bg-indigo-600 hover:bg-indigo-500 text-white p-2.5 rounded-xl transition-colors disabled:opacity-40 disabled:hover:bg-indigo-600 cursor-pointer">
              <Send className="w-4 h-4" />
            </ComposerPrimitive.Send>

            <ComposerPrimitive.Cancel className="bg-rose-600/80 hover:bg-rose-600 text-white p-2.5 rounded-xl transition-colors cursor-pointer">
              <Square className="w-4 h-4 fill-white" />
            </ComposerPrimitive.Cancel>
          </ComposerPrimitive.Root>
          <p id="prompt-history-hint" className="text-[11px] text-slate-500 text-center mt-2">
            Up/Down: prompt history · Shift+Enter: new line
          </p>

          <p className="text-[11px] text-slate-500 text-center mt-2 font-mono">
            Protocol: AG-UI (SSE) • Backend: {backendUrl}/agent
          </p>
        </div>
      </div>
    </ThreadPrimitive.Root>
  );
};
