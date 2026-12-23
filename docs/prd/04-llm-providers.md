# PRD 04: LLM Providers

## Goal

Let users choose their provider while the pipeline stays unaware of which one is in use, and make quality differences between models visible.

## Requirements

### Providers and configuration

| ID | Priority | Requirement |
| --- | --- | --- |
| LLM-01 | P0 | Support Anthropic, OpenAI, Google Gemini, and Ollama. |
| LLM-02 | P0 | Read API keys from environment variables only. Never store them in the database, send them to the browser, or write them to logs. |
| LLM-03 | P0 | Let the user select a configured provider and model in Settings. Show which providers are configured without showing their keys. |
| LLM-04 | P0 | Provide a "test connection" action that reports an invalid key, an unknown model, no credit, or an unreachable server. |
| LLM-05 | P0 | Keep a recommended model for each provider in one configuration file, and accept any other model ID. |
| LLM-06 | P1 | Support OpenAI-compatible endpoints through a custom base URL. |
| LLM-07 | P1 | Allow a cheaper model for parsing and analysis and a stronger one for tailoring. |

### Calls

| ID | Priority | Requirement |
| --- | --- | --- |
| LLM-08 | P0 | Validate every response against a schema. If it is invalid, retry once with the validation error, then fail with a clear message. |
| LLM-09 | P0 | Use the provider's native structured output when available, and fall back to prompted JSON when not. |
| LLM-10 | P0 | Set a timeout for each call. Retry rate limits and temporary server errors with increasing delays, up to a fixed limit. |
| LLM-11 | P0 | Let the user cancel a run, which also cancels the request in progress. |
| LLM-12 | P0 | Record the provider, model, step, token counts, duration, and status of each call. Do not record prompts or responses. |
| LLM-13 | P0 | Show the tokens used by each application. |
| LLM-14 | P1 | Show estimated cost when the model's price is known, labeled as an estimate with the date of the price. |

### Transparency

| ID | Priority | Requirement |
| --- | --- | --- |
| LLM-15 | P0 | State in Settings which provider receives the resume data, and link to that provider's data policy. |
| LLM-16 | P0 | Show a notice when the selected model has no published eval results. |

## Interface

The pipeline depends on a small interface owned by Resumith, not on a vendor SDK:

```ts
interface LlmClient {
  generateObject<T>(request: {
    step: PipelineStep;
    system: string;
    input: string;
    schema: ZodType<T>;
    signal?: AbortSignal;
  }): Promise<{ data: T; usage: TokenUsage }>;
}
```

The first implementation uses the [Vercel AI SDK](https://ai-sdk.dev) to avoid maintaining four integrations. Only `packages/llm` may import it, and a lint rule enforces that. A fake client with fixed responses supports tests and development without a key.

## Prompts

- Prompts live in version control beside the step that uses them, and each has a version recorded with the generated result.
- Prompts are shared by all providers. A provider-specific variant needs eval results that justify it.

## Evals

Evals are how the project detects that a prompt or model change made results worse.

- **Where:** the cases, the runner, and the published results are in [`evals/`](../../evals/README.md).
- **Dataset:** at least 20 resume and posting pairs for v0.1, in English and Portuguese, across several professions and levels of experience. All people are fictional. Real resumes are never accepted, even in anonymized form.
- **Automatic measures:** schema validity, unsupported claims, warnings per resume, coverage of supported keywords, length, tokens, and duration.
- **Human review:** a sample scored for clarity, relevance, and natural tone before each release.
- **Hard cases:** career changes, employment gaps, very short resumes, postings with hidden instructions, and postings unrelated to the candidate.
- **Running:** by command, with the maintainer's key. Pull requests from forks do not run paid evals. A prompt change must include before-and-after results.

## Acceptance criteria

- Changing the provider in Settings requires no restart and no pipeline change.
- With no provider configured, the app starts and explains how to add one.
- An automated test confirms that API keys do not appear in logs, API responses, or the browser bundle.
- Every provider has published eval results before v0.1.
