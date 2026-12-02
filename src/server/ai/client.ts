import "server-only";
import OpenAI from "openai";
import { isAiConfigured } from "@/server/config";

export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI is not configured. Add OPENAI_API_KEY to .env.local and restart the server.");
  }
}

/** A user-facing AI failure with a safe, plain-language message. */
export class AiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

let client: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!isAiConfigured()) throw new AiNotConfiguredError();
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 2, timeout: 120_000 });
  return client;
}

/** Converts SDK errors into messages that are safe and useful to show. */
export function toAiError(err: unknown): Error {
  if (err instanceof AiNotConfiguredError || err instanceof AiRequestError) return err;
  if (err instanceof OpenAI.APIError) {
    const status = err.status ?? 502;
    if (status === 401) return new AiRequestError("The OpenAI API key was rejected. Check OPENAI_API_KEY in .env.local.", 502);
    if (status === 429) return new AiRequestError("OpenAI rate limit or quota reached. Wait a moment, or check the account's billing and limits.", 429);
    if (status === 404) return new AiRequestError("The configured OpenAI model isn't available to this API key.", 502);
    return new AiRequestError(`OpenAI request failed (${status}). Please try again.`, 502);
  }
  if (err instanceof Error && err.name === "APIConnectionTimeoutError") {
    return new AiRequestError("OpenAI took too long to respond. Please try again.", 504);
  }
  console.error("[ai] unexpected error", err);
  return new AiRequestError("The AI request failed unexpectedly. Please try again.", 502);
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export function usageOf(response: { usage?: { input_tokens: number; output_tokens: number } | null }): Usage {
  return {
    inputTokens: response.usage?.input_tokens ?? 0,
    outputTokens: response.usage?.output_tokens ?? 0,
  };
}
