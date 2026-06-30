const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const CACHE_FILE = path.join(__dirname, '..', 'notion-cache.json');
const SCRAPED_FILE = path.join(__dirname, '..', 'notion-scraped.json');

async function scrapePage(url) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage();
    await page.route('**/*.{png,jpg,jpeg,gif,svg,woff,woff2,ttf}', route => route.abort());
    
    await page.goto(url, { waitUntil: 'networkidle', timeout: 25000 });
    await page.waitForTimeout(1000);
    
    const text = await page.evaluate(() => {
      return document.body.innerText;
    });
    
    // Clean up navigation boilerplate
    let cleaned = text
      .replace(/Skip to main content\nSkip to navigation\n/g, '')
      .replace(/\nTable of Contents\n/g, '\n')
      .replace(/\n\nSearch this site[\s\S]*$/g, '')
      .replace(/\n\nSign in[\s\S]*$/g, '')
      .trim();
    
    await browser.close();
    return cleaned.substring(0, 4000);
  } catch (err) {
    await browser.close().catch(() => {});
    return `[Error: ${err.message.split('\n')[0]}]`;
  }
}

async function main() {
  const cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
  const urls = cache.entries.filter(e => e.archiveUrl).map(e => ({
    id: e.id, title: e.title, url: e.archiveUrl
  }));
  
  console.log(`Scraping ${urls.length} pages...`);
  
  let existing = {};
  if (fs.existsSync(SCRAPED_FILE)) {
    try { existing = JSON.parse(fs.readFileSync(SCRAPED_FILE, 'utf-8')); } catch(e) {}
  }
  
  const scraped = { ...existing };
  let success = 0, errors = 0;
  
  for (let i = 0; i < urls.length; i++) {
    const {id, title, url} = urls[i];
    
    // Skip if already scraped successfully
    if (scraped[id] && scraped[id].content && !scraped[id].content.startsWith('[Error')) {
      console.log(`[${i+1}/${urls.length}] ${title} (cached)`);
      success++;
      continue;
    }
    
    console.log(`[${i+1}/${urls.length}] ${title}...`);
    const content = await scrapePage(url);
    
    const preview = content.startsWith('[Error') 
      ? content.substring(0, 50)
      : content.substring(0, 60).replace(/\n/g, ' ');
    
    scraped[id] = { title, url, content, scrapedAt: new Date().toISOString() };
    console.log(`  ${content.startsWith('[Error') ? '✗' : '✓'} ${preview}...`);
    
    if (content.startsWith('[Error')) { errors++; } else { success++; }
    
    if ((i + 1) % 10 === 0) {
      fs.writeFileSync(SCRAPED_FILE, JSON.stringify(scraped, null, 2));
    }
  }
  
  fs.writeFileSync(SCRAPED_FILE, JSON.stringify(scraped, null, 2));
  console.log(`\nDone! ${success} successful, ${errors} errors.`);
}

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
