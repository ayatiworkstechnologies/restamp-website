const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const before = process.argv.includes('--before');
const port = before ? '3196' : '3197';
const base = 'http://127.0.0.1:' + port;
const sizes = [[320,800],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080],[2560,1440]];
const routes = { home: '/', login: '/login', pricing: '/pricing', listing: '/buy?purpose=Rent&bhk=4%2B', detail: '/properties/102' };

const shot = (page, name) => page.screenshot({path:path.join(__dirname,name+'.png'),animations:'disabled',caret:'initial'});
const heading = {home:/Whatever your next move/i, login:'Login', pricing:/plans|pricing/i, listing:'Find your ideal rental home in Chennai', detail:'QA Chennai apartment'};
async function open(page, key) {
  const response = await page.goto(base + routes[key], {timeout:90000});
  assert.equal(response.status(), 200);
  if (key === 'listing') await expect(page.getByText('QA 4 bedroom apartment', {exact:true})).toBeVisible();
  else if (key === 'detail') await expect(page.getByRole('heading',{name:heading.detail,exact:true})).toBeVisible();
  else if (key === 'home') await expect(page.locator('main picture img')).toBeVisible();
  else await expect(page.getByRole('heading',{level:1,name:heading[key]})).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function widths(page, width) {
  const result = await page.evaluate(() => [document.documentElement.clientWidth,document.documentElement.scrollWidth]);
  if (result[0] !== width || result[1] !== width) {
    await expect.poll(() => page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth])).toEqual([width,width]);
  }
  return [width,width];
}
async function target(el) {
  return el.evaluate(node => {
    const r=node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
}
async function makeContext(browser,width,height) {
  const ctx = await browser.newContext({viewport:{width,height},isMobile:width<=430,hasTouch:width<=1024,serviceWorkers:'block'});
  const requests=[];
  await ctx.route('**/*',route=>{
    const request=route.request();
    const url=new URL(request.url());
    if(url.hostname!=='127.0.0.1'||![port,'3198'].includes(url.port)||request.method()!=='GET')return route.abort();
    if(url.pathname.endsWith('/buyer/listings'))requests.push(Object.fromEntries(url.searchParams));
    return route.continue();
  });
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||/hydrat/i.test(m.text()))errors.push(m.text());});
  return {ctx,page,errors,requests};
}

async function focusedChecks(browser) {
  const {ctx,page,errors,requests}=await makeContext(browser,1440,900);
  try {
    await open(page,'listing');
    const listing=page.getByRole('textbox',{name:'Search Chennai properties'});
    await listing.focus();
    assert.equal(await listing.evaluate(el=>getComputedStyle(el).outlineWidth),'2px');
    await listing.fill('Anna Nagar');
    await listing.press('Enter');
    await page.waitForURL(url=>url.searchParams.get('q')==='Anna Nagar'&&url.searchParams.get('bhk')==='4+');
    await expect.poll(()=>requests.some(q=>q.bedrooms_min==='4'&&q.q==='Anna Nagar'&&!q.bedrooms)).toBe(true);
    const budget=page.getByRole('combobox',{name:'Filter by budget'});
    await page.setViewportSize({width:768,height:1024});
    await widths(page,768);
    await page.keyboard.press('Escape');
    await budget.scrollIntoViewIfNeeded();
    await expect.poll(() => target(budget)).toBe(true);

    await open(page,'detail');
    const search=page.getByRole('textbox',{name:'Search by city, locality or property name'});
    await search.focus();
    assert.equal(await search.evaluate(el=>getComputedStyle(el).outlineWidth),'2px');
    const opener=page.getByRole('button',{name:/Open photo 2 of/});
    await opener.press('Enter');
    const gallery=page.getByRole('dialog',{name:'Property photo gallery'});
    const close=gallery.getByRole('button',{name:'Close photo gallery'});
    const last=gallery.getByRole('button',{name:/Show photo/}).last();
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(last).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await gallery.getByRole('button',{name:'Next photo'}).click();
    await expect(gallery.getByRole('img',{name:'Gallery photo 3'})).toBeVisible();
    await gallery.getByRole('button',{name:'Previous photo'}).click();
    await expect(gallery.getByRole('img',{name:'Gallery photo 2'})).toBeVisible();
    await last.click();
    await expect(last).toHaveAttribute('aria-current','true');
    await shot(page,'after-gallery');
    await page.keyboard.press('Escape');
    await expect(gallery).toBeHidden();
    await expect(opener).toBeFocused();
    await search.fill('Anna Nagar');
    await search.press('Enter');
    await page.waitForURL(url=>url.pathname==='/buy'&&url.searchParams.get('q')==='Anna Nagar');
    for(const [id,purpose,phrase] of [[101,'Buy','for Sale'],[102,'Rent','for Rent'],[103,'Resale','for Resale'],[104,'Lease','for Lease']]){
      await page.goto(base+'/properties/'+id);
      const link=page.getByRole('navigation',{name:'Breadcrumb'}).getByRole('link',{name:purpose+' Properties'});
      await expect(link).toHaveAttribute('href',purpose==='Buy'?'/buy':'/buy?purpose='+purpose);
      await expect(page).toHaveTitle(new RegExp('4 BHK.*'+phrase+' in Anna Nagar'));
      await expect(page.locator('meta[name=description]')).toHaveAttribute('content',new RegExp(phrase+' in Anna Nagar'));
      assert.equal(await page.locator('title').count(),1);
    }
    const raw=await ctx.request.get(base+'/properties/102',{headers:{'User-Agent':'Twitterbot/1.0'}});
    assert.match((await raw.text()).split('</head>')[0],/<title>4 BHK[^<]*for Rent in Anna Nagar/);
    const missing = await ctx.request.get(base+'/properties/999',{headers:{'User-Agent':'Twitterbot/1.0'}});
    assert.match((await missing.text()).split('</head>')[0], /<title>Property Details \| Restamp<\/title>/);

    await open(page,'login');
    await expect(page).toHaveTitle('Login | Restamp');
    const email=page.getByRole('textbox',{name:'Email address'});
    await expect(email).toHaveAttribute('required','');
    await expect(page.locator('label[for=login-email]')).toContainText('*');
    const otp=page.getByRole('button',{name:'Get OTP'});
    await otp.click();
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute('aria-invalid','true');
    await expect(page.getByTestId('login-error')).toHaveText('Enter your email address.');
    await email.fill('invalid');
    await otp.click();
    await expect(page.getByTestId('login-error')).toHaveText('Enter a valid email address.');
    const contrast=await page.evaluate(()=>{
      const c=document.createElement('canvas').getContext('2d');
      const lum=color=>{
        c.fillStyle=color;c.fillRect(0,0,1,1);
        return [...c.getImageData(0,0,1,1).data].slice(0,3).reduce((acc,v,i)=>{
          const x=v/255;return acc+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
        },0);
      };
      const button=[...document.querySelectorAll('button')].find(el=>el.textContent.includes('Get OTP'));
      const styles=getComputedStyle(button);
      return [(lum(styles.color)+.05)/(lum(styles.backgroundColor)+.05),1.05/(lum(getComputedStyle(document.querySelector('#login-email'),'::placeholder').color)+.05)];
    });
    assert(contrast.every(x=>x>=4.5),JSON.stringify(contrast));

    await open(page,'pricing');
    const tabs=page.getByRole('tablist',{name:'Pricing plans'});
    const buyer=tabs.getByRole('tab',{name:'Buyer'});
    await buyer.focus();
    for(const [key,name] of [['ArrowRight','Owner'],['End','Dealer'],['ArrowRight','Buyer'],['ArrowLeft','Dealer'],['Home','Buyer']]){
      await page.keyboard.press(key);
      const tab=tabs.getByRole('tab',{name});
      await expect(tab).toBeFocused();await expect(tab).toHaveAttribute('aria-selected','true');
      await expect(page.getByRole('tabpanel',{name})).toBeVisible();
    }
    for (const role of ['Owner','Dealer']){
      await tabs.getByRole('tab',{name:role}).click();
      await expect(page.getByText(new RegExp('sent to your email address, then choose '+role))).toBeVisible();
    }
    await open(page,'home');
    const nav=page.locator('header nav');
    const toggle=nav.getByRole('button',{name:'Rent menu'});
    await page.waitForFunction(() => Object.keys(document.querySelector('#desktop-toggle-Rent') || {}).some(key => key.startsWith('__reactProps')));
    await toggle.press('Space');
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await page.setViewportSize({width:1024,height:768});
    const hero=await page.locator('main > section').first().boundingBox();
    assert(Math.abs(hero.height-1024*600/1440)<1);
    const reva=page.getByRole('button',{name:'Ask Reva AI'});
    assert(await reva.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.right-29,r.top+29));}));
    const hamburger=page.getByRole('button',{name:'Open navigation'});
    await hamburger.click();
    await page.getByRole('dialog',{name:'Navigation'}).getByRole('button',{name:'Close navigation'}).click();
    await expect(hamburger).toBeFocused();
    await page.setViewportSize({width:320,height:800});
    const localities = page.locator('section').filter({has:page.getByRole('heading',{name:'Explore popular localities'})});
    await localities.locator('h3,p.text-xs').evaluateAll(elements=>{
      for(const el of elements) el.style.fontSize=(parseFloat(getComputedStyle(el).fontSize)*2)+'px';
    });
    await widths(page,320);
    await localities.scrollIntoViewIfNeeded();
    await shot(page,'after-localities-320x800-double-text');
    await page.goto(base+'/projects');
    await expect(page.getByRole('heading',{name:'No projects available right now'})).toBeVisible();
    assert.deepEqual(errors,[]);
    return {contrast,phaseTwoAndThree:true};
  } finally{await ctx.close();}
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.QA_CHROMIUM,args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-quic']});
 const results={matrix:[]};
 try{
   for(const [w,h] of (process.env.QA_FOCUSED ? [] : before?[[320,800],[1440,900]]:sizes)){
     const widthLabel=w+'x'+h;
     const {ctx,page,errors}=await makeContext(browser,w,h);
     try{
       for(const key of Object.keys(routes)){
         const start=errors.length;
         try{
           await open(page,key);
           const measured=before?await page.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.scrollWidth]):await widths(page,w);
           if(before||w===320||w===1440) await shot(page,(before?'before':'after')+'-'+key+'-'+widthLabel);
           if(!before)assert.deepEqual(errors.slice(start),[]);
           results.matrix.push({widthLabel,key,measured,console:errors.slice(start)});
         }catch(error){results.matrix.push({widthLabel,key,error:String(error),console:errors.slice(start)});console.error(widthLabel,key,String(error));}
       }
     }finally{await ctx.close();}
   }
   if(!before && !process.env.QA_MATRIX){
     try{results.focused=await focusedChecks(browser);}
     catch(error){results.focused={error:String(error)};console.error(error);}
   }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(__dirname,before?'before.json':process.env.QA_FOCUSED?'focused.json':'after.json'),JSON.stringify(results,null,2)+'\n');
 if(results.matrix.some(row=>row.error)||results.focused?.error)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
