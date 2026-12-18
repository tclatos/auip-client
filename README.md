# AUIP Web Client

React client for the genai-tk AUIP server's **AG-UI** endpoint. It streams text,
reasoning, and tool calls and displays artifact and clarification custom events
when received. An AG-UI state snapshot/delta containing `todos` is shown as a
plan; the current server's bridge does not yet send this state.

## Run

Start the server in genai-tk, for example `uv run cli auip serve --port 8000`.
In this directory:

```bash
npm install
npm run dev
```

Open http://localhost:5173. The default server is `http://localhost:8000`;
set `VITE_AUIP_URL` before starting/building Vite to change the default, or use
**Server settings** to connect to a different HTTP(S) URL (including a path
prefix). The last URL is stored in browser local storage. An optional bearer
token is held only in page memory and sent to discovery and streaming requests,
not stored or put in URLs. Use HTTPS for tokens and configure server CORS to
allow the client origin and Authorization header. The current server does not
provide authentication. Never use a token with an untrusted server URL.

## Selection and protocol

The client discovers `/health` and `/profiles`. An optional `/tasks` catalog
provides task presets: each task's `profiles` maps harness names to profile
keys. Only mappings matching a discovered profile and harness are selectable.
The client sends the mapped profile key to `/agent?profile=...`; task metadata
is informational and is not sent or applied separately. Without `/tasks`,
profile selection still works. Optional boolean profile `capabilities` are
displayed, but do not imply unsupported API endpoints exist.
The selected profile's `llm` identifier is displayed beside the profile selector;
older servers without this metadata show **Not reported by server**.

Submitted prompts are kept in browser local storage (the latest 100 entries,
with consecutive duplicates omitted), across conversations and page reloads.
Use **Up/Down** in the message box to recall them and return to your unsent draft.
In multiline text, history navigation only applies on the first/last line;
Shift+Enter still inserts a newline. History is local to this browser origin,
not synced or sent to the server until you submit a recalled prompt. Prompts
are stored unencrypted on the user's disk by the browser; avoid sensitive
content on shared devices. Clear the `auip-prompt-history` local storage key
using browser developer tools to remove it. Private browsing or browser storage
cleanup may discard it. Storage failures are displayed without preventing chat.

Each new conversation uses a new AG-UI thread ID. Changing profile/server,
reconnecting, choosing **New**, or opening another thread starts a different
local conversation and cancels an active run.

When a profile advertises `capabilities.thread_history: true`, the client shows
the server's thread list (`GET /api/v1/auip/threads`); **Refresh** reloads it.
Opening a thread retrieves `GET /api/v1/auip/threads/{id}`, restores its
completed user/assistant text messages, selects its locked profile and resumes
through `/agent` with the same thread ID. Reasoning, tool calls and in-flight
turns are not restored. Failed or unsupported-interruption threads marked `resumable: false`
remain readable but cannot be resumed; choose **New**. Missing resumability
information is treated as read-only. Concurrent turns or profile mismatches
can fail with HTTP 409. Threads for profiles without this capability cannot be
opened. After an error or cancellation, refresh and reopen the thread to retrieve
its current resumability status.

History is opt-in on the server, process-local and lost on restart. The current
server has no authentication or ownership checks: all callers can see and use
all threads. Enable it **only on a trusted local server**. Without advertised
support the history controls are hidden; the server creates a harness per HTTP
request and cross-turn checkpointer continuity is not guaranteed. Local messages
do not prove the agent remembers previous turns.

The server's `/agent` expects AG-UI `RunAgentInput` and emits AG-UI SSE.
The canonical `/api/v1/auip/stream` instead accepts `{message, profile,
thread_id}` and emits different AUIP events; it is not interchangeable with
the assistant-ui AG-UI adapter and is not used here.

The current bridge can emit `CUSTOM` events named `artifact` and
`clarification`; artifact content is shown as text. For supported LangChain question
interrupts and DeerFlow clarifications, the client displays a response form. LangChain resumes its checkpoint; DeerFlow
continues with a new message. Reopening a pending thread restores the form.
The request waits for the full result rather than streaming it. DeerFlow's
structured forms are displayed as text; approval/action interrupts and
simultaneous interrupts are not supported. Successful `write_todos` calls populate
the plan panel, and
delegated `task` calls appear as running or finished. These views are transient,
are not restored from history, and require the selected profile to enable the
relevant tools. “Finished” does not mean the delegated task succeeded.

### Thread files

When a profile advertises `uploads` or `artifacts`, the **Thread files** panel
offers the corresponding controls. File endpoints require both server history
and file support enabled, and a completed, idle, resumable thread. Start a turn
first, then refresh the thread list and reopen it to use the controls. Uploads
use `PUT /api/v1/auip/threads/{id}/uploads/{filename}` with raw bytes; include
the returned `/uploads/...` path in your next message: files are not implicitly
attached. Reusing a name overwrites that thread's upload; non-UTF-8 data is
stored base64-encoded in agent state. Use **Refresh output files** to list and download server-side
`/outputs/` artifacts. File names use ASCII letters, numbers, dot, underscore
and hyphen, start with a letter or number, and cannot contain `..`.
The server enforces upload size and count limits. Files are held in graph
state, not read from the host filesystem. A durable checkpointer may retain
files and earlier versions after restart. Access shares history's unauthenticated
trusted-local-use limitation. Failed or busy threads can reject operations with
HTTP 409.

## Checks

```bash
npm test       # Node 22.6+ with TypeScript stripping, or Node 24+
npm run lint
npm run build
```
