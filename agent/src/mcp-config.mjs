// Prints the configuration that adds the Qustody MCP server, with the demo session, to an AI
// assistant, using the absolute paths of this checkout. It is the `mcpServers` format that
// most MCP clients read:
//
//   pnpm mcp:config           the configuration, plus example requests
//   pnpm mcp:config --json    the configuration only, to pipe into a file
import { MCP_SERVER, demoEnv } from './demo-session.mjs';

const json = { mcpServers: { qustody: { command: process.execPath, args: [MCP_SERVER], env: demoEnv() } } };

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(json, null, 2));
} else {
  console.log('Add this to your MCP client’s configuration (mcpServers):\n');
  console.log(JSON.stringify(json, null, 2));
  console.log('\nThen ask the assistant, for example:');
  console.log('  "Check my Qustody account, then pay for https://qustody-site.vercel.app/api/paid/pq-brief"');
  console.log('  "Now buy the report at https://qustody-site.vercel.app/api/paid/pq-report"  (1 USDC: over the cap, refused)');
}
