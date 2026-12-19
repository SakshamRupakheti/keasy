// Opt-in development test. Point PLAYWRIGHT_PATH at a local Playwright install.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('https://**/*',route=>route.abort());
  await page.goto('http://127.0.0.1:'+(Number(process.env.PORT)||4173)+'/');
  const frozen=JSON.parse(await readFile('data/clarity/jfk-vowel.json'));
  if(process.argv.includes('--replay')){
    await page.route('**/local/clarity',route=>route.fulfill({json:frozen}));
  }
  await page.check('#sound-only');
  await page.locator('#audio-file').setInputFiles({name:'speech.flac',mimeType:'audio/flac',
    buffer:await readFile('data/benchmarks/jfk.flac')});
  await page.fill('#target',frozen.reference.text);
  await page.check('#intent');
  await page.click('#compare');
  await page.waitForFunction(()=>!document.querySelector('#compare').disabled,null,{timeout:370000});
  console.log(await page.innerText('#sound-state'),await page.textContent('#sound-result h4'));
  const vowels=page.locator('.vowel-review');
  await vowels.locator('summary').first().click();
  assert.match(await vowels.innerText(),/Corrections are off/);
  const track=vowels.locator('details').filter({has:page.locator('button')}).first();
  await track.locator('summary').click();
  assert.match(await track.innerText(),/F1 \/ F2 \/ F3/);
  await track.locator('button').click();
  await page.waitForFunction(()=>!document.getElementById('playback').paused);
  await vowels.locator('summary').first().click();
  await page.locator('#sound-result > details.sound-word').first().locator('summary').click();
  await page.locator('#sound-result > details.sound-word button.sound-token').first().click();
  await page.waitForFunction(()=>document.getElementById('playback').currentTime>0);
  await page.locator('#save-score').click();
  assert.match(await page.innerText('#progress-note'),/Saved/);
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:840});
    await page.locator('#clarity').evaluate(node=>node.scrollIntoView());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:'data/clarity/view'+width+'.png'});
  }
  await page.uncheck('#intent');
  assert.equal(await page.locator('.sound-word').count(),0);
  await page.click('#clear');
  assert.ok(await page.isHidden('#clarity'));
  assert.deepEqual(errors,[]);
  console.log('Replay, save, mobile, desktop, invalidation and clear passed.');
}finally{await browser.close();}
