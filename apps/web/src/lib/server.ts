import "server-only";
import { createRunner, LlmError, type LlmClient, type PipelineStep, type Runner, type StepRecord } from "@resumith/core";
import { anthropicClient, fakeClient, fakeResponses } from "@resumith/llm";
import type { z } from "zod";

export const isExample = () => process.env.RESUMITH_FAKE === "1";
const client = (): LlmClient => (isExample() ? fakeClient(fakeResponses) : anthropicClient());

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * Another website open in the same browser must not be able to spend the user's
 * credit. This rejects cross-site requests, and hostnames that point to this machine.
 */
export function guard(request: Request): Response | null {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  const sameOrigin = origin !== null && URL.canParse(origin) && new URL(origin).host === host;
  return LOCAL.test(host) && sameOrigin ? null : fail("This request did not come from the app.", 403);
}

export const fail = (message: string, status = 400) => Response.json({ error: message }, { status });

export type StreamEvent<T> =
  | { type: "step"; step: PipelineStep }
  | { type: "done"; result: T; usage: StepRecord[] }
  | { type: "error"; message: string };

/** Validates the body, runs pipeline steps, and streams progress as one JSON object per line. */
export async function streamSteps<B, T>(
  request: Request,
  schema: z.ZodType<B>,
  run: (runner: Runner, body: B) => Promise<T>,
): Promise<Response> {
  const rejected = guard(request);
  if (rejected) return rejected;
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("The app sent incomplete data. Reload the page and try again.");

  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamEvent<T>) => {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const runner = createRunner(client(), (step) => send({ type: "step", step }), abort.signal);
        const result = await run(runner, body.data);
        send({ type: "done", result, usage: runner.steps });
      } catch (error) {
        // Only the error's type is logged, because messages can contain resume text.
        if (!(error instanceof LlmError) && !abort.signal.aborted) {
          console.error("Pipeline error:", error instanceof Error ? error.name : typeof error);
        }
        send({ type: "error", message: error instanceof LlmError ? error.message : "Something went wrong. Try again." });
      }
      if (!abort.signal.aborted) controller.close();
    },
    cancel: () => abort.abort(),
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
