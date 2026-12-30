import { getSettings, listCommentRules, listKnowledge } from '../db.js';
import { normalizeArabic, retrieveKnowledge } from '../knowledge.js';
import type {
  AIResult,
  CommentRule,
  ConversationChannelType,
  MessageMediaType,
  PlatformId,
} from '../types.js';
import { runGeminiAI } from './gemini.js';
import { runOpenAI } from './openai.js';
import { runSimulatorAI, type AIInput } from './simulator.js';

export interface GenerateReplyRequest {
  platform: PlatformId;
  channelType: ConversationChannelType;
  customerName?: string;
  messageText: string;
  mediaType?: MessageMediaType;
  mediaBase64?: string;
  mediaMimeType?: string;
  mediaNote?: string;
  recentHistory?: Array<{ sender: string; content: string }>;
  forceProvider?: 'auto' | 'gemini' | 'openai' | 'simulator';
}

export function matchCommentRule(text: string, platform: PlatformId): CommentRule | null {
  const rules = listCommentRules().filter((r) => r.active);
  const normText = normalizeArabic(text);

  // First try keyword-specific rules for the exact platform or 'all'
  for (const rule of rules) {
    if (rule.platform !== 'all' && rule.platform !== platform) continue;
    const keywords = rule.keywords
      .split(',')
      .map((k) => normalizeArabic(k))
      .filter(Boolean);
    if (keywords.length > 0 && keywords.some((kw) => normText.includes(kw))) {
      return rule;
    }
  }

  // Fallback to wildcard rule (empty keywords) for the platform or 'all'
  return (
    rules.find(
      (r) =>
        (r.platform === platform || r.platform === 'all') &&
        r.keywords.trim() === ''
    ) || null
  );
}

export async function generateAIReply(req: GenerateReplyRequest): Promise<AIResult> {
  const settings = getSettings();
  const knowledgeItems = listKnowledge();
  const mediaType = req.mediaType ?? 'text';
  const searchText =
    mediaType === 'audio'
      ? req.mediaNote || req.messageText
      : `${req.messageText} ${req.mediaNote || ''}`.trim();

  const matchedKnowledge = retrieveKnowledge(searchText, knowledgeItems, 4);
  const matchedRule =
    req.channelType === 'comment'
      ? matchCommentRule(req.messageText, req.platform)
      : null;

  const input: AIInput = {
    customerName: req.customerName,
    messageText: req.messageText,
    channelType: req.channelType,
    mediaType,
    mediaBase64: req.mediaBase64,
    mediaMimeType: req.mediaMimeType,
    mediaNote: req.mediaNote,
    settings,
    matchedKnowledge,
    matchedCommentRule: matchedRule,
    recentHistory: req.recentHistory,
  };

  const providerChoice = req.forceProvider ?? settings.ai_provider;
  const geminiKey = settings.gemini_api_key || process.env.GEMINI_API_KEY || '';
  const openaiKey = settings.openai_api_key || process.env.OPENAI_API_KEY || '';

  const applyCommentRuleOverride = (result: AIResult): AIResult => {
    if (req.channelType === 'comment' && matchedRule) {
      if (!result.publicCommentReply) {
        result.publicCommentReply = matchedRule.public_reply_template;
      }
      if (matchedRule.send_private_dm && !result.privateDmReply) {
        result.privateDmReply = matchedRule.ai_private_dm
          ? result.reply
          : matchedRule.private_dm_template || result.reply;
      }
    }
    return result;
  };

  try {
    if (providerChoice === 'gemini' && geminiKey) {
      return applyCommentRuleOverride(await runGeminiAI(input, geminiKey));
    }
    if (providerChoice === 'openai' && openaiKey) {
      return applyCommentRuleOverride(await runOpenAI(input, openaiKey));
    }
    if (providerChoice === 'auto') {
      if (geminiKey) {
        return applyCommentRuleOverride(await runGeminiAI(input, geminiKey));
      }
      if (openaiKey) {
        return applyCommentRuleOverride(await runOpenAI(input, openaiKey));
      }
    }
  } catch (err) {
    console.warn('[AI Engine] Live provider failed, falling back to simulator:', err);
    const fallbackResult = runSimulatorAI(input);
    fallbackResult.providerUsed = 'simulator (fallback)';
    return fallbackResult;
  }

  return runSimulatorAI(input);
}

export function getActiveAIStatus(): {
  configuredProvider: string;
  activeProvider: string;
  geminiReady: boolean;
  openaiReady: boolean;
} {
  const settings = getSettings();
  const geminiReady = Boolean(settings.gemini_api_key || process.env.GEMINI_API_KEY);
  const openaiReady = Boolean(settings.openai_api_key || process.env.OPENAI_API_KEY);
  let activeProvider = 'simulator';
  if (settings.ai_provider === 'gemini' && geminiReady) activeProvider = 'gemini';
  else if (settings.ai_provider === 'openai' && openaiReady) activeProvider = 'openai';
  else if (settings.ai_provider === 'auto') {
    if (geminiReady) activeProvider = 'gemini';
    else if (openaiReady) activeProvider = 'openai';
  }
  return {
    configuredProvider: settings.ai_provider,
    activeProvider,
    geminiReady,
    openaiReady,
  };
}
