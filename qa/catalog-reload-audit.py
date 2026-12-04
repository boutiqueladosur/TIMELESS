"""Chromium regression on the candidate. All requests fulfilled locally.
No production network or database access; images and catalogue are synthetic."""
import asyncio
import os
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

ROOT=Path(__file__).resolve().parents[1]
SITE='https://www.timelesstco.cl'
ORIGIN='https://nfphzvcwxyfkbucwwlcx.supabase.co'
PID='a80e2f3d-84ba-433b-b91a-ddff8a07cfc7'
PIC=ORIGIN+'/storage/v1/object/public/product-images/'+PID+'/'
SVG='<svg xmlns="http://www.w3.org/2000/svg" width="700" height="875"><rect width="700" height="875" fill="#b28a64"/></svg>'

async def run(browser,width,height):
    ctx=await browser.new_context(viewport={'width':width,'height':height},service_workers='block')
    state={'gen':1,'offline':False,'photos':0}
    def product():
        imgs=[]
        for i in range(3):
            p=PIC+f'g{state["gen"]}-{i}'
            imgs.append(dict(image_url=p+'.webp',thumb_url=p+'-thumb.webp',catalog_url=p+'-catalog.webp',detail_url=p+'-detail.webp',sort_order=i,is_primary=i==0,alt_text='Foto ficticia'))
        return dict(id=PID,sku='QA-RELOAD',name='Cartera de prueba',description='Producto ficticio',price_clp=12000,sale_price_clp=None,stock=5,is_featured=True,is_active=True,categories={'name':'Bolsos'},product_images=imgs)
    async def route(r):
        u=urlparse(r.request.url)
        headers={'access-control-allow-origin':'*','cache-control':'no-store'}
        if u.netloc==urlparse(SITE).netloc:
            p=(ROOT/u.path.lstrip('/')).resolve()
            if p.is_dir():p=p/'index.html'
            if not p.is_relative_to(ROOT):return await r.abort()
            if p.is_file():return await r.fulfill(path=str(p),headers=headers)
            return await r.fulfill(status=404,body='fixture missing',headers=headers)
        if u.netloc==urlparse(ORIGIN).netloc:
            if r.request.method=='OPTIONS':return await r.fulfill(status=204,headers={**headers,'access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':'apikey,accept'})
            if u.path=='/rest/v1/products':
                await asyncio.sleep(.45)
                return await r.fulfill(status=503 if state['offline'] else 200,json=[] if state['offline'] else [product()],headers=headers)
            if u.path=='/rest/v1/store_settings':return await r.fulfill(json={'whatsapp_number':'56900000000'},headers=headers)
            if u.path=='/rest/v1/site_content':return await r.fulfill(json={'content':{},'updated_at':'2026-12-04T00:00:00Z'},headers=headers)
            if u.path.startswith('/storage/v1/object/public/product-images/'):
                state['photos']+=1
                await asyncio.sleep(1.6 if '-thumb.' in u.path else .06)
                return await r.fulfill(body=SVG,content_type='image/svg+xml',headers=headers)
        return await r.abort()
    await ctx.route('**/*',route)
    page=await ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.add_init_script("""window.audit={added:0,removed:0,src:0};new MutationObserver(ms=>{for(const m of ms){if(m.type==='attributes'&&m.target.matches?.('#grid img.main-img'))audit.src++;if(m.type==='childList'){for(const n of m.addedNodes)if(n.matches?.('img.main-img'))audit.added++;for(const n of m.removedNodes)if(n.matches?.('img.main-img'))audit.removed++;}}}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});""")
    card=page.locator(f'#grid [data-product-id="{PID}"]')
    for gen in [1,2]:
        state['gen']=gen
        if gen==1:await page.goto(SITE+'/',wait_until='domcontentloaded')
        else:await page.reload(wait_until='domcontentloaded')
        await card.locator('.photo-placeholder').wait_for(state='attached')
        before=await card.locator('.media').bounding_box()
        await page.wait_for_function(f"document.querySelector('[data-product-id=\"{PID}\"] img.main-img')?.naturalWidth>0")
        assert await card.locator('.thumb img').count()==0,'Principal esperó las miniaturas'
        await page.evaluate(f"window.firstPhoto=document.querySelector('[data-product-id=\"{PID}\"] img.main-img')")
        await card.locator('.thumb img').first.wait_for(state='attached')
        await page.wait_for_function(f"document.querySelector('[data-product-id=\"{PID}\"]').dataset.galleryReady==='true'")
        assert await page.evaluate(f"window.firstPhoto===document.querySelector('[data-product-id=\"{PID}\"] img.main-img')")
        assert f'g{gen}-0-catalog.webp' in (await card.locator('img.main-img').get_attribute('src'))
        assert await page.evaluate('audit.added===1&&audit.removed===0&&audit.src===0'),await page.evaluate('audit')
        after=await card.locator('.media').bounding_box()
        assert abs(before['height']-after['height'])<1,(before,after)
        await card.scroll_into_view_if_needed()
        await page.wait_for_timeout(150)
        assert await page.evaluate('audit.removed===0&&audit.src===0')
        print(f'{width}px, reload {gen}: primary mounted once, thumbnails independent, geometry stable',flush=True)
    await card.locator('.thumb').nth(1).click()
    await card.locator('.thumb').nth(0).click()
    await page.wait_for_timeout(350)
    assert 'g2-0-catalog.webp' in (await card.locator('img.main-img').get_attribute('src'))
    state['offline']=True
    state['photos']=0
    await page.reload(wait_until='domcontentloaded')
    await page.wait_for_function("document.querySelector('#grid').getAttribute('aria-busy')==='false'")
    assert await page.locator('#grid img.main-img').count()==0 and state['photos']==0
    assert not errors,errors
    print(f'{width}px, offline: no obsolete photographs; rapid selection stable',flush=True)
    await ctx.close()

async def main():
    chrome=os.environ.get('CHROME_BIN') or shutil.which('google-chrome') or shutil.which('chromium')
    assert chrome,'Chromium required'
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=chrome,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--host-resolver-rules=MAP * ~NOTFOUND'])
        try:
            for w,h in [(1400,900),(390,844)]:await run(browser,w,h)
        finally:await browser.close()
if __name__=='__main__':asyncio.run(main())
