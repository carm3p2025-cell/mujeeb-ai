import type { AIResult } from '../types.js';
import type { AIInput } from './simulator.js';

export function buildSystemPrompt(input: AIInput): string {
  const { settings, matchedKnowledge, channelType } = input;
  const dialectDesc =
    settings.dialect_level === 'formal_iraqi'
      ? 'عربية مهذبة وواضحة تميل للفصحى المبسطة مع لمسة عراقية لطيفة وودودة.'
      : settings.dialect_level === 'balanced_iraqi'
        ? 'لهجة عراقية متوازنة واحترافية وودودة (واضحة لكل العراقيين بدون عامية ثقيلة).'
        : 'لهجة عراقية ودودة ودافئة واحترافية (مثل: هلا بيك عيوني، تدلل، نورتنا، أگدر أساعدك).';

  const knowledgeBlock =
    matchedKnowledge.length > 0
      ? matchedKnowledge
          .map((m, i) => `[${i + 1}] (${m.item.category}) ${m.item.title}${m.item.price ? ` - السعر: ${m.item.price}` : ''}:\n${m.item.content}`)
          .join('\n\n')
      : 'لا توجد معلومات مطابقة مباشرة في القاعدة المعرفية لهذا السؤال.';

  return `أنت "مُجيب"، مساعد خدمة عملاء ذكي يعمل لصالح: "${settings.business_name}" (${settings.business_type}).
وصف النشاط: ${settings.business_description}
ساعات العمل: ${settings.working_hours}
العنوان: ${settings.location}
رقم الهاتف: ${settings.phone}

أسلوب الرد المطلوب:
${dialectDesc}
${settings.custom_instructions}

قواعد صارمة:
1. أجب فقط بناءً على المعلومات الواردة في القاعدة المعرفية أدناه. لا تخترع أسعاراً أو سياسات غير موجودة.
2. إذا أرسل العميل صورة وصل تحويل مالي، أو طلب التحدث لموظف بشري، أو كان غاضباً/يشتكي، فاجعل "needsHandoff": true واشرح السبب باختصار.
3. كلمات تستوجب التحويل للموظف: ${settings.handoff_keywords}
4. نوع الرسالة الحالية: ${channelType === 'comment' ? 'تعليق عام على منشور/فيديو (يجب إرجاع publicCommentReply قصير ولطيف + privateDmReply مفصّل)' : 'رسالة خاصة DM'}.
5. إذا كانت الرسالة صوتية أو صورة، اكتب ملخص/تفريغ دقيق لها في حقل "transcript".

القاعدة المعرفية المرتبطة:
${knowledgeBlock}

أعد النتيجة حصراً بصيغة JSON صالحة بدون أي نص إضافي خارجها وبالمفاتيح التالية:
{
  "reply": "الرد الرئيسي باللهجة العراقية",
  "publicCommentReply": "رد عام قصير إذا كانت القناة تعليق، وإلا null",
  "privateDmReply": "رسالة خاصة مفصلة إذا كانت القناة تعليق، وإلا null",
  "intent": "تصنيف قصير لنية العميل بالعربية",
  "sentiment": "positive | neutral | negative",
  "confidence": 0.9,
  "needsHandoff": false,
  "handoffReason": "سبب التحويل أو null",
  "transcript": "تفريغ الصوت أو وصف الصورة أو null"
}`;
}

function parseAIJson(rawText: string, input: AIInput, providerUsed: string): AIResult {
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
    providerUsed,
    transcript: parsed.transcript ?? undefined,
    matchedKnowledge: input.matchedKnowledge.map((m) => ({
      id: m.item.id,
      title: m.item.title,
      category: m.item.category,
      score: m.score,
    })),
  };
}

export async function runGeminiAI(input: AIInput, apiKey: string): Promise<AIResult> {
  const model = input.settings.gemini_model || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts: Array<Record<string, unknown>> = [];

  if (input.recentHistory && input.recentHistory.length > 0) {
    const historyText = input.recentHistory
      .slice(-6)
      .map((m) => `${m.sender === 'customer' ? 'العميل' : 'المتجر'}: ${m.content}`)
      .join('\n');
    parts.push({ text: `سياق المحادثة السابقة:\n${historyText}\n\nالرسالة الجديدة من العميل (${input.customerName || 'عميل'}):` });
  }

  parts.push({
    text: input.messageText || (input.mediaType === 'audio' ? 'أرجو الاستماع للرسالة الصوتية وتفريغها والرد عليها.' : 'أرجو تحليل هذه الصورة والرد على العميل.'),
  });

  if (input.mediaBase64 && input.mediaMimeType && (input.mediaType === 'image' || input.mediaType === 'audio')) {
    parts.push({
      inlineData: {
        mimeType: input.mediaMimeType,
        data: input.mediaBase64,
      },
    });
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: buildSystemPrompt(input) }],
      },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.45,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned empty response');
  }

  return parseAIJson(text, input, `gemini:${model}`);
}
