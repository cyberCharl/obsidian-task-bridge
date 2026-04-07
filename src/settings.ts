import { App, PluginSettingTab, Setting } from "obsidian";
import TaskBridgePlugin from "../main";
import { DEFAULT_SETTINGS } from "./types";

export class TaskBridgeSettingTab extends PluginSettingTab {
  plugin: TaskBridgePlugin;

  constructor(app: App, plugin: TaskBridgePlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Task Bridge Settings" });

    new Setting(containerEl)
      .setName("Enable server")
      .setDesc("Start the HTTP server when Obsidian opens.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.enabled)
          .onChange(async (value) => {
            this.plugin.settings.enabled = value;
            await this.plugin.saveSettings();
            if (value) {
              this.plugin.server.start();
            } else {
              this.plugin.server.stop();
            }
          })
      );

    new Setting(containerEl)
      .setName("Port")
      .setDesc(`HTTP port the server listens on. Default: ${DEFAULT_SETTINGS.port}`)
      .addText((text) =>
        text
          .setPlaceholder(String(DEFAULT_SETTINGS.port))
          .setValue(String(this.plugin.settings.port))
          .onChange(async (value) => {
            const port = parseInt(value, 10);
            if (!isNaN(port) && port > 0 && port < 65536) {
              this.plugin.settings.port = port;
              await this.plugin.saveSettings();
            }
          })
      );

    new Setting(containerEl)
      .setName("API key")
      .setDesc("Optional Bearer token for authentication. Leave blank to disable auth.")
      .addText((text) =>
        text
          .setPlaceholder("Leave blank for no auth")
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Allowed origins")
      .setDesc("Comma-separated list of allowed CORS origins. Default: localhost")
      .addText((text) =>
        text
          .setPlaceholder("localhost")
          .setValue(this.plugin.settings.allowedOrigins)
          .onChange(async (value) => {
            this.plugin.settings.allowedOrigins = value;
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl("h3", { text: "Quick reference" });
    containerEl.createEl("p", {
      text: `Server URL: http://localhost:${this.plugin.settings.port}/api/v1/`,
    });
    containerEl.createEl("p", {
      text: "Endpoints: GET /tasks, POST /tasks, GET /tasks/:id, PATCH /tasks/:id, DELETE /tasks/:id, GET /health",
    });
  }
}
