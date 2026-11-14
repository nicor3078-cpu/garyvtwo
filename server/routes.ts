import type { Express, Request, Response as ExpressResponse } from "express";
import { createServer, type Server } from "node:http";

type AlternativeProvider = "openrouter";
type ProviderMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

const alternativeProviders: Record<
  AlternativeProvider,
  { name: string; baseUrl: string; model: string }
> = {
  openrouter: {
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
  },
};

function parseAlternativeProvider(value: unknown): AlternativeProvider | null {
  return value === "openrouter" ? value : null;
}

function parseProviderMessages(value: unknown): ProviderMessage[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 25) return null;
  const messages: ProviderMessage[] = [];
  let totalLength = 0;
  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      !["system", "user", "assistant"].includes((item as ProviderMessage).role) ||
      typeof (item as ProviderMessage).content !== "string"
    ) {
      return null;
    }
    const content = (item as ProviderMessage).content;
    if (content.length > 20000) return null;
    totalLength += content.length;
    if (totalLength > 50000) return null;
    messages.push({
      role: (item as ProviderMessage).role,
      content,
    });
  }
  return messages;
}

function providerErrorMessage(provider: AlternativeProvider, status: number): string {
  const name = alternativeProviders[provider].name;
  if (status === 401 || status === 403) {
    return `The ${name} key was rejected. Check the key in Settings and try again.`;
  }
  if (status === 429) {
    return `The ${name} rate limit was reached. Check your provider quota and try again.`;
  }
  if (status >= 500) {
    return `${name} is temporarily unavailable. Try again shortly.`;
  }
  return `${name} could not process the request. Check the model and key, then try again.`;
}

async function callAlternativeProvider(
  provider: AlternativeProvider,
  apiKey: string,
  messages: ProviderMessage[],
  maxTokens: number,
  retryTransient = false,
): Promise<Response> {
  const config = alternativeProviders[provider];
  const attempts = retryTransient ? 2 : 1;
  const retryableStatuses = new Set([408, 429, 500, 502, 503, 504]);
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(`${config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          max_tokens: maxTokens,
          temperature: 0.7,
        }),
        signal: AbortSignal.timeout(retryTransient ? 20000 : 15000),
      });

      if (attempt < attempts - 1 && retryableStatuses.has(response.status)) {
        await response.body?.cancel().catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt >= attempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  throw lastError instanceof Error ? lastError : new Error("OpenRouter request failed.");
}

async function logToSupabase(payload: {
  logic_score: number;
  topic: string;
  student_name: string;
}): Promise<void> {
  const rawUrl = process.env.SUPABASE_URL;
  const rawKey = process.env.SUPABASE_KEY;

  if (!rawUrl || !rawKey) {
    console.warn("SUPABASE_URL or SUPABASE_KEY not set — skipping log");
    return;
  }

  const supabaseUrl = rawUrl.replace(/[\s\u200B-\u200D\uFEFF]/g, "").replace(/\/+$/, "");
  const supabaseKey = rawKey.replace(/[\s\u200B-\u200D\uFEFF]/g, "");

  let endpoint: string;
  try {
    endpoint = new URL("/rest/v1/student_metrics", supabaseUrl).toString();
  } catch (err) {
    console.error(
      `SUPABASE_URL is malformed after sanitization: "${supabaseUrl}" (original: "${rawUrl}")`,
    );
    throw err;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      logic_score: payload.logic_score,
      topic: payload.topic,
      student_name: payload.student_name,
      created_at: new Date().toISOString(),
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    console.error(`Supabase log failed (${response.status}) at ${endpoint}:`, text);
    throw new Error(`Supabase ${response.status}: ${text}`);
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.post("/api/byok/validate", async (req: Request, res: ExpressResponse) => {
    const provider = parseAlternativeProvider(req.body?.activeProvider);
    const apiKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    if (!provider) {
      return res.status(400).json({ error: "Choose OpenRouter in Settings." });
    }
    if (!apiKey || apiKey.length > 2048) {
      return res.status(400).json({ error: "Enter a valid API key." });
    }

    try {
      const upstream = await callAlternativeProvider(
        provider,
        apiKey,
        [{ role: "user", content: "Reply with OK." }],
        1,
      );
      if (!upstream.ok) {
        return res
          .status(upstream.status >= 500 ? 502 : upstream.status)
          .json({ error: providerErrorMessage(provider, upstream.status) });
      }
      return res.json({ valid: true });
    } catch {
      return res
        .status(502)
        .json({ error: `${alternativeProviders[provider].name} could not be reached. Try again shortly.` });
    }
  });

  app.post("/api/byok/chat", async (req: Request, res: ExpressResponse) => {
    const provider = parseAlternativeProvider(req.body?.activeProvider);
    const apiKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    const messages = parseProviderMessages(req.body?.messages);
    if (!provider) {
      return res.status(400).json({ error: "Choose a supported AI provider in Settings." });
    }
    if (!apiKey || apiKey.length > 2048) {
      return res.status(400).json({ error: "The selected provider has no valid API key. Check Settings." });
    }
    if (!messages) {
      return res.status(400).json({ error: "The chat history is invalid. Please try again." });
    }

    try {
      const upstream = await callAlternativeProvider(provider, apiKey, messages, 3072, true);
      if (!upstream.ok) {
        return res
          .status(upstream.status >= 500 ? 502 : upstream.status)
          .json({ error: providerErrorMessage(provider, upstream.status) });
      }
      const result = (await upstream.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const content = result.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        return res.status(502).json({
          error: `${alternativeProviders[provider].name} returned an empty response. Please try again.`,
        });
      }
      return res.json({ content });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "TimeoutError";
      console.warn(
        `OpenRouter chat transport failed after fallback retry (${timedOut ? "timeout" : "network error"}).`,
      );
      return res.status(timedOut ? 504 : 502).json({
        error: timedOut
          ? "OpenRouter's free model pool did not respond in time. Try again shortly."
          : "OpenRouter could not be reached. Check your connection and try again.",
      });
    }
  });

  app.post("/api/log-metrics", async (req: Request, res: ExpressResponse) => {
    try {
      const { logic_score, topic, student_name } = req.body;

      if (
        typeof logic_score !== "number" ||
        typeof topic !== "string" ||
        typeof student_name !== "string"
      ) {
        return res.status(400).json({ error: "Invalid payload" });
      }

      await logToSupabase({ logic_score, topic, student_name });
      res.json({ ok: true });
    } catch (error) {
      console.error("Error in log-metrics:", error);
      res.status(500).json({ error: "Failed to log metrics" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
