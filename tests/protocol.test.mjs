import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpAgent } from '@ag-ui/client';
import { availableHarnesses, normalizeUrl, parseCustomEvent, parseProfiles, parseSubagent, parseTasks, parseThreadDetail, parseThreadFile, parseThreadFiles, parseThreads, parseTodos, validFilename } from '../src/protocol.ts';

test('URL validation preserves a deployment prefix and rejects unsafe URL forms', () => {
  assert.equal(normalizeUrl(' https://example.test/gateway/ '), 'https://example.test/gateway');
  for (const url of ['javascript:alert(1)', 'https://user:pass@example.test', 'https://example.test/?token=x']) {
    assert.throws(() => normalizeUrl(url));
  }
});

test('task mappings only select discovered profiles with the matching harness', () => {
  const profiles = parseProfiles([
    { key: 'research', name: 'Research', harness: 'langchain', capabilities: { uploads: false } },
    { key: 'deep', name: 'Deep', harness: 'deerflow' },
  ]);
  const [task] = parseTasks([{ key: 'research-task', profiles: { langchain: 'research', deerflow: 'deep', other: 'research' } }]);
  assert.deepEqual(availableHarnesses(task, profiles), ['langchain', 'deerflow']);
  assert.equal(profiles[0].capabilities.uploads, false);
  assert.deepEqual(availableHarnesses(task, profiles.slice(0, 1)), ['langchain']);
});

test('custom events and state preserve an explicit clarification identifier', () => {
  assert.deepEqual(parseCustomEvent('artifact', { type: 'file', title: 'Result', content: '/outputs/result.md' }),
    { type: 'file', title: 'Result', content: '/outputs/result.md', language: '' });
  assert.deepEqual(parseCustomEvent('clarification', { question: 'Which year?' }), { question: 'Which year?', context: '' });
  assert.deepEqual(parseCustomEvent('clarification', { question: 'Which year?', interrupt_id: 'i1' }),
    { question: 'Which year?', context: '', interrupt_id: 'i1' });
  assert.equal(parseCustomEvent('clarification', { question: '' }), null);
  assert.deepEqual(parseTodos({ todos: [{ content: 'Research', status: 'in_progress' }, { invalid: true }] }),
    [{ content: 'Research', status: 'in_progress' }]);
});

test('profile discovery preserves LLM names and supports older servers without metadata', () => {
  const profiles = parseProfiles([
    { key: 'first', llm: 'selected-model@provider' },
    { key: 'second', llm: null },
    { key: 'legacy' },
    { key: 'invalid', llm: { name: 'not a string' } },
  ]);
  assert.deepEqual(profiles.map((profile) => profile.llm), ['selected-model@provider', null, null, null]);
});

test('thread details accept chronological text messages only for the selected id and profile', () => {
  const summary = { thread_id: 'thread/1', profile: 'research', created_at: 'a', updated_at: 'b', resumable: true };
  const messages = [{ role: 'user', content: 'Question' }, { role: 'assistant', content: 'Answer' }];
  assert.deepEqual(parseThreads([summary, { thread_id: 'invalid' }]), [summary]);
  assert.deepEqual(parseThreadDetail({ ...summary, messages }, summary).messages, messages);
  assert.throws(() => parseThreadDetail({ ...summary, profile: 'other', messages }, summary));
  assert.throws(() => parseThreadDetail({ ...summary, messages: [{ role: 'tool', content: 'bad' }] }, summary));
  assert.equal(parseThreadDetail({ ...summary, resumable: false, messages }, summary).resumable, false);
  const pending = { interrupt_id: 'i1', question: 'Which year?' };
  assert.deepEqual(parseThreadDetail({ ...summary, messages, pending_clarification: pending }, summary).pending_clarification, pending);
  assert.throws(() => parseThreadDetail({ ...summary, messages, pending_clarification: { question: 'missing id' } }, summary));
  assert.equal(parseThreads([{ ...summary, resumable: undefined }])[0].resumable, false);
});

test('thread files reject unsafe names, paths and malformed metadata', () => {
  const file = { filename: 'report.pdf', virtual_path: '/outputs/report.pdf', size: 12 };
  assert.deepEqual(parseThreadFiles([file]), [file]);
  assert.deepEqual(parseThreadFile({ ...file, virtual_path: '/uploads/report.pdf' }, 'uploads').filename, 'report.pdf');
  for (const name of ['../report', '.secret', 'a..b', 'file name', 'é.txt', 'x'.repeat(129)]) {
    assert.equal(validFilename(name), false);
  }
  assert.throws(() => parseThreadFiles([{ ...file, virtual_path: 'https://example.test/report.pdf' }]));
  assert.throws(() => parseThreadFiles([{ ...file, size: -1 }]));
});

test('delegated tasks require a call id and a known state', () => {
  assert.deepEqual(parseSubagent({ call_id: 'c1', status: 'running', agent: 'researcher', description: 'Find sources' }),
    { call_id: 'c1', status: 'running', agent: 'researcher', description: 'Find sources' });
  assert.equal(parseSubagent({ call_id: 'c1', status: 'success' }), null);
  assert.equal(parseSubagent({ status: 'finished' }), null);
});

test('real HttpAgent delivers server custom events to a persistent subscriber', async () => {
  const received = [];
  let request;
  const agent = new HttpAgent({
    url: 'https://example.test/agent?profile=research',
    threadId: 'thread-1',
    headers: { Authorization: 'Bearer test-token' },
    fetch: async (url, init) => {
      request = { url, init };
      const events = [
        { type: 'RUN_STARTED', threadId: 'thread-1', runId: 'run-1' },
        { type: 'CUSTOM', name: 'clarification', value: { question: 'Which year?' } },
        { type: 'CUSTOM', name: 'artifact', value: { type: 'text', content: 'report' } },
        { type: 'RUN_FINISHED', threadId: 'thread-1', runId: 'run-1' },
      ];
      return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''), {
        headers: { 'Content-Type': 'text/event-stream' },
      });
    },
  });
  const subscription = agent.subscribe({ onCustomEvent: ({ event }) => received.push(event.name) });
  await agent.runAgent({ runId: 'run-1' }, {});
  subscription.unsubscribe();
  assert.deepEqual(received, ['clarification', 'artifact']);
  assert.equal(request.url, 'https://example.test/agent?profile=research');
  assert.equal(new Headers(request.init.headers).get('authorization'), 'Bearer test-token');
  assert.equal(JSON.parse(request.init.body).threadId, 'thread-1');
});
