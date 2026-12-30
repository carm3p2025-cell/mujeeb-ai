import { normalizeArabic, type ScoredKnowledge } from '../knowledge.js';
import type {
  AIResult,
  BusinessSettings,
  CommentRule,
  ConversationChannelType,
  MessageMediaType,
} from '../types.js';

export interface AIInput {
  customerName?: string;
  messageText: string;
  channelType: ConversationChannelType;
  mediaType: MessageMediaType;
  mediaBase64?: string;
  mediaMimeType?: string;
  mediaNote?: string;
  settings: BusinessSettings;
  matchedKnowledge: ScoredKnowledge[];
  matchedCommentRule?: CommentRule | null;
  recentHistory?: Array<{ sender: string; content: string }>;
}

function detectSentiment(text: string): 'positive' | 'neutral' | 'negative' {
  const norm = normalizeArabic(text);
  const negativePatterns = /(تاخير|تاخر|ما وصل|ماوصل|غلط|خربان|تالف|سيئ|سيء|مو زين|زعلان|شكوى|مشكله|نصب|كذب|ما يرد|مايرد|مستعجل|الغي|إلغاء|ارجاع فلوس)/;
  const positivePatterns = /(مشكور|شكرا|عاشت ايدك|يسلمو|ممتاز|حلو|روعه|فدوه|حبيبي|زين|خوش|موفقين|جميل|❤️|🤍|✨)/;
  if (negativePatterns.test(norm)) return 'negative';
  if (positivePatterns.test(norm)) return 'positive';
  return 'neutral';
}

function detectIntent(text: string, mediaType: MessageMediaType, sentiment: string): string {
  const norm = normalizeArabic(text);
  if (mediaType === 'image' && /(وصل|تحويل|زين كاش|كي كارد|حولت|دفع)/.test(norm)) {
    return 'تأكيد دفع';
  }
  if (sentiment === 'negative') return 'شكوى وتأخير';
  if (/(موظف|بشري|مدير|مباشر|احجي ويا)/.test(norm)) return 'طلب موظف';
  if (/(حجز|موعد|احجز)/.test(norm)) return 'حجز موعد';
  if (/(سعر|بيش|شكد|بكم|عرض|خصم)/.test(norm) && /(توصيل|شحن|محافظ|بغداد)/.test(norm)) {
    return 'استفسار توصيل وسعر';
  }
  if (/(سعر|بيش|شكد|بكم|تكلف)/.test(norm)) return 'استفسار سعر';
  if (/(توصيل|شحن|محافظ|بغداد|يوصل|دليفري)/.test(norm)) return 'استفسار توصيل';
  if (/(دوام|وقت|ساع|عنوان|موقع|وين|مكان|فرع)/.test(norm)) return 'دوام وموقع';
  if (/(استبدال|استرجاع|تبديل|ضمان|فحص)/.test(norm)) return 'ضمان واستبدال';
  if (/(اطلب|اوردر|اشتري|ثبت|الاسم)/.test(norm)) return 'تثبيت طلب';
  if (/(السلام|هلا|مرحبا|صباح|مساء|شلونك|شلونكم)/.test(norm) && norm.length < 30) {
    return 'ترحيب';
  }
  if (mediaType === 'audio') return 'رسالة صوتية';
  if (mediaType === 'image') return 'استفسار بالصورة';
  return 'استفسار عام';
}

function shouldHandoff(
  text: string,
  intent: string,
  sentiment: 'positive' | 'neutral' | 'negative',
  settings: BusinessSettings
): { handoff: boolean; reason?: string } {
  const norm = normalizeArabic(text);
  const keywords = settings.handoff_keywords
    .split(',')
    .map((k) => normalizeArabic(k))
    .filter(Boolean);

  const matchedKeyword = keywords.find((kw) => kw && norm.includes(kw));
  if (matchedKeyword) {
    return {
      handoff: true,
      reason: `طلب العميل / ذكر كلمة تحويل: "${matchedKeyword}"`,
    };
  }
  if (intent === 'تأكيد دفع') {
    return {
      handoff: true,
      reason: 'تم رصد وصل تحويل مالي يحتاج مطابقة وتأكيد الموظف المختص',
    };
  }
  if (settings.auto_handoff_negative_sentiment && sentiment === 'negative') {
    return {
      handoff: true,
      reason: 'رصد مشاعر سلبية أو شكوى تتطلب متابعة بشرية فورية',
    };
  }
  return { handoff: false };
}

export function runSimulatorAI(input: AIInput): AIResult {
  const greetingName = input.customerName ? ` ${input.customerName.split(' ')[0]}` : '';
  const effectiveText =
    input.mediaType === 'audio'
      ? input.mediaNote || input.messageText || 'شكد السعر وأكو توصيل؟'
      : input.mediaType === 'image'
        ? `${input.messageText} ${input.mediaNote || ''}`.trim()
        : input.messageText;

  const transcript =
    input.mediaType === 'audio'
      ? effectiveText
      : input.mediaType === 'image'
        ? input.mediaNote || (/(وصل|تحويل|زين كاش)/.test(effectiveText) ? 'تم تحليل الصورة: يبدو كوصل تحويل مالي إلكتروني' : 'تم تحليل الصورة: صورة منتج مرسلة من العميل')
        : undefined;

  const sentiment = detectSentiment(effectiveText);
  const intent = detectIntent(effectiveText, input.mediaType, sentiment);
  const handoffCheck = shouldHandoff(effectiveText, intent, sentiment, input.settings);
  const knowledgeSummary = input.matchedKnowledge.map((m) => ({
    id: m.item.id,
    title: m.item.title,
    category: m.item.category,
    score: m.score,
  }));

  const opener =
    input.settings.dialect_level === 'formal_iraqi'
      ? `أهلاً بك${greetingName}،`
      : input.settings.dialect_level === 'balanced_iraqi'
        ? `هلا بيك${greetingName}،`
        : `هلا${greetingName} عيوني!`;

  let mainReply = '';

  if (handoffCheck.handoff) {
    if (intent === 'تأكيد دفع') {
      mainReply = `${opener} وصلتنا تفاصيل/صورة التحويل ومشكور على التزامك 🙏 حوّلت محادثتك فوراً لموظف الحسابات حتى يطابق العملية ويثبتلك الطلب بأسرع وقت.`;
    } else if (sentiment === 'negative') {
      mainReply = `أعتذر منك كلش${greetingName || ' يا غالي'} على هذا الإزعاج! حقك علينا، هسه أوقفت الرد الآلي وحوّلت محادثتك فوراً للموظف المختص حتى يتابع موضوعك ويحلّه بأسرع وقت. ممكن تدزلنا رقم الطلب أو رقم الموبايل إذا ما دزيته؟`;
    } else {
      mainReply = `${opener} تدلل، هسه حوّلت المحادثة مباشرة لأحد موظفينا حتى يخدمك بأسرع وقت ويجاوبك على كل استفسارك 🤍`;
    }
  } else if (intent === 'ترحيب') {
    mainReply = `${opener} نورتنا في ${input.settings.business_name} ✨ شلون أگدر أساعدك اليوم؟ اسألني عن الأسعار، المنتجات، التوصيل أو الحجز واني بخدمتك.`;
  } else if (input.matchedKnowledge.length > 0) {
    const topParts = input.matchedKnowledge.slice(0, 2).map((m) => m.item.content);
    const intro =
      input.mediaType === 'audio'
        ? `${opener} سمعت رسالتك الصوتية وتدلل، `
        : input.mediaType === 'image'
          ? `${opener} شفت الصورة اللي دزيتها وتدلل، `
          : `${opener} تدلل، `;
    mainReply = `${intro}${topParts.join(' ')}`;
    if (intent === 'استفسار سعر' || intent === 'استفسار توصيل' || intent === 'استفسار توصيل وسعر') {
      mainReply += ' إذا تحب نثبتلك الطلب، دز النا اسمك ورقمك وعنوانك وتدلل 🤍';
    } else if (intent === 'حجز موعد') {
      mainReply += ' إذا تحب نثبتلك الموعد دز الاسم الثلاثي واليوم المناسب ✨';
    }
  } else if (input.mediaType === 'image') {
    mainReply = `${opener} وصلتني الصورة عيوني! حالياً النظام بوضع المحاكاة التجريبي — عند تفعيل مفتاح Gemini أو OpenAI راح أگدر أميّز تفاصيل الصورة بدقة. حالياً گولي شنو اسم المنتج أو استفسارك وأخدمك فوراً 🤍`;
  } else if (input.mediaType === 'audio') {
    mainReply = `${opener} وصلتني رسالتك الصوتية عيوني! عند ربط مفتاح Gemini أو OpenAI يتفرغ الصوت تلقائياً ويجاوبك بدقة. تگدر تكتبلي سؤالك باختصار واني بخدمتك.`;
  } else {
    mainReply = `${opener} ${input.settings.fallback_message}`;
  }

  let publicCommentReply: string | undefined;
  let privateDmReply: string | undefined;

  if (input.channelType === 'comment') {
    if (input.matchedCommentRule) {
      publicCommentReply = input.matchedCommentRule.public_reply_template;
      if (input.matchedCommentRule.send_private_dm) {
        privateDmReply = input.matchedCommentRule.ai_private_dm
          ? `${input.matchedCommentRule.private_dm_template ? input.matchedCommentRule.private_dm_template + '\n' : ''}${mainReply}`
          : input.matchedCommentRule.private_dm_template || mainReply;
      }
    } else {
      publicCommentReply = `نورتنا${greetingName} عيوني 🤍 دزينالك كل التفاصيل بالخاص، جيك الرسائل!`;
      privateDmReply = mainReply;
    }
  }

  const confidence =
    handoffCheck.handoff
      ? 0.94
      : input.matchedKnowledge.length > 0
        ? Math.min(0.97, 0.78 + input.matchedKnowledge[0].score * 0.025)
        : intent === 'ترحيب'
          ? 0.96
          : 0.62;

  return {
    reply: mainReply,
    publicCommentReply,
    privateDmReply,
    intent,
    sentiment,
    confidence: Number(confidence.toFixed(2)),
    needsHandoff: handoffCheck.handoff,
    handoffReason: handoffCheck.reason,
    providerUsed: 'simulator',
    transcript,
    matchedKnowledge: knowledgeSummary,
  };
}
