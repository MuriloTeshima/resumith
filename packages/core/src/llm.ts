import type { ZodType } from "zod";

export type PipelineStep = "extract" | "analyze" | "match" | "tailor" | "review" | "repair";
export type TokenUsage = { input: number; output: number };

export interface LlmClient {
  readonly model: string;
  generateObject<T>(request: {
    step: PipelineStep;
    system: string;
    input: string;
    schema: ZodType<T>;
    signal?: AbortSignal;
  }): Promise<{ data: T; usage: TokenUsage }>;
}

/** A failure with a message that can be shown to the user as it is. */
export class LlmError extends Error {}
