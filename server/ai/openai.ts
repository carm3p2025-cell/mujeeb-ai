import type { AIResult } from '../types.js';
import { buildSystemPrompt } from './gemini.js';
import type { AIInput } from './simulator.js';

async function transcribeWithWhisper(
  mediaBase64: string,
  mimeType: string,
  apiKey: string
): Promise<string> {
  const buffer = Buffer.from(mediaBase64, 'base64');
  const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'm4a' : 'mp3';
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), `voice.${ext}`);
  form.append('model', 'whisper-1');
  form.append('language', 'ar');

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Whisper error (${res.status})`);
  }
  const data = (await res.json()) as { text?: string };
  return data.text || '';
}

export async function runOpenAI(input: AIInput, apiKey: string): Promise<AIResult> {
  const model = input.settings.openai_model || 'gpt-4o-mini';
  let transcript: string | undefined;
  let userText = input.messageText;

  if (input.mediaType === 'audio' && input.mediaBase64 && input.mediaMimeType) {
    transcript = await transcribeWithWhisper(input.mediaBase64, input.mediaMimeType, apiKey);
    userText = `${input.messageText ? input.messageText + '\n' : ''}تفريغ الرسالة الصوتية: ${transcript}`;
  }

  const userContent: Array<Record<string, unknown>> = [
    { type: 'text', text: userText || 'أرجو تحليل المرفق والرد على العميل.' },
  ];

  if (input.mediaType === 'image' && input.mediaBase64 && input.mediaMimeType) {
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${input.mediaMimeType};base64,${input.mediaBase64}` },
    });
  }

  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: buildSystemPrompt(input) },
  ];

  if (input.recentHistory && input.recentHistory.length > 0) {
    for (const h of input.recentHistory.slice(-6)) {
      messages.push({
        role: h.sender === 'customer' ? 'user' : 'assistant',
        content: h.content,
      });
    }
  }

  messages.push({ role: 'user', content: userContent });

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.45,
      response_format: { type: 'json_object' },
      messages,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const rawText = data.choices?.[0]?.message?.content;
  if (!rawText) {
    throw new Error('OpenAI returned empty response');
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as Partial<AIResult>;

  return {
    reply: parsed.reply || input.settings.fallback_message,
    publicCommentReply: parsed.publicCommentReply ?? undefined,
    privateDmReply: parsed.privateDmReply ?? undefined,
    intent: parsed.intent || 'استفسار عام',
    sentiment:
      parsed.sentiment === 'positive' || parsed.sentiment === 'negative'
        ? parsed.sentiment
        : 'neutral',
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.85,
    needsHandoff: Boolean(parsed.needsHandoff),
    handoffReason: parsed.handoffReason ?? undefined,
    providerUsed: `openai:${model}`,
    transcript: transcript || parsed.transcript || undefined,
    matchedKnowledge: input.matchedKnowledge.map((m) => ({
      id: m.item.id,
      title: m.item.title,
      category: m.item.category,
      score: m.score,
    })),
  };
}
