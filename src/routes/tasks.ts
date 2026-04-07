import { IncomingMessage, ServerResponse } from "http";
import { URL } from "url";
import { TasksApi } from "../tasks-api";
import { TaskItem, TaskQueryParams, CreateTaskBody, UpdateTaskBody, ApiError } from "../types";

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function sendError(res: ServerResponse, status: number, error: string, code: string): void {
  const body: ApiError = { error, code };
  sendJson(res, status, body);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function applyFilters(tasks: TaskItem[], params: TaskQueryParams): TaskItem[] {
  let result = tasks;

  if (params.status) {
    result = result.filter((t) => t.status === params.status);
  }
  if (params.tag) {
    const tag = params.tag.startsWith("#") ? params.tag : `#${params.tag}`;
    result = result.filter((t) => t.tags.includes(tag));
  }
  if (params.priority) {
    result = result.filter((t) => t.priority === params.priority);
  }
  if (params.due_before) {
    result = result.filter((t) => t.dueDate && t.dueDate <= params.due_before!);
  }
  if (params.due_after) {
    result = result.filter((t) => t.dueDate && t.dueDate >= params.due_after!);
  }
  if (params.file) {
    result = result.filter((t) => t.filePath.includes(params.file!));
  }
  if (params.text) {
    const lower = params.text.toLowerCase();
    result = result.filter((t) => t.description.toLowerCase().includes(lower));
  }

  return result;
}

export async function handleTasks(
  req: IncomingMessage,
  res: ServerResponse,
  api: TasksApi,
  pathname: string,
  method: string
): Promise<void> {
  // GET /api/v1/tasks
  if (pathname === "/api/v1/tasks" && method === "GET") {
    try {
      const url = new URL(req.url ?? "", `http://localhost`);
      const params: TaskQueryParams = {
        status: url.searchParams.get("status") ?? undefined,
        tag: url.searchParams.get("tag") ?? undefined,
        priority: url.searchParams.get("priority") ?? undefined,
        due_before: url.searchParams.get("due_before") ?? undefined,
        due_after: url.searchParams.get("due_after") ?? undefined,
        file: url.searchParams.get("file") ?? undefined,
        text: url.searchParams.get("text") ?? undefined,
        limit: url.searchParams.get("limit") ? parseInt(url.searchParams.get("limit")!, 10) : undefined,
        offset: url.searchParams.get("offset") ? parseInt(url.searchParams.get("offset")!, 10) : undefined,
      };

      let tasks = await api.getAllTasks();
      tasks = applyFilters(tasks, params);

      const total = tasks.length;
      const offset = params.offset ?? 0;
      const limit = params.limit ?? 200;
      const paginated = tasks.slice(offset, offset + limit);

      sendJson(res, 200, { tasks: paginated, total });
    } catch (err) {
      sendError(res, 500, String(err), "INTERNAL_ERROR");
    }
    return;
  }

  // POST /api/v1/tasks
  if (pathname === "/api/v1/tasks" && method === "POST") {
    try {
      const body = await readBody(req) as CreateTaskBody;
      if (!body.description) {
        return sendError(res, 400, "description is required", "MISSING_FIELD");
      }
      const task = await api.createTask(body);
      sendJson(res, 201, task);
    } catch (err) {
      sendError(res, 500, String(err), "INTERNAL_ERROR");
    }
    return;
  }

  // Task by ID: /api/v1/tasks/:id
  const idMatch = pathname.match(/^\/api\/v1\/tasks\/(.+)$/);
  if (idMatch) {
    const id = decodeURIComponent(idMatch[1]);

    if (method === "GET") {
      try {
        const task = await api.getTaskById(id);
        if (!task) return sendError(res, 404, "Task not found", "NOT_FOUND");
        sendJson(res, 200, task);
      } catch (err) {
        sendError(res, 500, String(err), "INTERNAL_ERROR");
      }
      return;
    }

    if (method === "PATCH") {
      try {
        const body = await readBody(req) as UpdateTaskBody;
        const task = await api.updateTask(id, body);
        sendJson(res, 200, task);
      } catch (err) {
        const msg = String(err);
        if (msg.includes("not found")) return sendError(res, 404, "Task not found", "NOT_FOUND");
        sendError(res, 500, msg, "INTERNAL_ERROR");
      }
      return;
    }

    if (method === "DELETE") {
      try {
        await api.deleteTask(id);
        res.writeHead(204);
        res.end();
      } catch (err) {
        const msg = String(err);
        if (msg.includes("not found")) return sendError(res, 404, "Task not found", "NOT_FOUND");
        sendError(res, 500, msg, "INTERNAL_ERROR");
      }
      return;
    }
  }

  sendError(res, 404, "Not found", "NOT_FOUND");
}
