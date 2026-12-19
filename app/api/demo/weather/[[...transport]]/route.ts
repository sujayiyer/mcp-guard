// Demo downstream server: Weather (wraps Open-Meteo, keyless).
import { createMcpHandler } from "mcp-handler";
import { withInternalAuth } from "@/lib/gateway/internal";
import { registerWeatherTools } from "@/lib/demo/weather";

const mcp = createMcpHandler(registerWeatherTools, {
  serverInfo: { name: "mcpguard-weather", version: "0.1.0" },
});

const handler = withInternalAuth(mcp);

export { handler as GET, handler as POST, handler as DELETE };
