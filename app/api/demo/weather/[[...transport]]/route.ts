// Demo downstream server: Weather (wraps Open-Meteo, keyless).
import { createMcpHandler } from "mcp-handler";
import { registerWeatherTools } from "@/lib/demo/weather";

const handler = createMcpHandler(registerWeatherTools, {
  serverInfo: { name: "mcpguard-weather", version: "0.1.0" },
});

export { handler as GET, handler as POST, handler as DELETE };
