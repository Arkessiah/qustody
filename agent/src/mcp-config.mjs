// Prints how to add the Qustody MCP server, with the demo session, to an AI assistant, using
// the absolute paths of this checkout:
//
//   pnpm mcp:config           Claude Code command, plus JSON for any other MCP client
//   pnpm mcp:config --json    the JSON only (for `claude --mcp-config`, Claude Desktop, Cursor...)
import { MCP_SERVER, demoEnv } from './demo-session.mjs';

const env = demoEnv();
const json = { mcpServers: { qustody: { command: process.execPath, args: [MCP_SERVER], env } } };

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(json, null, 2));
} else {
  const q = (s) => `'${s.replaceAll("'", "'\\''")}'`;
  const flags = Object.entries(env).map(([k, v]) => `-e ${k}=${q(v)}`).join(' ');
  console.log('Claude Code:\n');
  console.log(`claude mcp add qustody ${flags} -- ${q(process.execPath)} ${q(MCP_SERVER)}\n`);
  console.log('Claude Desktop, Cursor or any other MCP client (add to its mcpServers):\n');
  console.log(JSON.stringify(json, null, 2));
  console.log('\nThen ask the assistant, for example:');
  console.log('  "Check my Qustody account, then pay for https://qustody-site.vercel.app/api/paid/pq-brief"');
  console.log('  "Now buy the report at https://qustody-site.vercel.app/api/paid/pq-report"  (1 USDC: over the cap, refused)');
}
