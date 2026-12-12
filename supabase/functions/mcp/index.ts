// Remote MCP connector for the Claude app. URL: /functions/v1/mcp/<CONNECTOR_SECRET>
// Stateless Streamable HTTP: a fresh server + transport per request.
import { McpServer } from "npm:@modelcontextprotocol/sdk@1.32.2/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.32.2/server/webStandardStreamableHttp.js";
import { tokenMatches } from "../_shared/auth.ts";
import { registerTools } from "./tools.ts";

Deno.serve(async (req) => {
  const parts = new URL(req.url).pathname.split("/").filter(Boolean);
  const secret = parts[parts.indexOf("mcp") + 1] ?? null;
  if (!tokenMatches(secret, Deno.env.get("CONNECTOR_SECRET"))) return new Response(null, { status: 404 });

  const server = new McpServer({ name: "hub", version: "0.1.0" });
  registerTools(server);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req);
});
