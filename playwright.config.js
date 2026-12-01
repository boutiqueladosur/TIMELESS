const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
 testDir: './tests/e2e', timeout: 30000, expect: { timeout: 8000 },
 fullyParallel: false, forbidOnly: Boolean(process.env.CI), retries: 0,
 reporter: [['list'], ['html', {open:'never'}]],
 use: {baseURL:'http://127.0.0.1:4173', trace:'retain-on-failure', screenshot:'only-on-failure',serviceWorkers:'block'},
 webServer: {command:'npx --no-install http-server . -a 127.0.0.1 -p 4173 -c-1',url:'http://127.0.0.1:4173/admin.html',reuseExistingServer:false,timeout:20000},
 projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}]
});
