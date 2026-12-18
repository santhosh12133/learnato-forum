import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

test('forum search, validation and vote order with the in-memory store', { timeout: 15000 }, async t => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../index.js', import.meta.url))], {
    env: { ...process.env, PORT: '0', USE_MOCK_DB: 'true', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(() => child.kill());
  const lines = createInterface({ input: child.stdout });
  const [ready] = await once(lines, 'line');
  const port = ready.match(/listening on port (\d+)/)?.[1];
  assert.ok(port, ready);
  const api = 'http://127.0.0.1:' + port + '/api/posts';
  const submit = title => fetch(api, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content: 'Test content' })
  });
  const bad = await submit('   ');
  assert.equal(bad.status, 400);
  assert.ok((await bad.json()).error);
  const first = await (await submit('C++ [guide]')).json();
  await submit('Cooking');
  await fetch(api + '/' + first._id + '/upvote', { method: 'POST' });
  for (const path of ['?q=C%2B%2B', '/similar?q=%5B']) {
    const result = await (await fetch(api + path)).json();
    assert.deepEqual(result.map(p => p._id), [first._id]);
  }
  const sorted = await (await fetch(api + '?sort=votes')).json();
  assert.deepEqual(sorted.map(p => p.votes), [1, 0]);
});
