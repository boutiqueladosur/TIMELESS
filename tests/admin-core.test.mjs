import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../admin-core.js');

describe('admin-core: bloqueo estricto por token', () => {
  it('rechaza liberación sin token o con token distinto y libera solo con el token activo', async () => {
    const lm = core.createLockManager();
    assert.equal(lm.isBusy(), false);

    const token = lm.acquire('saveProduct');
    assert.equal(typeof token, 'symbol');
    assert.equal(lm.isBusy(), true);
    assert.equal(lm.acquire('deleteImage'), null);

    assert.equal(lm.release(null), false);
    assert.equal(lm.release('saveProduct'), false);
    assert.equal(lm.release(Symbol('otro')), false);
    assert.equal(lm.isBusy(), true);

    assert.equal(lm.release(token), true);
    assert.equal(lm.isBusy(), false);

    await assert.rejects(
      () => lm.run('op1', async () => {
        assert.equal(lm.acquire('op2'), null);
        throw new Error('fallo controlado');
      }),
      /fallo controlado/
    );
    assert.equal(lm.isBusy(), false);
  });

  it('genera slugs y escapa HTML', () => {
    assert.equal(core.slugify('Bandolera Cuero Café #1'), 'bandolera-cuero-cafe-1');
    assert.equal(core.esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  });
});

