import type { PipelineStep, StepRecord } from "@resumith/core";
import { t } from "@/messages/en.ts";
import type { StreamEvent } from "./server.ts";

/** A failure with a message that can be shown to the user as it is. */
export class AppError extends Error {}

async function failure(response: Response) {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return new AppError(body?.error ?? t.errors.unknown);
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const response = await fetch(path, { method: "POST", ...init }).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new AppError(t.errors.offline);
  });
  if (!response.ok) throw await failure(response);
  return response;
}

export async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const init = { body: JSON.stringify(body), headers: { "content-type": "application/json" }, signal };
  return (await send(path, init)).json() as Promise<T>;
}

export async function readFile(file: File): Promise<string> {
  const body = new FormData();
  body.set("file", file);
  return ((await (await send("/api/file", { body })).json()) as { text: string }).text;
}

/** Calls a pipeline endpoint and reports each step as it starts. */
export async function runSteps<T>(
  path: string,
  body: unknown,
  onStep: (step: PipelineStep) => void,
  signal: AbortSignal,
): Promise<{ result: T; usage: StepRecord[] }> {
  const init = { body: JSON.stringify(body), headers: { "content-type": "application/json" }, signal };
  const reader = (await send(path, init)).body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new AppError(t.errors.interrupted);
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) {
      const event = JSON.parse(line) as StreamEvent<T>;
      if (event.type === "step") onStep(event.step);
      else if (event.type === "error") throw new AppError(event.message);
      else return { result: event.result, usage: event.usage };
    }
  }
}
