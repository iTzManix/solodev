import { describe, expect, test } from 'bun:test';
import {
  extractJsonFromModelText,
  GeminiProvider,
} from '@/modules/ai/server/gemini-provider';
import { createAiProvider } from '@/modules/ai/server/provider-factory';
import { NullProvider } from '@/modules/ai/server/null-provider';
import {
  checkInMemoryRateLimit,
  resetInMemoryRateLimit,
} from '@/modules/ai/server/rate-limit';

describe('modules/ai', () => {
  test('extracts plain and fenced JSON from model text', () => {
    resetInMemoryRateLimit();
    expect(extractJsonFromModelText('{"ok":true}')).toEqual({ ok: true });
    expect(extractJsonFromModelText('```json\n{"title":"Push"}\n```')).toEqual({
      title: 'Push',
    });
    expect(extractJsonFromModelText('[{"ok":true}]')).toEqual({ ok: true });
  });

  test('GeminiProvider sends minimal thinkingConfig for fast Gemini 3 models', async () => {
    let sentBody = '';
    const mockFetch: typeof fetch = async (_input, init) => {
      sentBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const provider = new GeminiProvider({
      apiKey: 'test-gemini-key-12345',
      primaryModel: 'gemini-3.1-flash-lite',
      fallbackModel: 'gemini-3.5-flash-lite',
      minimalThinking: true,
      fetchImpl: mockFetch,
    });

    const result = await provider.generateAudioJson({
      feature: 'nutrition_parse_meal_audio',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      audioBase64: 'AAAA',
      mimeType: 'audio/wav',
      timeoutMs: 15_000,
    });

    expect(result.ok).toBe(true);
    const parsedBody = JSON.parse(sentBody) as {
      generationConfig?: { thinkingConfig?: { thinkingLevel?: string } };
    };
    expect(parsedBody.generationConfig?.thinkingConfig?.thinkingLevel).toBe('minimal');
  });

  test('GeminiProvider calls primary model with x-goog-api-key header', async () => {
    const calls: Array<{ url: string; apiKey: string | null }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      calls.push({ url: String(input), apiKey: headers.get('x-goog-api-key') });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '{"title":"Push","exercises":[]}' }],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 45 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const provider = new GeminiProvider({
      apiKey: 'test-gemini-key-12345',
      primaryModel: 'gemini-helium',
      fallbackModel: 'gemini-3.1-flash-lite',
      fetchImpl: mockFetch,
    });

    const result = await provider.generateVisionJson({
      feature: 'fitness_parse_tile',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      imageBase64: 'AAAA',
      mimeType: 'image/jpeg',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.model).toBe('gemini-helium');
      expect(result.fallbackUsed).toBe(false);
      expect(result.inputTokens).toBe(120);
      expect(result.outputTokens).toBe(45);
    }
    expect(calls.length).toBe(1);
    expect(calls[0]?.url).toContain('gemini-helium:generateContent');
    expect(calls[0]?.apiKey).toBe('test-gemini-key-12345');
  });

  test('GeminiProvider falls back to secondary model on 429', async () => {
    const modelsHit: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      modelsHit.push(url);
      if (url.includes('gemini-helium')) {
        return new Response('rate limit', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"title":"Pull","exercises":[]}' }] } }],
          usageMetadata: { promptTokenCount: 90, candidatesTokenCount: 30 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const provider = new GeminiProvider({
      apiKey: 'test-gemini-key-12345',
      primaryModel: 'gemini-helium',
      fallbackModel: 'gemini-3.1-flash-lite',
      fetchImpl: mockFetch,
    });

    const result = await provider.generateVisionJson({
      feature: 'fitness_parse_tile',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      imageBase64: 'AAAA',
      mimeType: 'image/jpeg',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.model).toBe('gemini-3.1-flash-lite');
      expect(result.fallbackUsed).toBe(true);
    }
    expect(modelsHit.length).toBe(2);
  });

  test('GeminiProvider generateTextJson sends text-only JSON request and supports fallback', async () => {
    const modelsHit: string[] = [];
    let bodySent = '';
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      modelsHit.push(url);
      bodySent = String(init?.body ?? '');
      if (url.includes('gemini-3.1-flash-lite')) {
        return new Response('not found', { status: 404 });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: '{"summary":"Buen ritmo","items":[{"title":"A","detail":"d1","tag":"Foco"},{"title":"B","detail":"d2","tag":"Hábito"}]}',
                  },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 55 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const provider = new GeminiProvider({
      apiKey: 'test-gemini-key-12345',
      primaryModel: 'gemini-3.1-flash-lite',
      fallbackModel: 'gemini-2.5-flash',
      fetchImpl: mockFetch,
    });

    const result = await provider.generateTextJson({
      feature: 'ai_suggestions_daily_focus',
      systemPrompt: 'sys',
      userPrompt: 'hola',
    });

    expect(result.ok).toBe(true);
    expect(bodySent).not.toContain('inlineData');
    if (result.ok) {
      expect(result.model).toBe('gemini-2.5-flash');
      expect(result.fallbackUsed).toBe(true);
    }
    expect(modelsHit.length).toBe(2);
  });

  test('GeminiProvider generateAudioJson sends inlineData with audio mimeType', async () => {
    let bodySent = '';
    const mockFetch: typeof fetch = async (_input, init) => {
      bodySent = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"text":"Hola mundo"}' }] } }],
          usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 15 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const provider = new GeminiProvider({
      apiKey: 'test-gemini-key-12345',
      primaryModel: 'gemini-3.1-flash-lite',
      fallbackModel: 'gemini-helium',
      fetchImpl: mockFetch,
    });

    const result = await provider.generateAudioJson({
      feature: 'ai_transcribe_audio',
      systemPrompt: 'sys',
      userPrompt: 'transcribe',
      audioBase64: 'GkXfow==',
      mimeType: 'audio/webm',
    });

    expect(result.ok).toBe(true);
    expect(bodySent).toContain('"mimeType":"audio/webm"');
    expect(bodySent).toContain('"inlineData"');
  });

  test('createAiProvider routes fast tier to primary and reasoning tier to helium', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevPrimary = process.env.GEMINI_MODEL_PRIMARY;
    const prevReasoning = process.env.GEMINI_MODEL_REASONING;
    const prevFallback = process.env.GEMINI_MODEL_FALLBACK;
    process.env.GEMINI_API_KEY = 'test-gemini-key-123456';
    process.env.GEMINI_MODEL_PRIMARY = 'gemini-3.1-flash-lite';
    process.env.GEMINI_MODEL_REASONING = 'gemini-helium';
    process.env.GEMINI_MODEL_FALLBACK = 'gemini-helium';

    try {
      const hitUrls: string[] = [];
      const mockFetch: typeof fetch = async (input) => {
        hitUrls.push(String(input));
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
            usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const fast = createAiProvider({ aiEnabled: true, tier: 'fast', fetchImpl: mockFetch });
      const reasoning = createAiProvider({ aiEnabled: true, tier: 'reasoning', fetchImpl: mockFetch });

      await fast.generateTextJson({ feature: 'f', systemPrompt: 's', userPrompt: 'u' });
      await reasoning.generateTextJson({ feature: 'r', systemPrompt: 's', userPrompt: 'u' });

      expect(hitUrls[0]).toContain('gemini-3.1-flash-lite:generateContent');
      expect(hitUrls[1]).toContain('gemini-helium:generateContent');
    } finally {
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
      if (prevPrimary === undefined) delete process.env.GEMINI_MODEL_PRIMARY;
      else process.env.GEMINI_MODEL_PRIMARY = prevPrimary;
      if (prevReasoning === undefined) delete process.env.GEMINI_MODEL_REASONING;
      else process.env.GEMINI_MODEL_REASONING = prevReasoning;
      if (prevFallback === undefined) delete process.env.GEMINI_MODEL_FALLBACK;
      else process.env.GEMINI_MODEL_FALLBACK = prevFallback;
    }
  });

  test('NullProvider returns AI_DISABLED for vision, audio and text when disabled', async () => {
    const provider = new NullProvider('disabled');
    const visionResult = await provider.generateVisionJson();
    const audioResult = await provider.generateAudioJson();
    const textResult = await provider.generateTextJson();
    expect(visionResult.ok).toBe(false);
    expect(audioResult.ok).toBe(false);
    expect(textResult.ok).toBe(false);
    if (!textResult.ok) {
      expect(textResult.code).toBe('AI_DISABLED');
      expect(textResult.status).toBe(403);
    }
  });

  test('in-memory rate limit enforces hourly quota per owner', () => {
    resetInMemoryRateLimit();
    const base = 1_700_000_000_000;
    expect(checkInMemoryRateLimit('u1', base, 2).allowed).toBe(true);
    expect(checkInMemoryRateLimit('u1', base + 1000, 2).allowed).toBe(true);
    expect(checkInMemoryRateLimit('u1', base + 2000, 2).allowed).toBe(false);
    // Different owner is unaffected
    expect(checkInMemoryRateLimit('u2', base + 2000, 2).allowed).toBe(true);
    // After 1 hour window expires
    expect(checkInMemoryRateLimit('u1', base + 3_600_001, 2).allowed).toBe(true);
  });
});
