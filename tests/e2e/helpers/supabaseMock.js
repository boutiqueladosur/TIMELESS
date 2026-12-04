import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SUPABASE_HOST = 'https://nfphzvcwxyfkbucwwlcx.supabase.co';
export const SUPABASE_CDN_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0';
export const AUTH_STORAGE_KEY = 'sb-nfphzvcwxyfkbucwwlcx-auth-token';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_SDK_CANDIDATES = [
  path.resolve(__dirname, '../vendor/supabase-js.global.js'),
  path.resolve(__dirname, '../../../node_modules/@supabase/supabase-js/dist/umd/supabase.js')
];

function resolveLocalSupabaseSdk() {
  for (const candidate of LOCAL_SDK_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf8');
    }
  }
  return null;
}

function wantsSingleObject(req) {
  const accept = (req.headers()['accept'] || '').toLowerCase();
  return accept.includes('application/vnd.pgrst.object+json');
}

export function buildJwt(payloadObj) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  return `${header}.${payload}.sig`;
}

export async function installSupabaseMocks(page, options = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const role = options.role || 'admin';
  const userId = options.userId || '11111111-1111-4111-8111-111111111111';
  const email = options.email || 'admin@timelesstco.cl';
  const initialAuth = options.authenticated !== false;
  const initialAal = options.aal || 'aal2';
  const localSdkBody = resolveLocalSupabaseSdk();

  const state = {
    otherSessionsRevoked:0,
    recoveryRequests:[], passwordUpdates:0,
    factors: options.mfaFactors || [{id:'22222222-2222-4222-8222-222222222222',factor_type:'totp',status:'verified'}],
    challengedFactors:[],
    inventoryMovements: [],
    authenticated: initialAuth,
    aal: initialAal,
    tokenSeq: 1,
    products: options.products || [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        category_id: null,
        sku: 'TLC-001',
        slug: 'bandolera-sur-tlc-001',
        name: 'Bandolera Sur',
        description: 'Cuero liso',
        price_clp: 45000,
        sale_price_clp: null,
        stock: 5,
        low_stock_threshold: 3,
        is_active: true,
        is_featured: false,
        material: 'Cuero',
        color: 'Negro',
        dimensions: '24x18x8',
        compartments: '2 cierres',
        product_images: [
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            image_url: `${SUPABASE_HOST}/storage/v1/object/public/product-images/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc.webp`,
            thumb_url: `${SUPABASE_HOST}/storage/v1/object/public/product-images/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc.webp`,
            catalog_url: `${SUPABASE_HOST}/storage/v1/object/public/product-images/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc.webp`,
            detail_url: `${SUPABASE_HOST}/storage/v1/object/public/product-images/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc.webp`,
            sort_order: 0,
            is_primary: true
          }
        ]
      }
    ],
    categories: options.categories || [{ id: 'cat-1', name: 'Bandoleras', is_active: true, sort_order: 1 }],
    whatsapp: options.whatsapp || '56935707722',
    siteContent: options.siteContent || {
      id: 1,
      content: {
        hero_title: 'Eslogan inicial',
        instagram: 'https://www.instagram.com/timeless_tmc/',
        facebook: 'https://www.facebook.com/profile.php?id=1383134891558369'
      },
      previous_content: {
        hero_title: 'Eslogan anterior',
        instagram: 'https://www.instagram.com/timeless_tmc/',
        facebook: 'https://www.facebook.com/profile.php?id=1383134891558369'
      },
      updated_at: '2026-12-01T10:00:00.000Z'
    },
    failStorageUpload: Boolean(options.failStorageUpload),
    failStorageRemove: Boolean(options.failStorageRemove),
    delayProductPatchMs: Number(options.delayProductPatchMs || 0),
    productPatchCount: 0,
    uploadedObjects: [],
    removedObjects: []
  };

  const makeSession = () => {
    const token = buildJwt({
      sub: userId,
      email,
      app_metadata: { role },
      aal: state.aal,
      exp: nowSec + 3600,
      ver: state.tokenSeq
    });
    return {
      access_token: token,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: nowSec + 3600,
      refresh_token: `refresh-${state.tokenSeq}`,
      user: {
        id: userId,
        email,
        app_metadata: { role },
        aud: 'authenticated', factors: state.factors
      }
    };
  };

  await page.addInitScript(
    ({ key, session }) => {
      if (sessionStorage.getItem('__timeless_e2e_seeded__')) return;
      sessionStorage.setItem('__timeless_e2e_seeded__', '1');
      if (session) {
        localStorage.setItem(key, JSON.stringify(session));
      } else {
        localStorage.removeItem(key);
      }
    },
    { key: AUTH_STORAGE_KEY, session: initialAuth ? makeSession() : null }
  );

  await page.route('**/*', async (route) => {
    const req = route.request();
    const rawUrl = req.url();
    const isLocal =
      new URL(rawUrl).origin === 'http://localhost:4173' ||
      new URL(rawUrl).origin === 'http://127.0.0.1:4173' ||
      rawUrl.startsWith('data:') ||
      rawUrl.startsWith('blob:');
    const isSupabase = new URL(rawUrl).origin === SUPABASE_HOST;
    const isSdkCdn = rawUrl === SUPABASE_CDN_URL;

    if (isSdkCdn) {
      if (!localSdkBody) {
        return route.abort('failed');
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: localSdkBody
      });
    }

    if (!isLocal && !isSupabase) {
      return route.abort('blockedbyclient');
    }
    if (!isSupabase) {
      return route.continue();
    }

    const url = new URL(rawUrl);
    const method = req.method();
    const pathName = url.pathname;
    const singleObj = wantsSingleObject(req);

    if(pathName==='/auth/v1/recover'&&method==='POST'){
      state.recoveryRequests.push({email:JSON.parse(req.postData()||'{}').email,redirect:url.searchParams.get('redirect_to')});
      return route.fulfill({status:200,json:{}});
    }
    if (pathName.includes('/auth/v1/token')) {
      if (options.loginShouldFail) {
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid_grant' }) });
      }
      state.authenticated = true;
      state.tokenSeq += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeSession()) });
    }

    if (pathName.includes('/auth/v1/logout')) {
      if(url.searchParams.get('scope')==='others'){state.otherSessionsRevoked++;return route.fulfill({status:204,body:''});}
      state.authenticated = false;
      return route.fulfill({ status: 204, body: '' });
    }

    if (pathName.includes('/auth/v1/user')) {
      if (!state.authenticated) {
        return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      }
      if(method==='PUT'){if(state.aal!=='aal2')return route.fulfill({status:403,json:{message:'MFA required'}});state.passwordUpdates++;}
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeSession().user) });
    }

    if (pathName.includes('/auth/v1/factors/aal')) {
      if (!state.authenticated) {
        return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          current_level: state.aal,
          next_level: 'aal2',
          current_authentication_methods: []
        })
      });
    }

    if (pathName.includes('/auth/v1/factors')) {
      if (!state.authenticated) {
        return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthorized' }) });
      }
      if(method==='POST'&&pathName.endsWith('/factors')){
        if(state.aal!=='aal2')return route.fulfill({status:403,json:{message:'MFA required'}});
        const factor={id:'44444444-4444-4444-8444-444444444444',factor_type:'totp',status:'unverified',friendly_name:'Respaldo'};
        state.factors.push(factor);
        return route.fulfill({status:200,json:{...factor,totp:{qr_code:'data:image/svg+xml;base64,PHN2Zy8+',secret:'MOCK_ONLY'}}});
      }
      if(method==='DELETE'){
        state.factors=state.factors.filter(f=>f.id!==pathName.split('/').at(-1));
        return route.fulfill({status:200,json:{}});
      }
      if (method === 'POST' && pathName.endsWith('/challenge')) {state.challengedFactors.push(pathName.split('/').at(-2));return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:'mock-challenge',expires_at:nowSec+300})});}
      if (method === 'POST' && pathName.endsWith('/verify')) {
        const body = JSON.parse(req.postData() || '{}');
        if (!body.code || String(body.code).length !== 6) {
          return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ message: 'Invalid code' }) });
        }
        state.aal = 'aal2';
        const factor=state.factors.find(f=>f.id===pathName.split('/').at(-2));if(factor)factor.status='verified';
        state.tokenSeq += 1;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(makeSession()) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(options.mfaFactors || [{ id: 'factor-1', factor_type: 'totp', status: 'verified' }])
      });
    }

    if(pathName.endsWith('/rest/v1/inventory_movements')&&method==='POST'){
      if(!state.authenticated||role!=='admin'||state.aal!=='aal2')return route.fulfill({status:403,json:{message:'Access denied'}});
      const body=JSON.parse(req.postData()||'{}'),p=state.products.find(p=>p.id===body.product_id),delta=body.quantity_delta;
      if(!p||!Number.isSafeInteger(delta)||!delta||p.stock+delta<0)return route.fulfill({status:400,json:{message:'Invalid stock'}});
      p.stock+=delta;state.inventoryMovements.push(body);
      return route.fulfill({status:201,body:''});
    }
    if (pathName.includes('/rest/v1/products')) {
      if (method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state.products) });
      }
      if (method === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const created = {
          id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          stock: 0,
          low_stock_threshold: 3,
          product_images: [],
          ...body
        };
        state.products.unshift(created);
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(singleObj ? created : [created])
        });
      }
      if (method === 'PATCH') {
        state.productPatchCount += 1;
        if (state.delayProductPatchMs > 0) {
          await new Promise((r) => setTimeout(r, state.delayProductPatchMs));
        }
        const body = JSON.parse(req.postData() || '{}');
        const idEq = (url.searchParams.get('id') || '').replace(/^eq\./, '');
        let updatedRow = null;
        state.products = state.products.map((p) => {
          if (p.id === idEq) {
            updatedRow = { ...p, ...body };
            return updatedRow;
          }
          return p;
        });
        const payload = singleObj ? (updatedRow || null) : (updatedRow ? [updatedRow] : []);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
      }
    }

    if (pathName.includes('/rest/v1/categories')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state.categories) });
    }

    if (pathName.includes('/rest/v1/store_settings')) {
      const row = { id: 1, whatsapp_number: state.whatsapp };
      if (method === 'PATCH') {
        const body = JSON.parse(req.postData() || '{}');
        if (body.whatsapp_number) state.whatsapp = body.whatsapp_number;
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(singleObj ? { id: 1, whatsapp_number: state.whatsapp } : [{ id: 1, whatsapp_number: state.whatsapp }])
      });
    }

    if (pathName.includes('/rest/v1/product_images')) {
      if (method === 'GET') {
        const rows = state.products.flatMap((p) =>
          (p.product_images || []).map((img) => ({ ...img, product_id: p.id }))
        );
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
      }
      if (method === 'POST') {
        const body = JSON.parse(req.postData() || '{}');
        const row = {
          id: `eeeeeeee-eeee-4eee-8eee-${String(state.uploadedObjects.length).padStart(12, '0')}`,
          ...body
        };
        state.products = state.products.map((p) =>
          p.id === body.product_id ? { ...p, product_images: [...(p.product_images || []), row] } : p
        );
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(singleObj ? row : [row])
        });
      }
      if (method === 'PATCH') {
        const body = JSON.parse(req.postData() || '{}');
        const idEq = (url.searchParams.get('id') || '').replace(/^eq\./, '');
        let updated = null;
        state.products = state.products.map((p) => ({
          ...p,
          product_images: (p.product_images || []).map((img) => {
            if (img.id === idEq) {
              updated = { ...img, ...body };
              return updated;
            }
            return img;
          })
        }));
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(singleObj ? updated : (updated ? [updated] : []))
        });
      }
      if (method === 'DELETE') {
        const idEq = (url.searchParams.get('id') || '').replace(/^eq\./, '');
        const deleted = [];
        state.products = state.products.map((p) => ({
          ...p,
          product_images: (p.product_images || []).filter((img) => {
            if (img.id === idEq) {
              deleted.push({ id: img.id });
              return false;
            }
            return true;
          })
        }));
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(deleted) });
      }
    }

    if (pathName.includes('/rest/v1/rpc/set_product_primary_image')) {
      const { p_product_id, p_image_id } = JSON.parse(req.postData() || '{}');
      state.products = state.products.map((p) =>
        p.id !== p_product_id
          ? p
          : {
              ...p,
              product_images: (p.product_images || []).map((img) => ({
                ...img,
                is_primary: img.id === p_image_id
              }))
            }
      );
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }

    if (pathName === '/rest/v1/rpc/get_site_content_previous') {
      const allowed = state.authenticated && role === 'admin' && state.aal === 'aal2';
      return route.fulfill({status: allowed ? 200 : state.authenticated ? 403 : 401, contentType:'application/json', body:JSON.stringify(allowed ? state.siteContent.previous_content ?? null : {code:'42501',message:'Acceso denegado: se requiere rol admin y MFA aal2'})});
    }

    if (pathName.includes('/rest/v1/site_content')) {
      if (method === 'GET') {
        const columns = (url.searchParams.get('select') || '*').split(',');
        if (columns.includes('*') || columns.includes('previous_content')) return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({code:'42501',message:'Direct history read denied'})});
        const row = Object.fromEntries(columns.map(k => [k, state.siteContent[k]]));
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(singleObj ? row : [row])});
      }
      if (method === 'PATCH') {
        if (!state.authenticated || role !== 'admin' || state.aal !== 'aal2') return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({code:'42501',message:'Access denied'})});
        const body = JSON.parse(req.postData() || '{}');
        if (url.searchParams.get('updated_at') !== 'eq.' + state.siteContent.updated_at) return route.fulfill({status:200,contentType:'application/json',body:'[]'});
        state.siteContent = {
          ...state.siteContent,
          previous_content: state.siteContent.content,
          content: body.content || state.siteContent.content,
          updated_at: body.updated_at || new Date().toISOString()
        };
        const out = { id: 1, updated_at: state.siteContent.updated_at };
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(singleObj ? out : [out])
        });
      }
    }

    if (pathName.includes('/storage/v1/object/')) {
      // A storage GET represents image bytes, never an upload JSON response.
      if (method === 'GET' && pathName.includes('/public/product-images/')) {
        return route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')});
      }
      if (method === 'POST') {
        if (state.failStorageUpload) {
          return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Upload error' }) });
        }
        state.uploadedObjects.push(pathName);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: pathName }) });
      }
      if (method === 'DELETE') {
        if (state.failStorageRemove) {
          return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Remove error' }) });
        }
        const body = JSON.parse(req.postData() || '{"prefixes":[]}');
        state.removedObjects.push(...(body.prefixes || []));
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body.prefixes || []) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: 'ok' }) });
    }

    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: `Unmocked endpoint: ${method} ${pathName}` })
    });
  });

  return state;
}

