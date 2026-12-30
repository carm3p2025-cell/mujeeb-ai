import type {
  AIResult,
  AIStatus,
  BusinessSettings,
  CommentRule,
  Conversation,
  ConversationChannelType,
  KnowledgeItem,
  Message,
  MessageMediaType,
  OverviewData,
  PlatformId,
  PlatformIntegration,
} from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview: () => request<OverviewData>('/api/overview'),

  getConversations: (params?: {
    platform?: string;
    status?: string;
    channelType?: string;
    q?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.platform) qs.set('platform', params.platform);
    if (params?.status) qs.set('status', params.status);
    if (params?.channelType) qs.set('channelType', params.channelType);
    if (params?.q) qs.set('q', params.q);
    return request<{ conversations: Conversation[] }>(`/api/conversations?${qs.toString()}`);
  },

  getConversation: (id: number) =>
    request<{ conversation: Conversation; messages: Message[] }>(`/api/conversations/${id}`),

  updateConversation: (
    id: number,
    payload: { status?: string; ai_enabled?: boolean; unread_count?: number }
  ) =>
    request<{ conversation: Conversation; messages: Message[] }>(`/api/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  replyConversation: (id: number, content: string, isPublicCommentReply = false) =>
    request<{ ok: boolean; messages: Message[]; delivery: { detail: string } }>(
      `/api/conversations/${id}/reply`,
      {
        method: 'POST',
        body: JSON.stringify({ content, isPublicCommentReply }),
      }
    ),

  suggestReply: (id: number) =>
    request<{ suggestion: string; provider: string; intent: string }>(
      `/api/conversations/${id}/suggest`,
      { method: 'POST' }
    ),

  getKnowledge: () => request<{ items: KnowledgeItem[] }>('/api/knowledge'),
  createKnowledge: (payload: Partial<KnowledgeItem>) =>
    request<{ id: number; items: KnowledgeItem[] }>('/api/knowledge', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateKnowledge: (id: number, payload: Partial<KnowledgeItem>) =>
    request<{ items: KnowledgeItem[] }>(`/api/knowledge/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteKnowledge: (id: number) =>
    request<{ items: KnowledgeItem[] }>(`/api/knowledge/${id}`, { method: 'DELETE' }),
  testKnowledge: (query: string) =>
    request<{ matches: Array<{ item: KnowledgeItem; score: number }> }>('/api/knowledge/test', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  getCommentRules: () => request<{ rules: CommentRule[] }>('/api/comment-rules'),
  createCommentRule: (payload: Partial<CommentRule>) =>
    request<{ rules: CommentRule[] }>('/api/comment-rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCommentRule: (id: number, payload: Partial<CommentRule>) =>
    request<{ rules: CommentRule[] }>(`/api/comment-rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCommentRule: (id: number) =>
    request<{ rules: CommentRule[] }>(`/api/comment-rules/${id}`, { method: 'DELETE' }),

  getIntegrations: () => request<{ integrations: PlatformIntegration[] }>('/api/integrations'),
  updateIntegration: (id: PlatformId, payload: Partial<PlatformIntegration>) =>
    request<{ integrations: PlatformIntegration[] }>(`/api/integrations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testWebhook: (id: PlatformId, payload?: { channelType?: ConversationChannelType; text?: string }) =>
    request<{ ok: boolean; integrations: PlatformIntegration[]; result: { conversationId: number } }>(
      `/api/integrations/${id}/test-webhook`,
      { method: 'POST', body: JSON.stringify(payload || {}) }
    ),

  getSettings: () => request<{ settings: BusinessSettings; aiStatus: AIStatus }>('/api/settings'),
  updateSettings: (payload: Partial<BusinessSettings>) =>
    request<{ settings: BusinessSettings; aiStatus: AIStatus }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  simulateAI: (payload: {
    platform: PlatformId;
    channelType: ConversationChannelType;
    customerName: string;
    messageText: string;
    mediaType: MessageMediaType;
    mediaBase64?: string;
    mediaMimeType?: string;
    mediaNote?: string;
    forceProvider?: string;
    saveToInbox?: boolean;
  }) =>
    request<{ result: AIResult; conversationId?: number }>('/api/simulator', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
