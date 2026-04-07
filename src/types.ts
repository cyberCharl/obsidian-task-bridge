export interface TaskItem {
  id: string;
  description: string;
  status: "open" | "done" | "cancelled" | "in_progress";
  priority: "highest" | "high" | "medium" | "low" | "lowest" | null;
  tags: string[];
  dueDate: string | null;
  scheduledDate: string | null;
  startDate: string | null;
  createdDate: string | null;
  doneDate: string | null;
  recurrence: string | null;
  filePath: string;
  lineNumber: number;
  rawLine: string;
}

export interface ApiError {
  error: string;
  code: string;
}

export interface PluginSettings {
  enabled: boolean;
  port: number;
  apiKey: string;
  allowedOrigins: string;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  enabled: true,
  port: 27124,
  apiKey: "",
  allowedOrigins: "localhost",
};

export interface TaskListResponse {
  tasks: TaskItem[];
  total: number;
}

export interface TaskQueryParams {
  status?: string;
  tag?: string;
  priority?: string;
  due_before?: string;
  due_after?: string;
  file?: string;
  text?: string;
  limit?: number;
  offset?: number;
}

export interface CreateTaskBody {
  description: string;
  filePath?: string;
  dueDate?: string;
  scheduledDate?: string;
  startDate?: string;
  priority?: string;
  tags?: string[];
  recurrence?: string;
}

export interface UpdateTaskBody {
  description?: string;
  status?: "open" | "done" | "cancelled" | "in_progress";
  dueDate?: string | null;
  scheduledDate?: string | null;
  startDate?: string | null;
  priority?: string | null;
  tags?: string[];
  recurrence?: string | null;
}
