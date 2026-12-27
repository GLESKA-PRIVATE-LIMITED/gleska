import apiClient from "@/lib/api";

/** One saved Hiring AI Assistant conversation (backend: assistant_conversations, agent_kind=hiring_agent). */
export interface HiringConversationSummary {
  conversation_id: string;
  title: string;
  updated_at: string;
  job_id: string | null;
  created_job_id: string | null;
}

const BASE = "/api/v1/jobs/assistant/agent";

export const hiringAgentApi = {
  /** The caller's own Hiring conversations that have messages, newest activity first. */
  async listConversations(): Promise<HiringConversationSummary[]> {
    const { data } = await apiClient.get<{ conversations: HiringConversationSummary[] }>(`${BASE}/conversations`, {
      withCredentials: true,
    });
    return data.conversations || [];
  },
  async renameConversation(conversationId: string, title: string): Promise<HiringConversationSummary> {
    const { data } = await apiClient.patch<HiringConversationSummary>(
      `${BASE}/${encodeURIComponent(conversationId)}`,
      { title },
      { withCredentials: true },
    );
    return data;
  },
  async deleteConversation(conversationId: string): Promise<void> {
    await apiClient.delete(`${BASE}/${encodeURIComponent(conversationId)}`, { withCredentials: true });
  },
};
