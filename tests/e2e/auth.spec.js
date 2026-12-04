import { test, expect } from '@playwright/test';
import { installSupabaseMocks } from './helpers/supabaseMock.js';

test.describe('Autenticación, MFA y sesiones', () => {
  test('inicia sesión con credenciales válidas y muestra el panel', async ({ page }) => {
    await installSupabaseMocks(page, { authenticated: false, aal: 'aal2' });
    await page.goto('/admin.html');
    await expect(page.locator('#login-view')).toBeVisible();

    await page.fill('#login-email', 'admin@timelesstco.cl');
    await page.fill('#login-password', 'ClaveSegura123!');
    await page.click('#login-form button[type="submit"]');

    await expect(page.locator('#app-view')).toBeVisible();
  });

  test('rechaza credenciales inválidas y mantiene #login-view visible', async ({ page }) => {
    await installSupabaseMocks(page, { authenticated: false, loginShouldFail: true });
    await page.goto('/admin.html');

    await page.fill('#login-email', 'admin@timelesstco.cl');
    await page.fill('#login-password', 'ClaveErronea!');
    await page.click('#login-form button[type="submit"]');

    await expect(page.locator('#login-view')).toBeVisible();
    await expect(page.locator('#login-error')).toBeVisible();
  });

  test('exige verificación TOTP en aal1, rechaza código inválido y habilita con 6 dígitos', async ({ page }) => {
    await installSupabaseMocks(page, { authenticated: true, aal: 'aal1' });
    await page.goto('/admin.html');
    await expect(page.locator('#security-gate')).toBeVisible();

    await page.fill('#security-code', '123');
    await page.click('#security-verify');
    await expect(page.locator('#security-error')).toBeVisible();

    await page.fill('#security-code', '654321');
    await page.click('#security-verify');
    await expect(page.locator('#security-gate')).toBeHidden();
    await expect(page.locator('#app-view')).toBeVisible();
  });

  test('expira sesión por inactividad y sincroniza el cierre entre pestañas', async ({ page, context }) => {
    await installSupabaseMocks(page, { authenticated: true, aal: 'aal2' });
    const tab2 = await context.newPage();
    await installSupabaseMocks(tab2, { authenticated: true, aal: 'aal2' });

    await page.goto('/admin.html');
    await tab2.goto('/admin.html');
    await expect(page.locator('#app-view')).toBeVisible();
    await expect(tab2.locator('#app-view')).toBeVisible();

    await page.evaluate(() => {
      localStorage.setItem('timeless_admin_last_activity', String(Date.now() - 31 * 60 * 1000));
      window.dispatchEvent(new Event('pointerdown'));
    });

    await expect(page.locator('#login-view')).toBeVisible();

    await page.evaluate(() => {
      localStorage.removeItem('timeless_admin_last_activity');
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'timeless_admin_last_activity',
        oldValue: String(Date.now()),
        newValue: null
      }));
    });

    await expect(tab2.locator('#login-view')).toBeVisible();
  });
});


test('permite elegir un segundo factor TOTP ya verificado',async({page})=>{
 const backup='33333333-3333-4333-8333-333333333333';
 const state=await installSupabaseMocks(page,{authenticated:true,aal:'aal1',mfaFactors:[
  {id:'22222222-2222-4222-8222-222222222222',factor_type:'totp',status:'verified',friendly_name:'Principal'},
  {id:backup,factor_type:'totp',status:'verified',friendly_name:'Respaldo'}
 ]});
 await page.goto('/admin.html');
 await expect(page.locator('#security-factor')).toBeVisible();
 await page.selectOption('#security-factor',backup);
 await page.fill('#security-code','654321');await page.click('#security-verify');
 await expect(page.locator('#app-view')).toBeVisible();
 expect(state.challengedFactors).toEqual([backup]);
});
test('revoca renovación de otras sesiones sin cerrar la actual',async({page})=>{
 const state=await installSupabaseMocks(page,{authenticated:true,aal:'aal2'});
 await page.goto('/admin.html');await expect(page.locator('#app-view')).toBeVisible();
 page.once('dialog',d=>d.accept());
 await page.click('#security-close-others');
 await expect(page.locator('#security-session-status')).toContainText('Se revocó');
 expect(state.otherSessionsRevoked).toBe(1);
 expect(state.authenticated).toBe(true);
 await expect(page.locator('#app-view')).toBeVisible();
});

test('enrolls and verifies backup without removing primary',async({page})=>{
 const state=await installSupabaseMocks(page,{authenticated:true,aal:'aal2'});
 await page.goto('/admin.html');await expect(page.locator('#app-view')).toBeVisible();
 await page.click('#backup-start');await expect(page.locator('#backup-panel')).toBeVisible();
 await page.fill('#backup-code','654321');await page.click('#backup-verify');
 await expect(page.locator('#backup-status')).toContainText('respaldo verificado');
 expect(state.factors.filter(f=>f.status==='verified')).toHaveLength(2);
 await expect(page.locator('#backup-panel')).toBeHidden();
});
test('requests recovery with exact same-origin redirect and no credentials in UI',async({page})=>{
 const state=await installSupabaseMocks(page,{authenticated:false});
 await page.goto('/admin.html');await expect(page.locator('#login-view')).toBeVisible();
 await page.fill('#login-email','admin@timelesstco.cl');await page.click('#recovery-request');
 await expect(page.locator('#recovery-status')).toContainText('Si el correo está autorizado');
 expect(state.recoveryRequests).toEqual([{email:'admin@timelesstco.cl',redirect:new URL('admin.html?recuperar=1',page.url()).href}]);
});
test('verified MFA user changes password and signs out',async({page})=>{
 const state=await installSupabaseMocks(page,{authenticated:true,aal:'aal2'});
 await page.goto('/admin.html?recuperar=1');await expect(page.locator('#app-view')).toBeVisible();
 await page.fill('#new-password','MockOnlyPassword123!');await page.fill('#confirm-password','MockOnlyPassword123!');
 await page.click('#password-save');await expect(page.locator('#login-view')).toBeVisible();expect(state.passwordUpdates).toBe(1);
});
