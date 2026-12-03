(() => {
  'use strict';

  const SUPABASE_URL = 'https://nfphzvcwxyfkbucwwlcx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS';
  const BUCKET = 'product-images';

  const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
  const UUID_RE = new RegExp(`^${UUID_PATTERN}$`, 'i');
  const STORAGE_OBJECT_RE = new RegExp(
    `^${UUID_PATTERN}/${UUID_PATTERN}\\.(?:jpg|jpeg|png|webp|avif)$`,
    'i'
  );

  let clientInstance = null;

  function getSupabaseClient(options = {}) {
    if (clientInstance) return clientInstance;
    const createClient = options.createClient || window.supabase?.createClient;
    if (typeof createClient !== 'function') {
      throw new Error('Supabase SDK no disponible.');
    }
    const authOptions = options.auth || { persistSession: true };
    clientInstance = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: authOptions });
    return clientInstance;
  }

  function createLockManager() {
    let activeLock = null;
    let seq = 0;

    return {
      isBusy() {
        return activeLock !== null;
      },
      owner() {
        return activeLock ? activeLock.owner : null;
      },
      acquire(ownerName = 'operation') {
        if (activeLock !== null) return null;
        const token = Symbol(String(ownerName || 'operation') + '_' + (++seq));
        activeLock = { owner: String(ownerName || 'operation'), token };
        return token;
      },
      release(token) {
        if (!activeLock || typeof token !== 'symbol') return false;
        if (activeLock.token !== token) return false;
        activeLock = null;
        return true;
      },
      async run(ownerName, fn) {
        const token = this.acquire(ownerName);
        if (token === null) {
          const err = new Error(`Operación en curso (${activeLock.owner}).`);
          err.code = 'LOCK_BUSY';
          throw err;
        }
        try {
          return await fn();
        } finally {
          this.release(token);
        }
      }
    };
  }

  const locks = createLockManager();

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  }[c]));

  const money = (v) => new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0
  }).format(Number(v) || 0);

  const slugify = (s) => String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);

  function parseStrictInt(raw) {
    if (raw === null || raw === undefined) return null;
    const str = String(raw).trim();
    if (!/^-?\d+$/.test(str)) return NaN;
    const num = Number(str);
    return Number.isSafeInteger(num) ? num : NaN;
  }

  function computeSaleFromPercent(rawNormal, rawPct) {
    if (rawPct === '' || rawPct === null || rawPct === undefined || String(rawPct).trim() === '') {
      return { valid: true, empty: true, salePrice: null, discountPercent: null, savings: 0 };
    }
    const normal = parseStrictInt(rawNormal);
    const pct = parseStrictInt(rawPct);

    if (normal === null || Number.isNaN(normal) || normal <= 0) {
      return { valid: false, reason: 'missing_normal', message: 'Ingresa primero el precio normal.' };
    }
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      return { valid: false, reason: 'invalid_percent', message: 'El descuento debe estar entre 0% y 100%.' };
    }

    const salePrice = Math.round(normal * (1 - pct / 100));
    const savings = Math.max(0, Math.round(normal - salePrice));
    return { valid: true, empty: false, salePrice, discountPercent: pct, savings };
  }

  function computePercentFromSale(rawNormal, rawSale) {
    if (rawSale === '' || rawSale === null || rawSale === undefined || String(rawSale).trim() === '') {
      return { valid: true, empty: true, salePrice: null, discountPercent: null, savings: 0 };
    }
    const normal = parseStrictInt(rawNormal);
    const sale = parseStrictInt(rawSale);

    if (normal === null || Number.isNaN(normal) || normal <= 0) {
      return { valid: false, reason: 'missing_normal', message: 'Ingresa primero el precio normal.' };
    }
    if (Number.isNaN(sale) || sale < 0 || sale > normal) {
      return {
        valid: false,
        reason: 'invalid_sale',
        message: 'El precio de oferta debe estar entre $0 y el precio normal.'
      };
    }

    const discountPercent = Math.round((1 - sale / normal) * 100);
    const savings = Math.max(0, Math.round(normal - sale));
    return { valid: true, empty: false, salePrice: sale, discountPercent, savings };
  }

  function filterProducts(products, query = '', filter = 'all') {
    const q = String(query || '').toLowerCase().trim();
    const f = filter || 'all';
    return (products || []).filter((p) => {
      const text = `${p.name || ''} ${p.sku || ''}`.toLowerCase();
      const low = (p.stock ?? 0) <= (p.low_stock_threshold ?? 3);
      const matchQuery = !q || text.includes(q);
      const matchFilter =
        f === 'all' ||
        (f === 'active' && Boolean(p.is_active)) ||
        (f === 'inactive' && !p.is_active) ||
        (f === 'low' && low);
      return matchQuery && matchFilter;
    });
  }

  function calculateStockMovement(stock, operation, rawQuantity) {
    const current = parseStrictInt(stock), quantity = parseStrictInt(rawQuantity);
    if(!Number.isSafeInteger(current)||current<0)return {valid:false,message:'No se pudo determinar el stock actual.'};
    if(!['entry','unavailable'].includes(operation))return {valid:false,message:'Selecciona una operación válida.'};
    if(String(rawQuantity??'').trim()==='')return {valid:false,message:'Ingresa las unidades que deseas mover.'};
    if(!Number.isSafeInteger(quantity)||quantity<1||quantity>10000)return {valid:false,message:'Ingresa una cantidad entera entre 1 y 10.000.'};
    const delta=operation==='entry'?quantity:-quantity, result=current+delta;
    if(result<0)return {valid:false,message:'No puedes descontar más unidades que las disponibles.'};
    if(!Number.isSafeInteger(result))return {valid:false,message:'El stock resultante no es válido.'};
    return {valid:true,current,quantity,delta,result};
  }

  function computeCatalogStats(products) {
    const list = products || [];
    return {
      total: list.length,
      active: list.filter((p) => Boolean(p.is_active)).length,
      stock: list.reduce((acc, p) => acc + (Number(p.stock) || 0), 0),
      low: list.filter((p) => (p.stock ?? 0) <= (p.low_stock_threshold ?? 3)).length
    };
  }

  function isValidUuid(value) {
    return UUID_RE.test(String(value || '').trim());
  }

  function storagePathFromUrl(url, supabaseUrl = SUPABASE_URL, bucket = BUCKET) {
    if (!url || typeof url !== 'string') return null;
    try {
      const parsed = new URL(url);
      const origin = new URL(supabaseUrl).origin;
      const prefix = `/storage/v1/object/public/${bucket}/`;
      if (parsed.origin !== origin || !parsed.pathname.startsWith(prefix)) return null;
      const decoded = decodeURIComponent(parsed.pathname.slice(prefix.length));
      if (decoded.includes('..') || decoded.includes('\\')) return null;
      return STORAGE_OBJECT_RE.test(decoded) ? decoded : null;
    } catch {
      return null;
    }
  }

  function safeSocialUrl(value, network) {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed) return false;
    try {
      const u = new URL(trimmed);
      const validHost = u.hostname === `${network}.com` || u.hostname === `www.${network}.com`;
      const hasControlChars = /[\r\n\t]/.test(trimmed);
      return (
        !hasControlChars &&
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        validHost
      );
    } catch {
      return false;
    }
  }

  function clampHeroSize(value, fallback = 4.2) {
    if (value === '' || value === null || value === undefined) return fallback;
    if (typeof value === 'string' && value.trim() === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(6, Math.max(2.8, Math.round(num * 10) / 10));
  }

  const coreApi = {
    SUPABASE_URL,
    SUPABASE_KEY,
    BUCKET,
    UUID_PATTERN,
    UUID_RE,
    STORAGE_OBJECT_RE,
    getSupabaseClient,
    createLockManager,
    locks,
    esc,
    money,
    slugify,
    computeSaleFromPercent,
    computePercentFromSale,
    filterProducts,
    computeCatalogStats,
    calculateStockMovement,
    isValidUuid,
    storagePathFromUrl,
    safeSocialUrl,
    clampHeroSize
  };

  if (typeof window !== 'undefined') {
    window.TimelessCore = coreApi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = coreApi;
  }
})();

