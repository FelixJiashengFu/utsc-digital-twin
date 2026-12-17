// Capture the actual map UI and computed route for README.md.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserOptions } from './browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'http://localhost:8642/';
mkdirSync(join(ROOT,'docs'), {recursive:true});
const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1520, height: 960 }, locale:'en-CA', reducedMotion:'reduce' });
  page.on('pageerror', console.error);
  const capture = async (file) => {
    await page.waitForFunction(() => window.twin?.frames && !twin.controls.anim);
    await page.waitForTimeout(500);
    await page.screenshot({ path:join(ROOT,file), ...(file.endsWith('.jpg') ? {quality:90} : {}) });
    console.log(file);
  };
  await page.goto(base);
  await page.waitForFunction(() => window.twin?.frames);
  await page.selectOption('#season','10-20');
  await page.waitForSelector('#hint.fade');
  await capture('preview.png');
  await page.click('[data-mode=relief]');
  await capture('docs/relief.jpg');
  await page.click('[data-mode=real]');
  await page.click('#langBtn');
  await page.locator('.dir-item',{hasText:'米勒'}).click();
  await page.click('.wk-fit');
  await page.mouse.move(164,40);
  await capture('docs/walk-zh.jpg');
  await page.setViewportSize({width:390,height:844});
  await page.click('.wk-fit');
  await capture('docs/phone.jpg');
} finally {
  await browser.close();
}
