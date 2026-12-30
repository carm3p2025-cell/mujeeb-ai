export type PlatformId = 'whatsapp' | 'instagram' | 'facebook' | 'telegram' | 'tiktok';
export type ConversationChannelType = 'dm' | 'comment';
export type ConversationStatus = 'ai_active' | 'human_handoff' | 'resolved';
export type MessageMediaType = 'text' | 'image' | 'audio';
export type AIProviderId = 'auto' | 'gemini' | 'openai' | 'simulator';

export type KnowledgeCategory =
  | 'product'
  | 'service'
  | 'faq'
  | 'policy'
  | 'delivery'
  | 'hours'
  | 'general';

export interface KnowledgeItem {
  id: number;
  title: string;
  category: KnowledgeCategory;
  content: string;
  keywords: string;
  price?: string | null;
  active: boolean;
  updated_at: string;
}

export interface Conversation {
  id: number;
  platform: PlatformId;
  channel_type: ConversationChannelType;
  external_user_id: string;
  external_thread_id?: string | null;
  customer_name: string;
  customer_handle?: string | null;
  status: ConversationStatus;
  ai_enabled: boolean;
  handoff_reason?: string | null;
  intent?: string | null;
  sentiment?: 'positive' | 'neutral' | 'negative' | null;
  unread_count: number;
  last_message_preview: string;
  last_message_at: string;
  post_title?: string | null;
  comment_public_reply?: string | null;
  created_at: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  direction: 'inbound' | 'outbound';
  sender: 'customer' | 'ai' | 'human' | 'system';
  content: string;
  media_type: MessageMediaType;
  media_url?: string | null;
  media_transcript?: string | null;
  is_public_comment_reply: boolean;
  ai_provider?: string | null;
  ai_intent?: string | null;
  ai_confidence?: number | null;
  matched_knowledge_ids?: string | null;
  created_at: string;
}

export interface CommentRule {
  id: number;
  name: string;
  platform: PlatformId | 'all';
  keywords: string;
  public_reply_template: string;
  send_private_dm: boolean;
  ai_private_dm: boolean;
  private_dm_template?: string | null;
  active: boolean;
  triggers_count: number;
  created_at: string;
}

export interface PlatformIntegration {
  id: PlatformId;
  name: string;
  enabled: boolean;
  connected: boolean;
  supports_comments: boolean;
  verify_token: string;
  access_token: string;
  account_id: string;
  webhook_secret: string;
  last_webhook_at?: string | null;
  messages_received: number;
  updated_at: string;
}

export interface BusinessSettings {
  business_name: string;
  business_type: string;
  business_description: string;
  working_hours: string;
  phone: string;
  location: string;
  ai_provider: AIProviderId;
  gemini_api_key: string;
  gemini_model: string;
  openai_api_key: string;
  openai_model: string;
  dialect_level: 'formal_iraqi' | 'balanced_iraqi' | 'warm_iraqi';
  welcome_message: string;
  fallback_message: string;
  custom_instructions: string;
  handoff_keywords: string;
  auto_handoff_negative_sentiment: boolean;
  comment_auto_reply_enabled: boolean;
  comment_send_dm_enabled: boolean;
  voice_transcription_enabled: boolean;
  image_analysis_enabled: boolean;
}

export interface AIStatus {
  configuredProvider: string;
  activeProvider: string;
  geminiReady: boolean;
  openaiReady: boolean;
}

export interface AIResult {
  reply: string;
  publicCommentReply?: string;
  privateDmReply?: string;
  intent: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  confidence: number;
  needsHandoff: boolean;
  handoffReason?: string;
  providerUsed: string;
  transcript?: string;
  matchedKnowledge: Array<{ id: number; title: string; category: string; score: number }>;
}

export interface OverviewData {
  kpis: {
    totalMessages: number;
    aiReplies: number;
    humanHandoffs: number;
    aiResolutionRate: number;
    avgResponseSeconds: number;
    commentsProcessed: number;
    dmsFromComments: number;
    commentDmConversion: number;
    activeHandoffCount: number;
    unreadTotal: number;
  };
  dailyMetrics: Array<{
    date: string;
    total_messages: number;
    ai_replies: number;
    human_handoffs: number;
    comments_processed: number;
    dms_from_comments: number;
    avg_response_seconds: number;
  }>;
  platforms: Array<{
    id: PlatformId;
    name: string;
    connected: boolean;
    enabled: boolean;
    messages_received: number;
    supports_comments: boolean;
  }>;
  topIntents: Array<{ intent: string; count: number }>;
  handoffQueue: Conversation[];
  webhookLogs: Array<{
    id: number;
    platform: string;
    event_type: string;
    status: string;
    summary: string;
    created_at: string;
  }>;
  aiStatus: AIStatus;
}

export type PageId =
  | 'overview'
  | 'inbox'
  | 'comments'
  | 'knowledge'
  | 'simulator'
  | 'integrations'
  | 'settings';
