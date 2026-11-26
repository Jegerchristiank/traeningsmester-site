import { strict as assert } from 'node:assert';
import test from 'node:test';
import { databaseConnectionUrl } from '../api/_lib/mcp/database.js';

test('MCP uses transaction mode for the Supabase shared pooler', () => {
  const host = 'aws-0-eu-central-1.pooler.supabase.com';
  for (const port of ['', ':5432', ':6543']) {
    const url = databaseConnectionUrl(`postgresql://tm_mcp_server.project:fixture@${host}${port}/postgres`);
    assert.equal(url.hostname, host);
    assert.equal(url.username, 'tm_mcp_server.project');
    assert.equal(url.port, '6543');
  }
});

test('MCP preserves direct and test connections and requires its dedicated role', () => {
  for (const host of ['db.project.supabase.co:5432', '127.0.0.1:54921']) {
    const url = `postgresql://tm_mcp_test:fixture@${host}/postgres`;
    assert.equal(databaseConnectionUrl(url).href, url);
  }
  assert.throws(() => databaseConnectionUrl('postgresql://postgres.project@aws-0-eu-central-1.pooler.supabase.com/postgres'), /MCP_REQUIRES_DEDICATED_DATABASE_ROLE/);
});
