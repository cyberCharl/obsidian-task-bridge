import { IncomingMessage, ServerResponse } from "http";
import { App } from "obsidian";
import { PluginSettings } from "../types";

export function handleHealth(
  _req: IncomingMessage,
  res: ServerResponse,
  app: App,
  settings: PluginSettings,
  version: string
): void {
  const plugins = (app as unknown as { plugins: { plugins: Record<string, unknown> } }).plugins;
  const tasksPluginAvailable = !!plugins?.plugins?.["obsidian-tasks-plugin"];

  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      status: "ok",
      port: settings.port,
      version,
      tasksPluginAvailable,
    })
  );
}
