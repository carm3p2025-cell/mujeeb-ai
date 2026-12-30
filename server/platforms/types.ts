import type {
  ConversationChannelType,
  MessageMediaType,
  PlatformId,
  PlatformIntegration,
} from '../types.js';

export interface NormalizedInboundMessage {
  platform: PlatformId;
  channelType: ConversationChannelType;
  externalUserId: string;
  externalThreadId?: string;
  commentId?: string;
  customerName: string;
  customerHandle?: string;
  text: string;
  mediaType: MessageMediaType;
  mediaUrl?: string;
  mediaNote?: string;
  postTitle?: string;
}

export interface OutboundSendResult {
  sent: boolean;
  mode: 'live' | 'simulated';
  detail?: string;
}

export interface PlatformAdapter {
  id: PlatformId;
  parseWebhook(payload: unknown): NormalizedInboundMessage[];
  sendMessage(
    integration: PlatformIntegration,
    toUserId: string,
    text: string,
    opts?: { commentId?: string; isPublicCommentReply?: boolean }
  ): Promise<OutboundSendResult>;
}
