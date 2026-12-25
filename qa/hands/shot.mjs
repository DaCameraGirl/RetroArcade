import { openArcade } from '../../tests/lib/arcade-harness.mjs';
const h = await openArcade({ outDir: 'qa/hands', video: false, viewport: { width: 1000, height: 900 }, contextOptions: { deviceScaleFactor: 4 } });
const p = h.page;
await p.waitForFunction(() => !!window.arcadeQA && !document.querySelector('#boot-avatar').disabled, undefined, { timeout: 90000 });
for (const gender of ['female', 'male']) {
  if (gender === 'female') await p.locator('#boot-avatar').click();
  await p.waitForSelector('#av-preview');
  await p.locator(`[data-av=gender] [data-v=${gender}]`).click();
  await p.locator(`#av-preview[data-avatar=${gender}]`).waitFor();
  await p.locator('[data-view=body]').click();
  await p.waitForTimeout(2500);
  await p.locator('#av-preview').screenshot({ path: `qa/hands/${gender}-body.png` });
}
console.log(JSON.stringify(h.errors));
await h.close();
