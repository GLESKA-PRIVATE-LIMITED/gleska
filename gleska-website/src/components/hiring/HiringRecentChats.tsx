"use client";

import React, { useEffect, useState } from "react";
import { History, Loader2, MessageSquare, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog, RenameDialog } from "@/components/agents/general-work/Dialogs";
import { groupByDate } from "@/components/agents/general-work/dateGroups";
import type { HiringConversationSummary } from "@/lib/hiring-agent-api";

interface HiringRecentChatsProps {
  conversations: HiringConversationSummary[];
  loading: boolean;
  error: string;
  activeConversationId: string | null;
  collapsed: boolean;
  onSelect: (conversationId: string) => void;
  onRename: (conversationId: string, title: string) => Promise<void>;
  onDelete: (conversationId: string) => Promise<void>;
  onRetry: () => void;
  /** Collapsed sidebar: expand it so the list can be shown. */
  onExpand?: () => void;
}

/**
 * Hiring dashboard "Recents" — same row, menu and dialog design as General Work's RecentChats
 * (reuses its RenameDialog / ConfirmDialog and date grouping), fed by the Hiring conversation API.
 */
export default function HiringRecentChats({
  conversations,
  loading,
  error,
  activeConversationId,
  collapsed,
  onSelect,
  onRename,
  onDelete,
  onRetry,
  onExpand,
}: HiringRecentChatsProps) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [pending, setPending] = useState<{ type: "rename" | "delete"; conversation: HiringConversationSummary } | null>(null);

  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(null);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setMenuFor(null); };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuFor]);

  if (collapsed) {
    return (
      <div className="flex justify-center border-t border-slate-100 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onExpand}
          title="Recents"
          aria-label="Show recent chats"
          className="rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <History size={19} />
        </button>
      </div>
    );
  }

  const groups = groupByDate(conversations, (conversation) => conversation.updated_at);

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-slate-100 pt-3 dark:border-slate-800">
      <h2 className="mb-2 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">Recents</h2>
      <div className="-mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto px-1 pb-2">
        {loading && conversations.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-400">
            <Loader2 size={14} className="animate-spin" /> Loading…
          </div>
        ) : error && conversations.length === 0 ? (
          <div className="px-3 text-xs text-rose-600 dark:text-rose-400">
            {error}{" "}
            <button type="button" className="font-semibold underline" onClick={onRetry}>Retry</button>
          </div>
        ) : conversations.length === 0 ? (
          <p className="px-3 py-2 text-xs text-slate-400">Your conversations will appear here.</p>
        ) : (
          groups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((conversation) => {
                  const isActive = conversation.conversation_id === activeConversationId;
                  return (
                    <li key={conversation.conversation_id} className="group relative">
                      <button
                        type="button"
                        onClick={() => onSelect(conversation.conversation_id)}
                        title={conversation.title}
                        aria-current={isActive ? "true" : undefined}
                        className={`flex w-full items-center gap-2 rounded-lg py-2 pl-3 pr-8 text-left text-[13px] transition ${
                          isActive
                            ? "bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                        }`}
                      >
                        <MessageSquare size={13} className="shrink-0 text-slate-400" />
                        <span className="truncate">{conversation.title}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Options for ${conversation.title}`}
                        aria-haspopup="menu"
                        aria-expanded={menuFor === conversation.conversation_id}
                        onClick={(event) => {
                          event.stopPropagation();
                          setMenuFor(menuFor === conversation.conversation_id ? null : conversation.conversation_id);
                        }}
                        className={`absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white ${
                          menuFor === conversation.conversation_id || isActive ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
                        }`}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                      {menuFor === conversation.conversation_id && (
                        <div
                          role="menu"
                          onClick={(event) => event.stopPropagation()}
                          className="absolute right-1 top-9 z-20 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
                        >
                          <MenuItem icon={Pencil} label="Rename" onClick={() => { setMenuFor(null); setPending({ type: "rename", conversation }); }} />
                          <MenuItem icon={Trash2} label="Delete" danger onClick={() => { setMenuFor(null); setPending({ type: "delete", conversation }); }} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      {pending?.type === "rename" && (
        <RenameDialog
          title="Rename conversation"
          label="Title"
          initialValue={pending.conversation.title}
          maxLength={200}
          onClose={() => setPending(null)}
          onSubmit={async (title) => {
            try {
              await onRename(pending.conversation.conversation_id, title);
              setPending(null);
            } catch {
              toast.error("Couldn't rename the conversation.");
            }
          }}
        />
      )}
      {pending?.type === "delete" && (
        <ConfirmDialog
          title="Delete conversation?"
          description={`"${pending.conversation.title}" will be removed from your Recents. Jobs it created are not affected.`}
          confirmLabel="Delete"
          onClose={() => setPending(null)}
          onConfirm={async () => {
            try {
              await onDelete(pending.conversation.conversation_id);
              setPending(null);
            } catch {
              toast.error("Couldn't delete the conversation.");
            }
          }}
        />
      )}
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  danger,
  onClick,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium ${
        danger
          ? "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      }`}
    >
      <Icon size={14} />
      {label}
    </button>
  );
}
