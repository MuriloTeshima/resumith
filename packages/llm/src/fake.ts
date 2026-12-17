import type { LlmClient, PipelineStep } from "@resumith/core";

/** Returns fixed responses in order, for tests and for running without a key. */
export function fakeClient(responses: Partial<Record<PipelineStep, unknown[]>>): LlmClient & { inputs: string[] } {
  const queues = structuredClone(responses);
  const inputs: string[] = [];
  return {
    model: "fake",
    inputs,
    async generateObject({ step, input, schema }) {
      inputs.push(input);
      const next = queues[step]?.shift();
      if (next === undefined) throw new Error(`The fake client has no response left for "${step}".`);
      return { data: schema.parse(next), usage: { input: 0, output: 0 } };
    },
  };
}
