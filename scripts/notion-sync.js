#!/usr/bin/env node
// notion-sync.js — Pulls AIS School Data from Notion and saves to local cache
// Run manually or via cron every 30 minutes

const fs = require('fs');
const path = require('path');

const NOTION_API_KEY = process.env.NOTION_API_KEY;
const DATABASE_ID = '3532d9694d3e81fb9fa1d892fe11e08b';
const CACHE_FILE = path.join(__dirname, '..', 'notion-cache.json');

async function fetchNotionDatabase() {
  const url = `https://api.notion.com/v1/databases/${DATABASE_ID}/query`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${NOTION_API_KEY}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      sorts: [{ property: 'Date', direction: 'descending' }]
    })
  });

  if (!response.ok) {
    throw new Error(`Notion API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

function parseEntry(page) {
  const props = page.properties;
  
  return {
    id: page.id,
    title: props.Title?.title?.[0]?.plain_text || 'Untitled',
    date: props.Date?.date?.start || null,
    summary: props.Summary?.rich_text?.[0]?.plain_text || '',
    archiveUrl: props['Archive URL']?.url || null,
    tags: (props.Tags?.multi_select || []).map(t => t.name),
    source: props.Source?.select?.name || 'Unknown',
    calendarEvents: props['Calendar Events']?.rich_text?.[0]?.plain_text || '',
    lastUpdated: page.last_edited_time
  };
}

async function sync() {
  if (!NOTION_API_KEY) {
    console.error('ERROR: NOTION_API_KEY not set');
    process.exit(1);
  }

  console.log('Syncing Notion database...');
  
  try {
    const data = await fetchNotionDatabase();
    const entries = data.results.map(parseEntry);
    
    const cache = {
      syncedAt: new Date().toISOString(),
      totalEntries: entries.length,
      entries: entries
    };
    
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
    console.log(`✓ Synced ${entries.length} entries to ${CACHE_FILE}`);
    
    // Print summary
    const sources = {};
    entries.forEach(e => {
      sources[e.source] = (sources[e.source] || 0) + 1;
    });
    console.log('By source:', sources);
    
    return cache;
  } catch (err) {
    console.error('Sync failed:', err.message);
    process.exit(1);
  }
}

// Run if called directly, export if required
if (require.main === module) {
  sync();
} else {
  module.exports = { sync, fetchNotionDatabase, parseEntry };
}
