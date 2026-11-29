// User-run browser QA against the real local Worker. Never starts or deploys a cloud app.
// Not executed by the agent when computer/browser access is unavailable or unapproved.
import {chromium} from 'playwright';import {mkdirSync,writeFileSync} from 'node:fs';import {spawnSync} from 'node:child_process';import assert from 'node:assert/strict';
const base='http://127.0.0.1:5173',directory='verification/screenshots',results=[];
mkdirSync(directory,{recursive:true});
const config=await fetch(base+'/api/config').then(r=>r.json());if(config.mode!=='local'||!config.localAdminAvailable)throw Error('Browser mutations require the explicitly local-only development Worker.');
const generated=spawnSync('python',['scripts/make-test-images.py'],{encoding:'utf8'});if(generated.status!==0)throw Error(generated.stderr);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const device of [{name:'desktop',width:1440,height:1000},{name:'mobile',width:390,height:844}]){
  const context=await browser.newContext({viewport:{width:device.width,height:device.height},deviceScaleFactor:1});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const capture=async name=>{await page.screenshot({path:`${directory}/${device.name}-${name}.png`,fullPage:true});results.push({device:device.name,screen:name,screenshot:`${device.name}-${name}.png`});};
  const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${device.name}: unexpected horizontal overflow`);
  await page.goto(base);await page.getByRole('heading',{name:/Find a room that fits/}).waitFor();await noOverflow();await capture('01-home');
  await page.getByRole('radio',{name:'Men',exact:true}).check();await page.locator('.budget-grid label').filter({hasText:'Rs. 20–30k'}).click();assert.equal(await page.getByRole('button',{name:'Show rooms near this location'}).isDisabled(),true);
  await page.getByRole('button',{name:'place a pin on the map'}).click();await page.getByRole('button',{name:'Use map center as pin'}).click();await page.getByRole('button',{name:'Confirm destination pin'}).click();await page.getByRole('button',{name:'Show rooms near this location'}).click();await page.getByRole('heading',{name:/rooms? match your budget/}).waitFor();await noOverflow();await capture('02-results');
  await page.locator('details.results-group').evaluateAll(nodes=>nodes.forEach(n=>n.open=true));
  for(let i=0;i<3;i++)await page.getByRole('button',{name:/^Select .+ for comparison$/}).first().click();
  await capture('08-three-selected');
  if(device.name==='mobile'){await page.getByRole('button',{name:'Map & routes'}).click();await capture('08-three-pins-map');await page.getByRole('button',{name:'Room list'}).click();}
  await page.getByRole('button',{name:'Compare 3 rooms',exact:true}).last().click();await page.getByRole('heading',{name:'Compare 3 rooms',exact:true}).waitFor();await page.locator('.comparison-table').waitFor();await noOverflow();await capture('03-comparison');
  await page.getByRole('button',{name:'View room details',exact:true}).first().click();await page.locator('.detail-gallery').waitFor();await noOverflow();await capture('04-room-detail');
  await page.goto(base+'/list');await page.getByRole('heading',{name:'List your property',exact:true}).waitFor();await noOverflow();await capture('05-list-property');
  const testName=`TEST ONLY — browser ${device.name} ${Date.now()}`;
  await page.getByLabel('Hostel or property name *',{exact:true}).fill(testName);await page.getByLabel('Street address *',{exact:true}).fill('Synthetic browser-test address');await page.getByLabel('Area / neighborhood *',{exact:true}).fill('Test area');await page.getByRole('button',{name:'Use map center as pin'}).click();await page.getByRole('button',{name:'Continue to rooms & costs',exact:true}).click();
  await page.getByLabel('Room name *',{exact:true}).fill('Synthetic browser-test room');await page.getByLabel('Monthly rent / person (PKR) *',{exact:true}).fill('21000');await noOverflow();await capture('06-list-rooms');await page.getByRole('button',{name:'Continue to photos & contact',exact:true}).click();
  for(const [label,file] of [['Main cover photo *','cover'],['Room photo *','room'],['Shared-area photo *','shared_area']])await page.getByLabel(label,{exact:true}).setInputFiles(`.local/test-images/${file}.jpg`);
  await page.getByLabel('Contact name *',{exact:true}).fill('Synthetic local browser test');await page.getByLabel('Pakistan phone or WhatsApp *',{exact:true}).fill('03000000000');await page.getByLabel('Best contact hours *',{exact:true}).fill('Test only — never a public contact');await page.getByLabel('I have permission to publish these photos. *',{exact:true}).check();await page.getByLabel('I consent to being contacted for submission review. *',{exact:true}).check();await noOverflow();await capture('07-list-photos-contact');
  await page.getByRole('button',{name:'Submit for review',exact:true}).click();await page.getByRole('heading',{name:'Saved for review',exact:true}).waitFor({timeout:60000});await capture('09-pending-receipt');
  await page.goto(base+'/admin');await page.getByRole('button',{name:'Use local test identity'}).click();const row=page.getByRole('row').filter({hasText:testName});await row.getByRole('button',{name:'Review',exact:true}).click();await page.getByRole('heading',{name:/Private photo review/}).waitFor();await capture('10-admin-private-review');
  // Reject these synthetic browser fixtures; API integration separately tests approval/hide.
  await page.getByLabel('Reason / private review notes',{exact:true}).fill('Rejected synthetic browser fixture after UI verification; not an actual property.');await page.getByRole('button',{name:'Reject submission',exact:true}).click();await page.getByText('Submission rejected. Listing, photos and contact remain private.',{exact:true}).waitFor();
  assert.deepEqual(errors,[],`${device.name} client errors`);await context.close();
 }
 writeFileSync('verification/browser-results.json',JSON.stringify({date:new Date().toISOString(),result:'passed',viewports:['1440×1000','390×844'],screens:results,note:'Genuine road routes and Cloudinary/Access/Turnstile live integrations require credentials. Missing photos are placeholders.'},null,2));
}catch(error){writeFileSync('verification/browser-results.json',JSON.stringify({date:new Date().toISOString(),result:'failed',completed:results,error:error.message},null,2));throw error;}finally{await browser.close();}
