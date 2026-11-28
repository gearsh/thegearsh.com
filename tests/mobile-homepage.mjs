import { chromium, devices } from 'playwright';

const baseURL = process.env.GEARSH_PREVIEW_URL;
if (!baseURL) throw new Error('GEARSH_PREVIEW_URL is required');

const device = devices['iPhone 13'];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  ...device,
  locale: 'en-ZA',
  timezoneId: 'Africa/Johannesburg',
});
const page = await context.newPage();
const failures = [];

try {
  const response = await page.goto(baseURL, { waitUntil: 'networkidle', timeout: 30000 });
  if (!response?.ok()) throw new Error(`Homepage returned HTTP ${response?.status() ?? 'no response'}`);

  const deviceInfo = await page.evaluate(() => ({
    viewport: { width: innerWidth, height: innerHeight },
    screen: { width: screen.width, height: screen.height },
    devicePixelRatio,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    isMobile: matchMedia('(pointer: coarse)').matches,
    documentWidth: document.documentElement.scrollWidth,
  }));
  console.log('DEVICE_CONTEXT', JSON.stringify(deviceInfo));

  if (deviceInfo.viewport.width !== 390 || deviceInfo.screen.height !== 844) failures.push('Unexpected iPhone viewport or screen dimensions');
  if (deviceInfo.viewport.height < 600) failures.push('Mobile browser viewport height is unexpectedly short');
  if (deviceInfo.devicePixelRatio !== 3) failures.push('Unexpected device pixel ratio');
  if (deviceInfo.maxTouchPoints < 1) failures.push('Touch input is not enabled');
  if (!/iPhone|iPod/.test(deviceInfo.userAgent)) failures.push('iPhone user agent was not applied');

  const overflow = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    viewport: innerWidth,
  }));
  if (overflow.document > overflow.viewport || overflow.body > overflow.viewport) {
    failures.push(`Horizontal overflow: ${JSON.stringify(overflow)}`);
  }

  await page.getByRole('heading', { name: /Find the right creative for your next idea/i }).waitFor();
  const hero = await page.locator('.hero').boundingBox();
  const heading = await page.locator('.hero h1').boundingBox();
  if (!hero || !heading || heading.width <= 0 || heading.height <= 0) failures.push('Hero heading is not visibly laid out');

  // site-header.js replaces and hides the legacy #menuBtn/#mobileMenu pair.
  // Exercise the actual shared mobile navigation injected into .gh-header.
  const menuButton = page.locator('.gh-header button[aria-label="Open navigation"]');
  const menu = page.locator('#gh-nav');
  await menuButton.waitFor({ state: 'visible' });
  const menuButtonState = await menuButton.evaluate(el => ({
    display: getComputedStyle(el).display,
    visibility: getComputedStyle(el).visibility,
    opacity: getComputedStyle(el).opacity,
    rect: el.getBoundingClientRect().toJSON(),
  }));
  console.log('MOBILE_MENU_BUTTON', JSON.stringify(menuButtonState));
  await menuButton.click();
  if (await menuButton.getAttribute('aria-expanded') !== 'true') failures.push('Mobile navigation did not open');
  if (!(await menu.isVisible())) failures.push('Mobile navigation panel is not visible');
  await menuButton.click();
  if (await menuButton.getAttribute('aria-expanded') !== 'false') failures.push('Mobile navigation did not close');

  const search = page.locator('#hero-search-input');
  await search.scrollIntoViewIfNeeded();
  await search.focus();
  await search.fill('DJ');
  await page.getByRole('button', { name: 'Find talent' }).click();
  await page.waitForURL(url => /\/search(?:\.html)?$/.test(url.pathname) && url.searchParams.get('q') === 'DJ');
  if (new URL(page.url()).searchParams.get('q') !== 'DJ') failures.push('Search query was not preserved');

  await page.goto(baseURL, { waitUntil: 'networkidle' });

  // Trigger loading=lazy assets by bringing each image into view before decoding it.
  const imageFailures = [];
  const images = await page.locator('img:visible').all();
  for (const image of images) {
    await image.scrollIntoViewIfNeeded();
    try {
      await image.evaluate(img => img.decode());
    } catch {
      imageFailures.push(await image.getAttribute('src'));
    }
  }
  const imageState = await page.locator('img:visible').evaluateAll(images =>
    images.map(img => ({ src: img.currentSrc || img.src, complete: img.complete, naturalWidth: img.naturalWidth }))
  );
  for (const img of imageState) {
    if (!img.complete || img.naturalWidth === 0) imageFailures.push(img.src);
  }
  if (imageFailures.length) failures.push(`Images failed to load: ${[...new Set(imageFailures)].join(', ')}`);

  await page.locator('.hero-search-chips a[href="/search.html?q=DJ"]').click();
  await page.waitForURL(url => /\/search(?:\.html)?$/.test(url.pathname) && url.searchParams.get('q') === 'DJ');

  const finalLayout = await page.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  if (finalLayout.documentWidth > finalLayout.viewportWidth || finalLayout.bodyWidth > finalLayout.viewportWidth) {
    failures.push(`Horizontal overflow after navigation: ${JSON.stringify(finalLayout)}`);
  }

  console.log('MOBILE_LAYOUT', JSON.stringify({ hero, heading, overflow, finalLayout, imageState }));
  if (failures.length) {
    console.error('MOBILE_DEVICE_TEST_FAILED', JSON.stringify(failures));
    process.exitCode = 1;
  } else {
    console.log('PASS: iPhone 13 mobile emulation (390x844, DPR 3, touch) passed homepage, shared navigation, search, category-link and image checks.');
  }
} finally {
  await context.close();
  await browser.close();
}
