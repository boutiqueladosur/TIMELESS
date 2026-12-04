import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../admin-core.js');

describe('admin-images: rutas UUID en storage', () => {
  it('acepta ruta válida con UUID de producto y UUID de archivo', () => {
    const url = 'https://nfphzvcwxyfkbucwwlcx.supabase.co/storage/v1/object/public/product-images/9418d6d0-8335-4668-8d17-264250ada776/28b6ea1f-8f66-4bbd-9a1b-fa47dda5ad6a.webp';
    assert.equal(
      core.storagePathFromUrl(url),
      '9418d6d0-8335-4668-8d17-264250ada776/28b6ea1f-8f66-4bbd-9a1b-fa47dda5ad6a.webp'
    );
  });

  it('rechaza traversal, dominios externos o segmentos no UUID', () => {
    assert.equal(
      core.storagePathFromUrl('https://nfphzvcwxyfkbucwwlcx.supabase.co/storage/v1/object/public/product-images/9418d6d0-8335-4668-8d17-264250ada776/../28b6ea1f-8f66-4bbd-9a1b-fa47dda5ad6a.webp'),
      null
    );
    assert.equal(
      core.storagePathFromUrl('https://otra-url.example/storage/v1/object/public/product-images/9418d6d0-8335-4668-8d17-264250ada776/28b6ea1f-8f66-4bbd-9a1b-fa47dda5ad6a.webp'),
      null
    );
  });
});

