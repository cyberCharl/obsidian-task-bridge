import { App, TFile, moment } from "obsidian";
import { TaskItem, CreateTaskBody, UpdateTaskBody } from "./types";

// Priority emoji mappings
const PRIORITY_TO_EMOJI: Record<string, string> = {
  highest: "🔺",
  high: "⏫",
  medium: "🔼",
  low: "🔽",
  lowest: "⬇️",
};

const EMOJI_TO_PRIORITY: Record<string, TaskItem["priority"]> = {
  "🔺": "highest",
  "⏫": "high",
  "🔼": "medium",
  "🔽": "low",
  "⬇️": "lowest",
};

const GLOBAL_FILTER = "{task}";

export class TasksApi {
  private app: App;

  constructor(app: App) {
    this.app = app;
  }

  private getTasksPlugin(): unknown | null {
    const plugins = (this.app as unknown as { plugins: { plugins: Record<string, unknown> } }).plugins;
    return plugins?.plugins?.["obsidian-tasks-plugin"] ?? null;
  }

  private parseTaskLine(rawLine: string, filePath: string, lineNumber: number): TaskItem | null {
    // Must contain global filter
    if (!rawLine.includes(GLOBAL_FILTER)) return null;

    // Must be a checkbox
    const checkboxMatch = rawLine.match(/^[\s>]*- \[(.)\]/);
    if (!checkboxMatch) return null;

    const statusChar = checkboxMatch[1];
    let status: TaskItem["status"] = "open";
    if (statusChar === "x" || statusChar === "X") status = "done";
    else if (statusChar === "-") status = "cancelled";
    else if (statusChar === "/") status = "in_progress";

    // Extract description (remove checkbox, global filter, emoji fields)
    let description = rawLine
      .replace(/^[\s>]*- \[.\]\s*/, "")
      .replace(GLOBAL_FILTER, "")
      .trim();

    // Extract dates
    const extractDate = (emoji: string): string | null => {
      const match = description.match(new RegExp(`${emoji}\\s*(\\d{4}-\\d{2}-\\d{2})`));
      return match ? match[1] : null;
    };

    const dueDate = extractDate("📅");
    const scheduledDate = extractDate("⏳");
    const startDate = extractDate("🛫");
    const createdDate = extractDate("➕");
    const doneDate = extractDate("✅");

    // Extract recurrence
    const recurrenceMatch = description.match(/🔁\s*([^📅⏳🛫➕✅⏫🔺🔼🔽⬇️#\n]+)/);
    const recurrence = recurrenceMatch ? recurrenceMatch[1].trim() : null;

    // Extract priority
    let priority: TaskItem["priority"] = null;
    for (const [emoji, p] of Object.entries(EMOJI_TO_PRIORITY)) {
      if (description.includes(emoji)) {
        priority = p;
        break;
      }
    }

    // Extract tags
    const tags = (description.match(/#[a-zA-Z0-9_/-]+/g) ?? []);

    // Clean description — remove all emoji fields and tags
    description = description
      .replace(/[📅⏳🛫➕✅🔁]\s*\d{4}-\d{2}-\d{2}/g, "")
      .replace(/🔁\s*[^📅⏳🛫➕✅⏫🔺🔼🔽⬇️#\n]+/g, "")
      .replace(/[⏫🔺🔼🔽⬇️]/g, "")
      .replace(/#[a-zA-Z0-9_/-]+/g, "")
      .replace(/\s+/g, " ")
      .trim();

    return {
      id: `${filePath}:${lineNumber}`,
      description,
      status,
      priority,
      tags,
      dueDate,
      scheduledDate,
      startDate,
      createdDate,
      doneDate,
      recurrence,
      filePath,
      lineNumber,
      rawLine: rawLine.trim(),
    };
  }

  async getAllTasks(): Promise<TaskItem[]> {
    const tasks: TaskItem[] = [];
    const files = this.app.vault.getMarkdownFiles();

    for (const file of files) {
      const content = await this.app.vault.read(file);
      const lines = content.split("\n");
      lines.forEach((line, index) => {
        const task = this.parseTaskLine(line, file.path, index + 1);
        if (task) tasks.push(task);
      });
    }

    return tasks;
  }

  async getTaskById(id: string): Promise<TaskItem | null> {
    const colonIdx = id.lastIndexOf(":");
    if (colonIdx === -1) return null;

    const filePath = id.slice(0, colonIdx);
    const lineNumber = parseInt(id.slice(colonIdx + 1), 10);
    if (isNaN(lineNumber)) return null;

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) return null;

    const content = await this.app.vault.read(file);
    const lines = content.split("\n");
    const line = lines[lineNumber - 1];
    if (!line) return null;

    return this.parseTaskLine(line, filePath, lineNumber);
  }

  async createTask(body: CreateTaskBody): Promise<TaskItem> {
    const { description, filePath, dueDate, scheduledDate, startDate, priority, tags, recurrence } = body;

    // Build raw task line
    let line = `- [ ] ${description} ${GLOBAL_FILTER}`;
    if (priority && PRIORITY_TO_EMOJI[priority]) line += ` ${PRIORITY_TO_EMOJI[priority]}`;
    if (startDate) line += ` 🛫 ${startDate}`;
    if (scheduledDate) line += ` ⏳ ${scheduledDate}`;
    if (dueDate) line += ` 📅 ${dueDate}`;
    if (recurrence) line += ` 🔁 ${recurrence}`;
    line += ` ➕ ${moment().format("YYYY-MM-DD")}`;
    if (tags && tags.length > 0) line += ` ${tags.map(t => t.startsWith("#") ? t : `#${t}`).join(" ")}`;

    // Determine target file
    const targetPath = filePath ?? `5 - Periodic/Daily/${moment().format("YYYY-MM-DD")}.md`;
    let file = this.app.vault.getAbstractFileByPath(targetPath);

    if (!(file instanceof TFile)) {
      // Create file if it doesn't exist
      file = await this.app.vault.create(targetPath, line + "\n");
      const task = this.parseTaskLine(line, targetPath, 1);
      if (!task) throw new Error("Failed to parse created task");
      return task;
    }

    const content = await this.app.vault.read(file as TFile);
    const newContent = content + (content.endsWith("\n") ? "" : "\n") + line + "\n";
    await this.app.vault.modify(file as TFile, newContent);

    const lineNumber = newContent.split("\n").length - 1;
    const task = this.parseTaskLine(line, targetPath, lineNumber);
    if (!task) throw new Error("Failed to parse created task");
    return task;
  }

  async updateTask(id: string, body: UpdateTaskBody): Promise<TaskItem> {
    const existing = await this.getTaskById(id);
    if (!existing) throw new Error("Task not found");

    const colonIdx = id.lastIndexOf(":");
    const filePath = id.slice(0, colonIdx);
    const lineNumber = parseInt(id.slice(colonIdx + 1), 10);

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) throw new Error("File not found");

    const content = await this.app.vault.read(file);
    const lines = content.split("\n");

    // Merge updates
    const updated: TaskItem = {
      ...existing,
      ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)),
    };

    // Rebuild raw line
    const statusChar = updated.status === "done" ? "x"
      : updated.status === "cancelled" ? "-"
      : updated.status === "in_progress" ? "/"
      : " ";

    let newLine = `- [${statusChar}] ${updated.description} ${GLOBAL_FILTER}`;
    if (updated.priority && PRIORITY_TO_EMOJI[updated.priority]) newLine += ` ${PRIORITY_TO_EMOJI[updated.priority]}`;
    if (updated.startDate) newLine += ` 🛫 ${updated.startDate}`;
    if (updated.scheduledDate) newLine += ` ⏳ ${updated.scheduledDate}`;
    if (updated.dueDate) newLine += ` 📅 ${updated.dueDate}`;
    if (updated.recurrence) newLine += ` 🔁 ${updated.recurrence}`;
    if (updated.createdDate) newLine += ` ➕ ${updated.createdDate}`;
    if (updated.doneDate) newLine += ` ✅ ${updated.doneDate}`;
    if (updated.tags.length > 0) newLine += ` ${updated.tags.join(" ")}`;

    lines[lineNumber - 1] = newLine;
    await this.app.vault.modify(file, lines.join("\n"));

    const result = this.parseTaskLine(newLine, filePath, lineNumber);
    if (!result) throw new Error("Failed to parse updated task");
    return result;
  }

  async deleteTask(id: string): Promise<void> {
    const colonIdx = id.lastIndexOf(":");
    if (colonIdx === -1) throw new Error("Invalid task ID");

    const filePath = id.slice(0, colonIdx);
    const lineNumber = parseInt(id.slice(colonIdx + 1), 10);
    if (isNaN(lineNumber)) throw new Error("Invalid task ID");

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile)) throw new Error("File not found");

    const content = await this.app.vault.read(file);
    const lines = content.split("\n");
    lines.splice(lineNumber - 1, 1);
    await this.app.vault.modify(file, lines.join("\n"));
  }
}
