import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../admin-core.js');

describe('admin-security: UUIDs y cliente único', () => {
  it('valida UUIDs y rechaza cadenas inválidas', () => {
    assert.equal(core.isValidUuid('9418d6d0-8335-4668-8d17-264250ada776'), true);
    assert.equal(core.isValidUuid('no-es-uuid'), false);
    assert.equal(core.isValidUuid(''), false);
  });

  it('retorna siempre la misma instancia de cliente Supabase', () => {
    let calls = 0;
    const mockCreate = () => ({ id: ++calls });
    const a = core.getSupabaseClient({ createClient: mockCreate });
    const b = core.getSupabaseClient({ createClient: mockCreate });
    assert.equal(a, b);
    assert.equal(calls, 1);
  });
});

