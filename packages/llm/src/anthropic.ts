import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { LlmError, type LlmClient, type PipelineStep } from "@resumith/core";

export const DEFAULT_MODEL = "claude-opus-5-5";

const EFFORT: Record<PipelineStep, "low" | "medium" | "high"> = {
  extract: "low",
  analyze: "low",
  match: "medium",
  tailor: "high",
  review: "medium",
  repair: "medium",
};

export function anthropicClient(
  model = process.env.RESUMITH_MODEL || DEFAULT_MODEL,
  // Finds an API key or an `ant auth login` profile, and retries temporary errors.
  client = new Anthropic({ timeout: 5 * 60_000 }),
): LlmClient {
  return {
    model,
    async generateObject({ step, system, input, schema, signal }) {
      const { type, schema: jsonSchema } = betaZodOutputFormat(schema);
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: input }];
      const usage = { input: 0, output: 0 };
      for (let attempt = 1; ; attempt++) {
        const response = await client.beta.messages
          .stream(
            {
              model,
              max_tokens: 32_000,
              system,
              messages,
              output_config: { effort: EFFORT[step], format: { type, schema: jsonSchema } },
              // If a safety classifier declines by mistake, the API retries on another model.
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default",
            },
            { signal },
          )
          .finalMessage()
          .catch((error: unknown) => {
            throw explain(error, model);
          });
        const u = response.usage;
        usage.input += u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
        usage.output += u.output_tokens;

        if (response.stop_reason === "refusal") throw new LlmError(`The model declined the "${step}" step.`);
        if (response.stop_reason === "max_tokens") {
          throw new LlmError(`The response for the "${step}" step was too long. Try a shorter resume or posting.`);
        }
        const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
        const result = schema.safeParse(parseJson(text));
        if (result.success) return { data: result.data, usage };
        if (attempt === 2) throw new LlmError(`The model returned invalid data twice in the "${step}" step.`);
        messages.push(
          { role: "assistant", content: response.content },
          { role: "user", content: `That response was invalid: ${result.error.message}\nReturn a corrected one.` },
        );
      }
    },
  };
}

/** Checks the credentials and the model without using tokens. Returns a problem to show, or null. */
export async function checkAnthropic(model = process.env.RESUMITH_MODEL || DEFAULT_MODEL): Promise<string | null> {
  try {
    await new Anthropic({ timeout: 10_000, maxRetries: 1 }).models.retrieve(model);
    return null;
  } catch (error) {
    const explained = explain(error, model);
    if (explained instanceof LlmError) return explained.message;
    throw explained;
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function explain(error: unknown, model: string): unknown {
  // The SDK does not export this class.
  if (error instanceof Error && error.constructor.name === "CredentialsError") {
    return new LlmError("No Anthropic credentials found. Run `ant auth login`, or set ANTHROPIC_API_KEY in .env.");
  }
  if (error instanceof Anthropic.AuthenticationError) {
    return new LlmError("Anthropic rejected the credentials. Run `ant auth login`, or check ANTHROPIC_API_KEY.");
  }
  if (error instanceof Anthropic.NotFoundError) return new LlmError(`The model "${model}" was not found.`);
  if (error instanceof Anthropic.RateLimitError) return new LlmError("Anthropic's rate limit was reached. Try again later.");
  if (error instanceof Anthropic.APIUserAbortError) return error;
  if (error instanceof Anthropic.APIConnectionError) return new LlmError("Could not reach Anthropic. Check the connection.");
  if (error instanceof Anthropic.APIError) return new LlmError(`Anthropic returned an error: ${error.message}`);
  return error;
}
