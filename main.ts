import { Plugin } from "obsidian";
import { PluginSettings, DEFAULT_SETTINGS } from "./src/types";
import { TaskBridgeServer } from "./src/server";
import { TaskBridgeSettingTab } from "./src/settings";

export default class TaskBridgePlugin extends Plugin {
  settings: PluginSettings = DEFAULT_SETTINGS;
  server!: TaskBridgeServer;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.server = new TaskBridgeServer(this.app, this.settings, this.manifest.version);

    if (this.settings.enabled) {
      this.server.start();
    }

    this.addSettingTab(new TaskBridgeSettingTab(this.app, this));

    this.addCommand({
      id: "restart-server",
      name: "Restart HTTP server",
      callback: () => {
        this.server.stop();
        if (this.settings.enabled) {
          this.server.start();
        }
      },
    });
  }

  onunload(): void {
    this.server.stop();
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.server.updateSettings(this.settings);
  }
}
