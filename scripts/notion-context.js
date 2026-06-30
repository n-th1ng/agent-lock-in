#!/usr/bin/env node
// notion-context.js — Loads cached Notion data and formats it for the bot's context
// Returns a formatted string the LLM can understand

const fs = require('fs');
const path = require('path');

const CACHE_FILE = path.join(__dirname, '..', 'notion-cache.json');

function loadCache() {
  if (!fs.existsSync(CACHE_FILE)) {
    console.error('Cache not found. Run notion-sync.js first.');
    return null;
  }
  
  const cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
  return cache;
}

function loadScrapedContent() {
  const SCRAPED_FILE = path.join(__dirname, '..', 'notion-scraped.json');
  if (!fs.existsSync(SCRAPED_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(SCRAPED_FILE, 'utf-8'));
  } catch (e) {
    return {};
  }
}

function formatContext(cache, options = {}) {
  const { maxEntries = 20, includeOlder = false } = options;
  
  if (!cache || !cache.entries || cache.entries.length === 0) {
    return 'No school data available from Notion.';
  }

  let entries = cache.entries;
  const scraped = loadScrapedContent();
  
  // Filter to only recent entries if requested
  if (!includeOlder) {
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    const recentEntries = entries.filter(e => {
      if (!e.date) return true; // Include undated entries
      return new Date(e.date) >= oneMonthAgo;
    });
    if (recentEntries.length > 0) {
      entries = recentEntries;
    }
  }

  // Limit entries
  entries = entries.slice(0, maxEntries);

  const lines = [
    '=== AIS School Data (from Notion) ===',
    `Last synced: ${cache.syncedAt}`,
    `Total records: ${cache.totalEntries}`,
    '',
    '--- Recent Announcements & Events ---'
  ];

  for (const entry of entries) {
    const parts = [];
    parts.push(`[${entry.source}] ${entry.title}`);
    if (entry.date) parts.push(`Date: ${entry.date}`);
    if (entry.tags.length > 0) parts.push(`Tags: ${entry.tags.join(', ')}`);
    
    // Use scraped content if available, otherwise use summary from Notion
    const scrapedData = scraped[entry.id];
    if (scrapedData && scrapedData.content && !scrapedData.content.startsWith('[Error')) {
      // Clean up scraped content - remove navigation boilerplate
      let content = scrapedData.content
        .replace(/Search this site.*?Skip to main content/s, '')
        .replace(/Embedded Files.*?Skip to navigation/s, '')
        .replace(/AIS (High School Highlights|Head of School Headlines)\s+LatestArchive.*/m, '')
        .trim();
      if (content.length > 800) {
        content = content.substring(0, 800) + '...';
      }
      parts.push(`Content: ${content}`);
    } else if (entry.summary) {
      // Fallback to summary from Notion
      const trimmed = entry.summary.length > 300 
        ? entry.summary.substring(0, 300) + '...'
        : entry.summary;
      parts.push(`Summary: ${trimmed}`);
    }
    
    if (entry.archiveUrl) parts.push(`Link: ${entry.archiveUrl}`);
    lines.push(parts.join(' | '));
    lines.push('');
  }

  lines.push('=== End of School Data ===');
  return lines.join('\n');
}

function getContext(options = {}) {
  const cache = loadCache();
  return formatContext(cache, options);
}

// Run if called directly — prints context
if (require.main === module) {
  const cache = loadCache();
  console.log(getContext({ includeOlder: true }));
} else {
  module.exports = { loadCache, formatContext, getContext };
}
