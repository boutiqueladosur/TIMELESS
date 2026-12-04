import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../admin-core.js');

describe('site-content: redes sociales y tamaño de portada', () => {
  it('valida enlaces sociales seguros', () => {
    assert.equal(core.safeSocialUrl('https://www.instagram.com/timeless_tmc/', 'instagram'), true);
    assert.equal(core.safeSocialUrl('https://facebook.com/timeless', 'facebook'), true);
    assert.equal(core.safeSocialUrl('http://www.instagram.com/timeless_tmc/', 'instagram'), false);
    assert.equal(core.safeSocialUrl('https://user:pass@www.facebook.com/x', 'facebook'), false);
  });

  it('acota tamaño del titular y maneja vacíos o valores no numéricos', () => {
    assert.equal(core.clampHeroSize(''), 4.2);
    assert.equal(core.clampHeroSize(null), 4.2);
    assert.equal(core.clampHeroSize('NaN'), 4.2);
    assert.equal(core.clampHeroSize('1.2'), 2.8);
    assert.equal(core.clampHeroSize('9.5'), 6);
    assert.equal(core.clampHeroSize('4.56'), 4.6);
  });
});

