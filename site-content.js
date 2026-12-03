(() => {
  'use strict';

  const core = window.TimelessCore;
  if (!core && document.getElementById('site-edit')) {
    console.error('TimelessCore no está cargado antes de site-content.js.');
    return;
  }

  const fields = [
    ['announcement', 'Aviso superior', '.announcement', 100],
    ['nav_collection', 'Menú colección', '.nav-links a:first-child', 20],
    ['nav_story', 'Menú nuestra esencia', '.nav-links a:last-child', 20],
    ['hero_label', 'Etiqueta de portada', '.hero-identity .eyebrow', 60],
    ['hero_title', 'Eslogan comercial', '#hero-commercial-slogan', 80],
    ['hero_text', 'Texto de portada', '#hero-commercial-text', 180],
    ['benefit_title', 'Título atención', '.benefit strong', 45],
    ['benefit_text', 'Texto atención', '.benefit span', 180],
    ['benefit_two_title', 'Título despacho', '.premium-benefits .benefit:nth-child(2) strong', 45],
    ['benefit_two_text', 'Texto despacho', '.premium-benefits .benefit:nth-child(2) span', 180],
    ['benefit_three_title', 'Título estilo y elegancia', '.premium-benefits .benefit:nth-child(3) strong', 45],
    ['benefit_three_text', 'Texto estilo y elegancia', '.premium-benefits .benefit:nth-child(3) span', 180],
    ['catalog_label', 'Etiqueta catálogo', '.catalog-intro .eyebrow', 45],
    ['catalog_title', 'Título catálogo', '#catalog-title', 65],
    ['catalog_subtitle', 'Subtítulo catálogo', '#catalog-premium-subtitle', 180],
    ['guide_label', 'Etiqueta cómo comprar', '.guide-heading .eyebrow', 45],
    ['guide_title', 'Título cómo comprar', '#guide-title', 65],
    ['guide_one_title', 'Paso 1 título', '.guide-card:nth-child(1) h3', 45],
    ['guide_one_text', 'Paso 1 texto', '.guide-card:nth-child(1) p', 180],
    ['guide_two_title', 'Paso 2 título', '.guide-card:nth-child(2) h3', 45],
    ['guide_two_text', 'Paso 2 texto', '.guide-card:nth-child(2) p', 180],
    ['guide_three_title', 'Paso 3 título', '.guide-card:nth-child(3) h3', 45],
    ['story_label', 'Etiqueta nuestra esencia', '.story-inner>div:nth-child(2) .eyebrow', 45],
    ['story_title', 'Título nuestra esencia', '#story-title', 65],
    ['story_text', 'Descripción de la marca', '.story-inner>div:nth-child(2)>p', 600],
    ['story_subtitle', 'Subtítulo de marca', '.story-subtitle', 80]
  ];

  const admin = document.getElementById('site-edit');
  const db = admin ? core.getSupabaseClient() : window.timelessPublicDB;

  const defaults = {
    logo: 'assets/logo-timeless-mariposa-estable.webp',
    banner: 'assets/portada-decorativa-tco.svg',
    instagram: 'https://www.instagram.com/timeless_tmc/',
    facebook: 'https://www.facebook.com/profile.php?id=1383134891558369'
  };

  const INITIAL_LOGO_FINGERPRINT = '35928050';
  const MAX_DATA_URL_LENGTH = 900000;
  const MAX_PAYLOAD_LENGTH = 1450000;

  function fingerprint(v) {
    let h = 2166136261;
    for (let i = 0; i < v.length; i++) {
      h = Math.imul(h ^ v.charCodeAt(i), 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function safeSocial(v, network) {
    if (core) return core.safeSocialUrl(v, network);
    try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && !u.port && (u.hostname === network + '.com' || u.hostname === 'www.' + network + '.com'); } catch { return false; }
  }
  function safeImage(v) {
    return (
      typeof v === 'string' &&
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) &&
      v.length < MAX_DATA_URL_LENGTH
    );
  }

  const imageRevisions=new WeakMap();
  async function prepareImage(el,url){
    if(!el||!url)return false;
    const embeddedDefault=el.getAttribute('data-qa-brand-source')===url&&/^data:image\/webp;base64,/.test(el.getAttribute('src')||'');
    if(el.getAttribute('src')===url||embeddedDefault){
      try{await el.decode();return el.naturalWidth>0}catch{return false}
    }
    const revision=(imageRevisions.get(el)||0)+1;imageRevisions.set(el,revision);
    const candidate=new Image();candidate.decoding='async';candidate.src=url;
    let timer;
    try{
      await Promise.race([candidate.decode(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Tiempo de carga excedido')),8000)})]);
      if(imageRevisions.get(el)!==revision||!candidate.naturalWidth)return false;
      if(el.getAttribute('src')!==url){el.removeAttribute('data-qa-brand-source');el.src=url}return true;
    }catch{return false}finally{clearTimeout(timer)}
  }

  function apply(doc, c, options = {}) {
    if (!doc || !c || typeof c !== 'object') return;
    const isPreview = Boolean(options.preview);

    for (const [key, , selector] of fields) {
      const el = doc.querySelector(selector);
      if (el && typeof c[key] === 'string' && c[key].length <= 3000 && el.textContent !== c[key]) {
        el.textContent = c[key];
      }
    }

    const customLogo=safeImage(c.logo)&&fingerprint(c.logo)!==INITIAL_LOGO_FINGERPRINT;
    const nextLogo=customLogo?c.logo:defaults.logo;
    for (const el of doc.querySelectorAll('.brand-symbol,.story-logo')) {
      void prepareImage(el,nextLogo);
    }

    const icon = doc.querySelector('link[rel="icon"]');
    if (icon) {
      const match = safeImage(c.logo) && fingerprint(c.logo) === INITIAL_LOGO_FINGERPRINT;
      const next = safeImage(c.logo) && !match ? c.logo : defaults.logo;
      const type = safeImage(c.logo) && !match
        ? c.logo.slice(5, c.logo.indexOf(';'))
        : 'image/webp';
      if (icon.getAttribute('href') !== next) icon.href = next;
      if (icon.type !== type) icon.type = type;
    }

    const banner = doc.querySelector('.hero-banner');
    if (banner) {
      const next = safeImage(c.banner) && c.banner_text_free === true ? c.banner : defaults.banner;
      void prepareImage(banner,next);
    }

    const hero = doc.querySelector('.hero-identity');
    if (hero) {
      const color = /^#[0-9a-f]{6}$/i.test(c.hero_color || '') ? c.hero_color : '#211912';
      const size = core ? core.clampHeroSize(c.hero_size) : Math.min(6, Math.max(2.8, Number(c.hero_size) || 4.2));
      hero.style.setProperty('--hero-text-color', color);
      hero.style.setProperty('--hero-title-size', `${size}vw`);
    }

    for (const network of ['instagram', 'facebook']) {
      const title = network === 'instagram' ? 'Instagram' : 'Facebook';
      const link = doc.querySelector(`.story-social a[title="${title}"]`);
      if (link) {
        link.href = safeSocial(c[network], network) ? c[network] : defaults[network];
      }
    }

    if (isPreview && doc.defaultView) {
      doc.defaultView.__TIMELESS_PREVIEW_APPLIED__ = true;
    }
  }

  async function read() {
    if (!db) throw new Error('Cliente de lectura no disponible.');
    const { data, error } = await db
      .from('site_content')
      .select('content,updated_at')
      .eq('id', 1)
      .single();
    if (error) throw error;
    return data;
  }

  if (!admin) {
    const isPreviewFrame = window.parent !== window && new URLSearchParams(window.location.search).has('preview');
    if (!isPreviewFrame) {
      const initial=document.getElementById('timeless-qa-site-content');
      if(initial){
        try{const content=JSON.parse(initial.textContent);if(content&&typeof content==='object'){apply(document,content);return}}catch(error){console.warn('Contenido inicial no válido',error)}
      }
      read()
        .then((row) => {
          if (row?.content) apply(document, row.content);
        })
        .catch((error) => console.warn('Contenido del sitio no disponible', error));
    }
    return;
  }

  const $ = (id) => document.getElementById(id);
  const status = (msg) => {
    const el = $('site-status');
    if (el) el.textContent = msg;
    const loading = $('site-load-status');
    if (loading && admin.hidden) loading.textContent = msg;
  };

  let current = {};
  let draft = {};
  let previous = null;
  let stamp = null;
  let base = {};
  let ready = false;
  let previewData = null;

  function updateCounter(key, limit) {
    const input=$(`site-${key}`), counter=$(`site-counter-${key}`);
    const length=input.value.length, invalid=length>limit;
    counter.textContent=length+' / '+limit+' caracteres'+(invalid?' · reduce el texto antes de guardar':'');
    counter.dataset.over=String(invalid);
    input.setAttribute('aria-invalid',String(invalid));
  }
  function validateTexts(content) {
    for (const [key,label,,limit] of fields) {
      if(!Object.hasOwn(content,key))continue;
      if(typeof content[key]!=='string'||content[key].length>limit)throw new Error(label+': máximo '+limit+' caracteres. Reduce el texto antes de publicar.');
    }
  }
  const box = $('site-fields');
  for (const [key, label,,limit] of fields) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lab = document.createElement('label');
    lab.textContent = label;
    lab.htmlFor = `site-${key}`;
    const input = document.createElement('textarea');
    input.id = `site-${key}`;
    input.rows = limit<=65?2:limit<=180?3:5;
    input.maxLength = limit;
    const counter=document.createElement('span');
    counter.id=`site-counter-${key}`;
    counter.className='site-counter small muted';
    input.setAttribute('aria-describedby',counter.id);
    input.addEventListener('input',()=>updateCounter(key,limit));
    wrap.append(lab, input, counter);
    box.append(wrap);
  }

  async function render() {
    $('site-hero-color').value = /^#[0-9a-f]{6}$/i.test(draft.hero_color || '') ? draft.hero_color : '#211912';
    $('site-hero-size').value = String(core.clampHeroSize(draft.hero_size));

    for (const [key,,,limit] of fields) {
      $(`site-${key}`).value = draft[key] ?? base[key] ?? '';
      updateCounter(key,limit);
    }
    for (const key of ['instagram', 'facebook']) {
      $(`site-${key}`).value = draft[key] ?? defaults[key];
    }
    await Promise.all(['logo', 'banner'].map(async (key) => {
      const validBanner = key !== 'banner' || draft.banner_text_free === true;
      const img = $(`site-preview-${key}`);
      const selected=safeImage(draft[key])&&validBanner&&(key!=='logo'||fingerprint(draft[key])!==INITIAL_LOGO_FINGERPRINT)?draft[key]:defaults[key];
      if(!await prepareImage(img,selected)&&!await prepareImage(img,defaults[key]))img.removeAttribute('src');
      if(img.hasAttribute('src'))await img.decode().catch(()=>{});
      $(`site-file-${key}`).value = '';
    }));
  }

  async function load() {
    ready = false;
    await window.TimelessSecurity.requireAal2();
    status('Cargando configuración…');

    const [{data,error},{data:prevData,error:prevError},res]=await Promise.all([
      db.from('site_content').select('content,updated_at').eq('id',1).single(),
      db.rpc('get_site_content_previous'),
      fetch('index.html',{cache:'no-store',signal:AbortSignal.timeout(12000)})
    ]);
    if(error)throw error;
    if(prevError)throw prevError;
    if (!res.ok) throw new Error('No se pudo cargar la portada');
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');

    for (const [key, , sel] of fields) {
      base[key] = doc.querySelector(sel)?.textContent?.trim() || '';
    }

    current = data?.content && typeof data.content === 'object' ? { ...data.content } : {};
    previous = prevData && typeof prevData === 'object' && !Array.isArray(prevData) ? { ...prevData } : null;
    stamp = data?.updated_at ?? null;
    draft = { ...current };

    await render();
    ready = true;
    status('Configuración cargada.');
  }

  function buildValidatedPayload() {
    if (!ready) throw new Error('Carga la configuración primero.');

    const next = { ...draft };
    const colorVal = $('site-hero-color').value;
    if (!/^#[0-9a-f]{6}$/i.test(colorVal)) {
      throw new Error('Color de portada inválido.');
    }
    next.hero_color = colorVal;
    next.hero_size = core.clampHeroSize($('site-hero-size').value);

    for (const [key] of fields) {
      next[key] = $(`site-${key}`).value.trim();
    }

    validateTexts(next);
    for (const key of ['instagram', 'facebook']) {
      const v = $(`site-${key}`).value.trim();
      if (!core.safeSocialUrl(v, key)) {
        throw new Error(`Enlace inválido: ${key}`);
      }
      next[key] = v;
    }

    if (next.banner && next.banner_text_free !== true) {
      delete next.banner;
    }

    return next;
  }

  async function imageFile(file, key) {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10000000) {
      throw new Error('Usa PNG, JPG o WEBP de hasta 10 MB.');
    }

    const bmp = await createImageBitmap(file);
    try {
      let maxDim = key === 'logo' ? 640 : 1400;
      let chosenDataUrl = null;

      for (let pass = 0; pass < 3; pass++) {
        const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
        const width = Math.max(1, Math.round(bmp.width * scale));
        const height = Math.max(1, Math.round(bmp.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('No se pudo procesar la imagen.');
        ctx.drawImage(bmp, 0, 0, width, height);

        for (const q of [0.85, 0.76, 0.68]) {
          const candidate = canvas.toDataURL('image/webp', q);
          if (safeImage(candidate)) {
            chosenDataUrl = candidate;
            break;
          }
        }

        if (chosenDataUrl) break;
        maxDim = Math.round(maxDim * 0.78);
      }

      if (!chosenDataUrl) {
        throw new Error('Imagen demasiado pesada.');
      }

      draft[key] = chosenDataUrl;
      if (key === 'banner') draft.banner_text_free = true;
      if(!await prepareImage($(`site-preview-${key}`),chosenDataUrl))throw new Error('No se pudo preparar la vista previa.');
    } finally {
      bmp.close();
    }
  }

  for (const key of ['logo', 'banner']) {
    $(`site-file-${key}`).addEventListener('change', async (e) => {
      if (!ready || core.locks.isBusy()) return;
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await runSiteOperation(`site-image-${key}`, async () => { await imageFile(file, key); status('Imagen preparada. Guarda para publicar.'); });
      } catch (err) {
        status(err.message);
        e.target.value = '';
      }
    });

    $(`site-reset-${key}`).addEventListener('click', () => {
      if (!ready || core.locks.isBusy()) return;
      delete draft[key];
      if (key === 'banner') delete draft.banner_text_free;
      void prepareImage($(`site-preview-${key}`),defaults[key]);
      $(`site-file-${key}`).value = '';
      status('Imagen original seleccionada. Guarda para publicar.');
    });
  }

  async function save(next) {
    if (!ready) throw new Error('Carga la configuración primero.');
    if (!next || typeof next !== 'object' || !Object.keys(next).length) {
      throw new Error('No hay contenido válido para guardar.');
    }

    validateTexts(next);
    await window.TimelessSecurity.requireAal2('Confirma el segundo factor.');

    if (JSON.stringify(next).length > MAX_PAYLOAD_LENGTH) {
      throw new Error('Las imágenes superan el límite total.');
    }

    const { data, error } = await db
      .from('site_content')
      .update({
        content: next,
        previous_content: current,
        updated_at: new Date().toISOString()
      })
      .eq('id', 1)
      .eq('updated_at', stamp)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new Error('No se guardó: recarga para evitar sobrescribir cambios.');
    }

    draft = { ...next };
    try { await load(); } catch (err) { console.error('Recarga posterior a publicación', err); status('Cambios publicados; recarga el editor para continuar.'); return; }
    status('Cambios publicados correctamente.');
  }

  function setControlsDisabled(disabled) {
    for (const el of admin.querySelectorAll('button,input,textarea,select')) el.disabled = disabled;
    if (!disabled && !ready) for (const el of admin.querySelectorAll('button,input,textarea,select')) if (el.id !== 'site-close') el.disabled = true;
  }

  async function runSiteOperation(opName, fn) {
    if (core.locks.isBusy()) {
      status('Espera a que finalice la operación en curso.');
      return;
    }
    setControlsDisabled(true);
    try {
      await core.locks.run(opName, fn);
    } catch (e) {
      status(e?.message || 'Error de conexión.');
    } finally {
      setControlsDisabled(false);
    }
  }

  const previewFrame = $('site-frame');
  if (previewFrame) {
    previewFrame.addEventListener('load', () => {
      if (!previewData) return;
      try {
        apply(previewFrame.contentDocument, previewData, { preview: true });
      } catch (e) {
        status(e?.message || 'No se pudo aplicar la vista previa.');
      }
    });
  }

  $('site-open').addEventListener('click', () => {
    if (core.locks.isBusy()) return;
    const open = $('site-open');
    const loading = $('site-load-status');
    if (!admin.hidden) return;
    open.disabled = true;
    if (loading) { loading.hidden = false; loading.textContent = 'Cargando editor…'; }
    void runSiteOperation('site-load', async () => { await load(); admin.hidden = false; }).finally(() => {
      open.disabled = false;
      if (loading && ready) loading.hidden = true;
    });
  });

  $('site-close').addEventListener('click', () => {
    if (core.locks.isBusy()) {
      status('Espera a que finalice la operación actual antes de cerrar.');
      return;
    }
    admin.hidden = true;
    ready = false;
    previewData = null;
    if (previewFrame) previewFrame.hidden = true;
  });

  $('site-save').addEventListener('click', () => {
    if (core.locks.isBusy()) return;
    const validated = (() => {
      try {
        return buildValidatedPayload();
      } catch (e) {
        status(e.message);
        return null;
      }
    })();
    if (!validated) return;
    void runSiteOperation('site-save', () => save(validated));
  });

  $('site-restore').addEventListener('click', () => {
    if (core.locks.isBusy()) return;
    if (!previous || typeof previous !== 'object' || !Object.keys(previous).length) {
      status('No hay una versión anterior disponible para restaurar.');
      return;
    }
    if (confirm('¿Restaurar la versión publicada anterior?')) {
      void runSiteOperation('site-restore', () => save({ ...previous }));
    }
  });

  $('site-preview').addEventListener('click', () => {
    if (core.locks.isBusy()) return;
    let validated;
    try {
      validated = buildValidatedPayload();
    } catch (e) {
      status(e.message);
      return;
    }
    previewData = { ...validated };

    const frame = $('site-frame');
    if (!frame) return;
    frame.hidden = false;
    frame.src = `index.html?preview=${Date.now()}`;
    status('Vista previa actualizada desde el borrador.');
  });
})();

