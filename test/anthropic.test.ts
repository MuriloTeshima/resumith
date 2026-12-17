import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { anthropicClient } from "../src/llm/anthropic.ts";

type Reply = { text?: string; stop?: string; status?: number };

/** Answers requests with fixed streaming responses and records the request bodies. */
function setup(...replies: Reply[]) {
  const bodies: any[] = [];
  const fetch = async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    const r = replies.shift()!;
    if (r.status) {
      return Response.json({ type: "error", error: { type: "error", message: "no" } }, { status: r.status });
    }
    const events = [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "test", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: r.text ?? "" } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: r.stop ?? "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
      { type: "message_stop" },
    ];
    return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), {
      headers: { "content-type": "text/event-stream" },
    });
  };
  const sdk = new Anthropic({ apiKey: "test", maxRetries: 0, fetch: fetch as typeof globalThis.fetch });
  const ask = () =>
    anthropicClient("test", sdk).generateObject({ step: "tailor", system: "s", input: "i", schema: z.object({ ok: z.boolean() }) });
  return { bodies, ask };
}

describe("anthropicClient", () => {
  it("returns validated data and token usage", async () => {
    const { ask, bodies } = setup({ text: '{"ok":true}' });
    expect(await ask()).toEqual({ data: { ok: true }, usage: { input: 10, output: 5 } });
    expect(bodies[0].output_config).toMatchObject({ effort: "high", format: { type: "json_schema" } });
  });

  it("retries once when the data is invalid, and adds up usage", async () => {
    const { ask, bodies } = setup({ text: '{"ok":"yes"}' }, { text: '{"ok":false}' });
    expect(await ask()).toEqual({ data: { ok: false }, usage: { input: 20, output: 10 } });
    expect(bodies[1].messages).toHaveLength(3);
  });

  it.each<[string, Reply[], RegExp]>([
    ["invalid data twice", [{ text: "{" }, { text: "{" }], /invalid data twice/],
    ["a refusal", [{ stop: "refusal" }], /declined/],
    ["a truncated response", [{ text: "{", stop: "max_tokens" }], /too long/],
    ["rejected credentials", [{ status: 401 }], /rejected the credentials/],
    ["an unknown model", [{ status: 404 }], /"test" was not found/],
  ])("explains %s", async (_, replies, message) => {
    await expect(setup(...replies).ask()).rejects.toThrow(message);
  });
});
