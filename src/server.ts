import * as http from "http";
import { App, Notice } from "obsidian";
import { PluginSettings } from "./types";
import { TasksApi } from "./tasks-api";
import { handleHealth } from "./routes/health";
import { handleTasks } from "./routes/tasks";

export class TaskBridgeServer {
  private server: http.Server | null = null;
  private app: App;
  private settings: PluginSettings;
  private version: string;
  private api: TasksApi;

  constructor(app: App, settings: PluginSettings, version: string) {
    this.app = app;
    this.settings = settings;
    this.version = version;
    this.api = new TasksApi(app);
  }

  updateSettings(settings: PluginSettings): void {
    this.settings = settings;
    this.api = new TasksApi(this.app);
  }

  start(): void {
    if (this.server) return;

    this.server = http.createServer((req, res) => {
      this.handleRequest(req, res);
    });

    this.server.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") {
        new Notice(`Task Bridge: Port ${this.settings.port} is already in use. Change the port in settings.`);
      } else {
        new Notice(`Task Bridge: Server error — ${err.message}`);
      }
      this.server = null;
    });

    this.server.listen(this.settings.port, "127.0.0.1", () => {
      console.log(`Task Bridge: HTTP server listening on port ${this.settings.port}`);
    });
  }

  stop(): void {
    if (!this.server) return;
    this.server.close(() => {
      console.log("Task Bridge: HTTP server stopped");
    });
    this.server = null;
  }

  private setCorsHeaders(res: http.ServerResponse): void {
    const origins = this.settings.allowedOrigins
      .split(",")
      .map((o) => o.trim())
      .join(", ");
    res.setHeader("Access-Control-Allow-Origin", origins || "localhost");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }

  private isAuthorized(req: http.IncomingMessage): boolean {
    if (!this.settings.apiKey) return true;
    const auth = req.headers["authorization"];
    return auth === `Bearer ${this.settings.apiKey}`;
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    this.setCorsHeaders(res);

    // Preflight
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (!this.isAuthorized(req)) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized", code: "UNAUTHORIZED" }));
      return;
    }

    const url = new URL(req.url ?? "/", `http://localhost`);
    const pathname = url.pathname;
    const method = req.method ?? "GET";

    if (pathname === "/api/v1/health") {
      handleHealth(req, res, this.app, this.settings, this.version);
      return;
    }

    if (pathname.startsWith("/api/v1/tasks")) {
      handleTasks(req, res, this.api, pathname, method).catch((err) => {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: String(err), code: "INTERNAL_ERROR" }));
      });
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found", code: "NOT_FOUND" }));
  }
}
