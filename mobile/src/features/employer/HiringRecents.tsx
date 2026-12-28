import { useEffect, useState } from "react";
import { MessageSquare, MoreHorizontal, Pencil, Trash2 } from "lucide-react";

/** One saved Hiring AI conversation (backend: GET /api/v1/jobs/assistant/agent/conversations). */
export type HiringConversationSummary = {
  conversation_id: string;
  title: string;
  updated_at: string;
  job_id: string | null;
  created_job_id: string | null;
};

function dateGroup(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Older";
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(date)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  if (days < 30) return "Previous 30 days";
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

type Props = {
  conversations: HiringConversationSummary[];
  loading: boolean;
  error: string;
  activeConversationId: string | null;
  onSelect: (conversationId: string) => void;
  onRename: (conversationId: string, title: string) => Promise<void>;
  onDelete: (conversationId: string) => Promise<void>;
  onRetry: () => void;
};

/** Drawer "Recents" for the Hiring AI assistant — same behaviour as the website's list. */
export default function HiringRecents({ conversations, loading, error, activeConversationId, onSelect, onRename, onDelete, onRetry }: Props) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuFor]);

  const groups: { label: string; items: HiringConversationSummary[] }[] = [];
  for (const item of conversations) {
    const label = dateGroup(item.updated_at);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }

  return <section className="employer-recents" aria-label="Recent chats">
    <h2>Recents</h2>
    <div className="employer-recents-list">
      {loading && conversations.length === 0 ? <p className="employer-recents-note">Loading…</p>
        : error && conversations.length === 0 ? <p className="employer-recents-note">{error} <button type="button" onClick={onRetry}>Retry</button></p>
        : conversations.length === 0 ? <p className="employer-recents-note">Your conversations will appear here.</p>
        : groups.map((group) => <div key={group.label}>
          <p className="employer-recents-group">{group.label}</p>
          <ul>
            {group.items.map((conversation) => {
              const active = conversation.conversation_id === activeConversationId;
              if (renaming?.id === conversation.conversation_id) {
                return <li key={conversation.conversation_id}>
                  <form className="employer-recents-rename" onSubmit={(event) => {
                    event.preventDefault();
                    const title = renaming.title.trim();
                    if (!title || busy) return;
                    setBusy(true);
                    void onRename(conversation.conversation_id, title).then(() => setRenaming(null)).catch(() => undefined).finally(() => setBusy(false));
                  }}>
                    <input autoFocus maxLength={200} value={renaming.title} aria-label="Conversation title" onChange={(event) => setRenaming({ id: conversation.conversation_id, title: event.target.value })} />
                    <button type="submit" disabled={busy}>Save</button>
                    <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
                  </form>
                </li>;
              }
              return <li key={conversation.conversation_id} className="employer-recents-item">
                <button type="button" className={`employer-recents-title${active ? " is-active" : ""}`} aria-current={active ? "true" : undefined} title={conversation.title} onClick={() => onSelect(conversation.conversation_id)}>
                  <MessageSquare size={13} aria-hidden="true" />
                  <span>{conversation.title}</span>
                </button>
                <button type="button" className="employer-recents-more" aria-label={`Options for ${conversation.title}`} aria-haspopup="menu" aria-expanded={menuFor === conversation.conversation_id} onClick={(event) => { event.stopPropagation(); setMenuFor(menuFor === conversation.conversation_id ? null : conversation.conversation_id); }}>
                  <MoreHorizontal size={15} />
                </button>
                {menuFor === conversation.conversation_id && <div className="employer-recents-menu" role="menu" onClick={(event) => event.stopPropagation()}>
                  <button type="button" role="menuitem" onClick={() => { setMenuFor(null); setRenaming({ id: conversation.conversation_id, title: conversation.title }); }}><Pencil size={14} />Rename</button>
                  <button type="button" role="menuitem" className="is-danger" onClick={() => {
                    setMenuFor(null);
                    if (!window.confirm(`Delete "${conversation.title}" from Recents? Jobs it created are not affected.`)) return;
                    void onDelete(conversation.conversation_id).catch(() => undefined);
                  }}><Trash2 size={14} />Delete</button>
                </div>}
              </li>;
            })}
          </ul>
        </div>)}
    </div>
  </section>;
}
