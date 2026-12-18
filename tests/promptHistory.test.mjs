import test from 'node:test';
import assert from 'node:assert/strict';
import { PromptHistory, PROMPT_HISTORY_KEY } from '../src/promptHistory.ts';

function storage(initial = null) {
  let value = initial;
  return {
    getItem(key) { assert.equal(key, PROMPT_HISTORY_KEY); return value; },
    setItem(key, text) { assert.equal(key, PROMPT_HISTORY_KEY); value = text; },
  };
}

test('submitted prompts persist across instances without blanks or consecutive duplicates', () => {
  const disk = storage();
  const history = new PromptHistory();
  for (const prompt of ['First', 'First', '  ', 'Second\nline']) history.remember(prompt, disk);
  const reloaded = new PromptHistory();
  reloaded.load(disk);
  assert.deepEqual(reloaded.entries, ['First', 'Second\nline']);
  assert.equal(reloaded.navigate('up', ''), 'Second\nline');
});

test('history traverses both directions, stops at oldest and restores the unsent draft', () => {
  const history = new PromptHistory();
  history.load(storage(JSON.stringify(['First', 'Second'])));
  assert.equal(history.navigate('down', 'Draft'), null);
  assert.equal(history.navigate('up', 'Draft'), 'Second');
  assert.equal(history.navigate('up', 'Second'), 'First');
  assert.equal(history.navigate('up', 'First'), 'First');
  assert.equal(history.navigate('down', 'First'), 'Second');
  assert.equal(history.navigate('down', 'Second'), 'Draft');
  assert.equal(history.navigate('down', 'Draft'), null);
});

test('editing a recalled prompt resets browsing and preserves the edited draft', () => {
  const history = new PromptHistory();
  history.load(storage('["First","Second"]'));
  history.navigate('up', '');
  assert.equal(history.navigate('down', 'Edited'), null);
  assert.equal(history.navigate('up', 'Edited'), 'Second');
  assert.equal(history.navigate('down', 'Second'), 'Edited');
});

test('history keeps only the latest 100 prompts and resets browsing on submission', () => {
  const history = new PromptHistory();
  const disk = storage();
  for (let i = 0; i < 105; i++) history.remember(`Prompt ${i}`, disk);
  assert.equal(history.entries.length, 100);
  assert.equal(history.entries[0], 'Prompt 5');
  history.navigate('up', 'Draft');
  history.remember('Sent', disk);
  assert.equal(history.navigate('down', ''), null);
  assert.equal(history.navigate('up', ''), 'Sent');
});

test('corrupt and inaccessible storage report errors; failed writes retain in-memory history', () => {
  const history = new PromptHistory();
  for (const raw of ['bad json', '{}', '[1]']) assert.throws(() => history.load(storage(raw)));
  assert.throws(() => history.load({ getItem() { throw new Error('Denied'); } }), /Denied/);
  assert.throws(() => history.remember('Question', { setItem() { throw new Error('Quota'); } }), /Quota/);
  assert.equal(history.navigate('up', ''), 'Question');
});
