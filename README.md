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

Each new conversation uses a new AG-UI thread ID. Changing profile/server,
reconnecting, choosing **New**, or opening another thread starts a different
local conversation and cancels an active run.

When a profile advertises `capabilities.thread_history: true`, the client shows
the server's thread list (`GET /api/v1/auip/threads`); **Refresh** reloads it.
Opening a thread retrieves `GET /api/v1/auip/threads/{id}`, restores its
completed user/assistant text messages, selects its locked profile and resumes
through `/agent` with the same thread ID. Reasoning, tool calls and in-flight
turns are not restored. Failed or interrupted threads marked `resumable: false`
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
`clarification`; artifact content is shown as text and clarification is
displayed with a warning. Event production by both harnesses and clarification
resume are not verified. Sending a normal message is not a guaranteed interrupt
resume. There are no upload, artifact download, or HITL resume controls because
the server does not currently expose those contracts. To implement them, the
server needs advertised capabilities and documented, authorized endpoints and
payloads, an artifact retrieval contract, and an interrupt/resume contract.
It must also propagate todo state via AG-UI snapshots/deltas to populate the
plan panel.

## Checks

```bash
npm test       # Node 22.6+ with TypeScript stripping, or Node 24+
npm run lint
npm run build
```
