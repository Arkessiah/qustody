// Drives the MCP server the way an agent would: read the account status, then pay an x402 API.
//
//   QUSTODY_ACCOUNT=C... QUSTODY_SESSION_ID=1 node src/mcp-smoke.mjs <url> [max_usdc]
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const [url, max = '0.1'] = process.argv.slice(2);
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('./mcp.mjs', import.meta.url))],
  env: { ...process.env },
});
const client = new Client({ name: 'qustody-smoke', version: '0.1.0' });
await client.connect(transport);

const show = (title, r) => console.log(`== ${title}${r.isError ? ' (error)' : ''}\n${r.content.map((c) => c.text).join('\n')}`);
console.log('tools:', (await client.listTools()).tools.map((t) => t.name).join(', '));
show('account_status', await client.callTool({ name: 'account_status', arguments: {} }));
if (url) show('pay_api', await client.callTool({ name: 'pay_api', arguments: { url, max_usdc: Number(max) } }));
await client.close();
