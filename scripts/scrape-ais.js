/**
 * AIS Website Scraper
 * 
 * Scrapes AIS websites for:
 * - Bulletin announcements
 * - Calendar events
 * - News updates
 * 
 * Schedule: Fridays (cron job or manual)
 * 
 * Usage:
 *   node scrape-ais.js              # Scrape all
 *   node scrape-ais.js bulletin     # Scrape bulletin only
 *   node scrape-ais.js events       # Scrape events only
 *   node scrape-ais.js news         # Scrape news only
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

// Config
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const SCHOOL_DATA_FILE = path.join(DATA_DIR, 'school-data.json');
const SCRAPE_LOG_FILE = path.join(DATA_DIR, 'scrape-log.json');

// AIS Website URLs
const URLS = {
  bulletin: 'https://www.ais.edu.hk/bulletin',
  events: 'https://www.ais.edu.hk/events',
  news: 'https://www.ais.edu.hk/news',
  primary: 'https://www.ais.edu.hk/primary',
  secondary: 'https://www.ais.edu.hk/secondary'
};

// Ensure data dir
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

/**
 * Fetch a URL and return HTML content
 */
function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    
    const options = {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      timeout: 15000
    };
    
    protocol.get(url, options, (res) => {
      // Handle redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const redirectUrl = res.headers.location.startsWith('http') 
          ? res.headers.location 
          : new URL(res.headers.location, url).href;
        return fetchUrl(redirectUrl).then(resolve).catch(reject);
      }
      
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
      res.on('error', reject);
    }).on('error', reject);
  });
}

/**
 * Simple HTML text extraction (no dependencies)
 */
function extractText(html) {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

/**
 * Extract content between tags (simple regex-based)
 */
function extractSection(html, tag, className) {
  const pattern = new RegExp(`<${tag}[^>]*class="[^"]*${className}[^"]*"[^>]*>([\s\S]*?)<\/${tag}>`, 'i');
  const match = html.match(pattern);
  return match ? match[1] : '';
}

/**
 * Extract links with their text
 */
function extractLinks(html, baseUrl) {
  const links = [];
  const linkPattern = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  
  while ((match = linkPattern.exec(html)) !== null) {
    const href = match[1];
    const text = extractText(match[2]).trim();
    
    if (text && text.length > 5 && !text.match(/^(home|about|contact|login|search)$/i)) {
      const fullUrl = href.startsWith('http') ? href : new URL(href, baseUrl).href;
      links.push({ text, url: fullUrl });
    }
  }
  
  return links;
}

/**
 * Extract headings with their following paragraph content
 */
function extractHeadingsWithContent(html) {
  const items = [];
  const headingPattern = /<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>(?:\s*<p[^>]*>([\s\S]*?)<\/p>)?/gi;
  let match;
  
  while ((match = headingPattern.exec(html)) !== null) {
    const title = extractText(match[1]).trim();
    const content = match[2] ? extractText(match[2]).trim() : '';
    
    if (title.length > 3) {
      items.push({ title, content });
    }
  }
  
  return items;
}

/**
 * Parse date from text (various formats)
 */
function parseDate(text) {
  // Look for common date patterns
  const patterns = [
    /(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+(\d{4})/i,
    /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+(\d{1,2}),?\s+(\d{4})/i,
    /(\d{1,2})\/(\d{1,2})\/(\d{4})/,
    /(\d{4})-(\d{2})-(\d{2})/
  ];
  
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const date = new Date(match[0]);
      if (!isNaN(date.getTime())) {
        return date.toISOString();
      }
    }
  }
  
  return null;
}

/**
 * Scrape bulletin page
 */
async function scrapeBulletin() {
  console.log('Scraping bulletin...');
  
  try {
    const html = await fetchUrl(URLS.bulletin);
    const items = [];
    
    // Try to extract bulletin items
    const links = extractLinks(html, URLS.bulletin);
    
    // Filter for likely bulletin entries (date-like or announcement-like)
    for (const link of links.slice(0, 20)) {
      const date = parseDate(link.text);
      if (date || link.text.length > 20) {
        items.push({
          id: `bulletin-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          title: link.text.substring(0, 200),
          url: link.url,
          date: date || new Date().toISOString(),
          scrapedAt: new Date().toISOString()
        });
      }
    }
    
    // Also try headings approach
    const headings = extractHeadingsWithContent(html);
    for (const h of headings.slice(0, 10)) {
      items.push({
        id: `bulletin-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        title: h.title.substring(0, 200),
        content: h.content.substring(0, 500),
        date: parseDate(h.title) || new Date().toISOString(),
        scrapedAt: new Date().toISOString()
      });
    }
    
    console.log(`  Found ${items.length} bulletin items`);
    return items;
    
  } catch (e) {
    console.error(`  Bulletin scrape failed: ${e.message}`);
    return [];
  }
}

/**
 * Scrape events page
 */
async function scrapeEvents() {
  console.log('Scraping events...');
  
  try {
    const html = await fetchUrl(URLS.events);
    const events = [];
    
    // Look for event-like structures
    const links = extractLinks(html, URLS.events);
    
    for (const link of links.slice(0, 30)) {
      const date = parseDate(link.text);
      if (date || link.text.length > 15) {
        events.push({
          id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          title: link.text.substring(0, 200),
          date: date || new Date().toISOString(),
          url: link.url,
          scrapedAt: new Date().toISOString()
        });
      }
    }
    
    console.log(`  Found ${events.length} events`);
    return events;
    
  } catch (e) {
    console.error(`  Events scrape failed: ${e.message}`);
    return [];
  }
}

/**
 * Scrape news page
 */
async function scrapeNews() {
  console.log('Scraping news...');
  
  try {
    const html = await fetchUrl(URLS.news);
    const articles = [];
    
    // Extract article-like content
    const headings = extractHeadingsWithContent(html);
    
    for (const h of headings.slice(0, 10)) {
      articles.push({
        id: `news-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        title: h.title.substring(0, 200),
        content: h.content.substring(0, 500),
        date: parseDate(h.title) || new Date().toISOString(),
        scrapedAt: new Date().toISOString()
      });
    }
    
    // Also check links
    const links = extractLinks(html, URLS.news);
    for (const link of links.slice(0, 10)) {
      if (link.text.length > 20) {
        articles.push({
          id: `news-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          title: link.text.substring(0, 200),
          url: link.url,
          date: new Date().toISOString(),
          scrapedAt: new Date().toISOString()
        });
      }
    }
    
    console.log(`  Found ${articles.length} news articles`);
    return articles;
    
  } catch (e) {
    console.error(`  News scrape failed: ${e.message}`);
    return [];
  }
}

/**
 * Load existing school data
 */
function loadSchoolData() {
  try {
    return JSON.parse(fs.readFileSync(SCHOOL_DATA_FILE, 'utf8'));
  } catch (e) {
    return {
      lastUpdated: new Date().toISOString(),
      announcements: [],
      calendar: [],
      news: [],
      policies: [],
      academic: []
    };
  }
}

/**
 * Save school data
 */
function saveSchoolData(data) {
  data.lastUpdated = new Date().toISOString();
  fs.writeFileSync(SCHOOL_DATA_FILE, JSON.stringify(data, null, 2));
}

/**
 * Log scrape results
 */
function logScrape(results) {
  let log = [];
  try {
    log = JSON.parse(fs.readFileSync(SCRAPE_LOG_FILE, 'utf8'));
  } catch (e) {
    log = [];
  }
  
  log.push({
    timestamp: new Date().toISOString(),
    ...results
  });
  
  // Keep last 50 entries
  log = log.slice(-50);
  fs.writeFileSync(SCRAPE_LOG_FILE, JSON.stringify(log, null, 2));
}

/**
 * Main scrape function
 */
async function scrapeAll(types = ['bulletin', 'events', 'news']) {
  console.log(`\n=== AIS Website Scraper ===`);
  console.log(`Time: ${new Date().toISOString()}`);
  console.log(`Scraping: ${types.join(', ')}\n`);
  
  const results = {
    bulletin: [],
    events: [],
    news: [],
    errors: []
  };
  
  if (types.includes('bulletin')) {
    results.bulletin = await scrapeBulletin();
  }
  
  if (types.includes('events')) {
    results.events = await scrapeEvents();
  }
  
  if (types.includes('news')) {
    results.news = await scrapeNews();
  }
  
  // Update school data
  const data = loadSchoolData();
  
  if (results.bulletin.length > 0) {
    data.announcements = [...results.bulletin, ...data.announcements].slice(0, 50);
  }
  
  if (results.events.length > 0) {
    data.calendar = [...results.events, ...data.calendar].slice(0, 50);
  }
  
  if (results.news.length > 0) {
    data.news = [...results.news, ...data.news].slice(0, 50);
  }
  
  saveSchoolData(data);
  logScrape(results);
  
  console.log('\n=== Summary ===');
  console.log(`Bulletin items: ${results.bulletin.length}`);
  console.log(`Events: ${results.events.length}`);
  console.log(`News articles: ${results.news.length}`);
  console.log(`Data saved to: ${SCHOOL_DATA_FILE}`);
  
  return results;
}

// CLI
if (require.main === module) {
  const args = process.argv.slice(2);
  const types = args.length > 0 ? args : ['bulletin', 'events', 'news'];
  
  scrapeAll(types)
    .then(() => {
      console.log('\nDone!');
      process.exit(0);
    })
    .catch(e => {
      console.error('Scrape failed:', e);
      process.exit(1);
    });
}

module.exports = {
  scrapeAll,
  scrapeBulletin,
  scrapeEvents,
  scrapeNews,
  URLS
};
