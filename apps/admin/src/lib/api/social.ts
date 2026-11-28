import { req } from "./client";
import type {
  SocialConnection,
  SocialContentItem,
  SocialConversation,
  SocialInboxComment,
  SocialOverview,
  SocialPlatformSettings,
  SocialReplyKeyword,
} from "./types";

export const socialApi = {
  socialOverview: (fresh = false) =>
    req<SocialOverview>(`/admin/social/overview${fresh ? `?refresh=${Date.now()}` : ""}`),
  socialSettings: () => req<SocialPlatformSettings>("/admin/social/settings"),
  updateSocialSettings: (body: {
    appId: string;
    appSecret?: string;
    webhookVerifyToken?: string;
    graphVersion: string;
    redirectUri?: string | null;
  }) =>
    req<{ ok: boolean }>("/admin/social/settings", { method: "PUT", body: JSON.stringify(body) }),
  instagramConnectUrl: () => req<{ url: string }>("/admin/social/instagram/connect-url"),
  createSocialContent: (body: {
    connectionId?: string | null;
    title: string;
    caption: string;
    mediaType: "IMAGE" | "CAROUSEL" | "REELS";
    mediaUrls: string[];
    source: "user" | "ai" | "ai_assisted" | "manual";
    campaignCode?: string | null;
    status?: "draft" | "pending" | "approved" | "scheduled";
    scheduledAt?: string | null;
    metadata?: {
      cta?: { label: string; url: string };
      products?: Array<{ id: string; name: string; code: string; img: string }>;
      hashtags?: string[];
    } | null;
  }) =>
    req<SocialContentItem>("/admin/social/content", { method: "POST", body: JSON.stringify(body) }),
  updateSocialContent: (
    id: string,
    body: Partial<{
      connectionId: string | null;
      title: string;
      caption: string;
      mediaType: "IMAGE" | "CAROUSEL" | "REELS";
      mediaUrls: string[];
      source: "user" | "ai" | "ai_assisted" | "manual";
      campaignCode: string | null;
      status: string;
      scheduledAt: string | null;
      metadata: {
        cta?: { label: string; url: string };
        products?: Array<{ id: string; name: string; code: string; img: string }>;
        hashtags?: string[];
      } | null;
    }>,
  ) =>
    req<SocialContentItem>(`/admin/social/content/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  socialAiKeyStatus: () =>
    req<{
      active: boolean;
      message?: string;
      key?: {
        id: string;
        label: string;
        provider: string;
        creditsRemaining: number | null;
      };
    }>("/admin/social/ai-key-status"),
  generateSocialContent: (body: {
    brief: string;
    productContext?: string;
    tone?: string;
    count?: number;
    channels?: string[];
    objective?: string;
    audience?: string;
    products?: Array<{
      id: string;
      name: string;
      description?: string;
      imageUrls?: string[];
      sku?: string;
      price?: number;
      category?: string;
    }>;
  }) =>
    req<{
      title?: string;
      caption?: string;
      hashtags?: string[];
      cta?: string;
      variants?: Array<{
        title: string;
        caption: string;
        hashtags: string[];
        cta?: string;
        channel?: string;
        visualBrief?: string;
      }>;
      keyUsed?: {
        id: string;
        label: string;
        provider: string;
        creditsRemaining: number | null;
      };
    }>("/admin/social/content/generate", { method: "POST", body: JSON.stringify(body) }),
  approveSocialContent: (id: string, body: { publishNow?: boolean; scheduledAt?: string | null }) =>
    req<SocialContentItem>(`/admin/social/content/${id}/approve`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  unapproveSocialContent: (id: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/unapprove`, { method: "POST" }),
  deleteSocialContent: (id: string, force = false) =>
    req<{
      ok: boolean;
      id: string;
      deletedOnInstagram?: boolean;
      instagramError?: string | null;
      externalPostId?: string | null;
    }>(`/admin/social/content/${id}${force ? "?force=true" : ""}`, { method: "DELETE" }),
  duplicateSocialContent: (id: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/duplicate`, { method: "POST" }),
  sendSocialContentForReview: (id: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/send-review`, { method: "POST" }),
  rejectSocialContent: (id: string, note?: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),
  requestChangesSocialContent: (id: string, note: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/request-changes`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),
  rescheduleSocialContent: (id: string, scheduledAt: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/reschedule`, {
      method: "POST",
      body: JSON.stringify({ scheduledAt }),
    }),
  cancelScheduleSocialContent: (id: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/cancel-schedule`, { method: "POST" }),
  retrySocialPublish: (id: string) =>
    req<SocialContentItem>(`/admin/social/content/${id}/retry`, { method: "POST" }),
  retrySocialAiReply: (id: string) =>
    req<{ ok: boolean }>(`/admin/social/interactions/${id}/retry-ai`, { method: "POST" }),
  socialInboxComments: () => req<SocialInboxComment[]>("/admin/social/inbox/comments"),
  replySocialComment: (id: string, message: string) =>
    req<SocialInboxComment>(`/admin/social/inbox/comments/${id}/reply`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),
  updateSocialComment: (id: string, action: "resolve" | "hide" | "delete") =>
    req<SocialInboxComment>(`/admin/social/inbox/comments/${id}/${action}`, { method: "POST" }),
  socialConversations: () => req<SocialConversation[]>("/admin/social/inbox/conversations"),
  sendSocialMessage: (id: string, message: string) =>
    req<{ id: string }>(`/admin/social/inbox/conversations/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),
  socialReplyKeywords: () => req<SocialReplyKeyword[]>("/admin/social/inbox/keywords"),
  addSocialReplyKeyword: (keyword: string, connectionId?: string | null) =>
    req<SocialReplyKeyword>("/admin/social/inbox/keywords", {
      method: "POST",
      body: JSON.stringify({ keyword, connectionId }),
    }),
  deleteSocialReplyKeyword: (id: string) =>
    req<{ ok: boolean }>(`/admin/social/inbox/keywords/${id}`, { method: "DELETE" }),
  setSocialAutoReply: (connectionId: string, enabled: boolean) =>
    req<SocialConnection>(`/admin/social/connections/${connectionId}/auto-reply`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    }),
  syncSocialMetrics: () =>
    req<{ synced: number }>("/admin/social/metrics/sync", { method: "POST" }),
  syncPostMetrics: (id: string) =>
    req<{
      success: boolean;
      data: {
        views: number;
        reach: number;
        impressions: number;
        likes: number;
        comments: number;
        saves: number;
        shares: number;
        lastSyncedAt: string;
      };
    }>(`/admin/social/content/${id}/sync-metrics`, { method: "POST" }),
};
