import assert from 'node:assert/strict';
import test from 'node:test';

import { isSubagent } from '../index.js';

function contextWithHeaders(headers) {
  return {
    get(name) {
      if (name !== 'sessions') return undefined;
      return {
        get(id) {
          const header = headers[id];
          return header === undefined ? undefined : { header };
        },
      };
    },
  };
}

test('DSH 0.4 agents expose only id; the live Session header decides origin', () => {
  const ctx = contextWithHeaders({
    parent: { origin: undefined, delegationDepth: 0 },
    child: { origin: 'subagent', delegationDepth: 1 },
    nested: { delegationDepth: 2 },
  });

  assert.equal(isSubagent(ctx, { id: 'parent' }), false);
  assert.equal(isSubagent(ctx, { id: 'child' }), true);
  assert.equal(isSubagent(ctx, { id: 'nested' }), true);
});

test('the DSH 0.3 agent.session.header shape still works', () => {
  const ctx = { get() { throw new Error('sessions service unavailable'); } };
  assert.equal(isSubagent(ctx, { id: 'old-child', session: { header: { origin: 'subagent' } } }), true);
  assert.equal(isSubagent(ctx, { id: 'old-parent', session: { header: { delegationDepth: 0 } } }), false);
});

test('a missing header safely behaves as a user-facing agent', () => {
  assert.equal(isSubagent(contextWithHeaders({}), { id: 'missing' }), false);
  assert.equal(isSubagent({}, undefined), false);
});
