import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, RotateCcw, Send, Sparkles, Trash2, Undo2, Zap } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import {
  loadChatHistory,
  saveChatHistory,
  sendAssistantMessage,
  undoAssistantAction,
} from '@/services/dataService';
import { createId } from '@/lib/utils';
import { formatDateTimeInTz } from '@/utils/dateUtils';
import type { AIProposedAction, ChatMessage } from '@/types';
import { AiOrbAvatar } from '@/components/ui/LogoMark';

const SUGGESTED_PROMPTS = [
  'Summarize my tasks, unpaid bills, and upcoming reminders.',
  'Remind me to pay electricity tomorrow at 9 AM.',
  'Add an Internet bill for $55 due next Friday.',
  'Add milk and bread to my shopping list.',
  'What should I prioritize first today?',
];

export function AssistantPage() {
  const { data: workspace, health, invalidateWorkspace } = useWorkspace();
  const { pushToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadChatHistory());
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const threadRef = useRef<HTMLDivElement | null>(null);

  const timezone = workspace?.profile?.timezone || 'UTC';

  useEffect(() => {
    saveChatHistory(messages);
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => !m.error)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await sendAssistantMessage({
        message: trimmed,
        timezone,
        history: historyPayload.slice(0, -1),
      });

      const assistantMsg: ChatMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toISOString(),
        actions: res.actions,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (res.actions?.some((a) => a.executed)) {
        await invalidateWorkspace();
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Could not reach AI assistant.';
      setMessages((prev) => [
        ...prev,
        {
          id: createId('msg'),
          role: 'assistant',
          content: errMsg,
          timestamp: new Date().toISOString(),
          error: true,
          retryPrompt: trimmed,
        },
      ]);
      pushToast({ kind: 'error', title: 'AI Assistant Error', description: errMsg });
    } finally {
      setSending(false);
    }
  };

  const handleUndoAction = async (msgId: string, action: AIProposedAction) => {
    try {
      await undoAssistantAction(action);
      await invalidateWorkspace();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actions: m.actions?.map((a) => (a.id === action.id ? { ...a, undone: true } : a)),
              }
            : m,
        ),
      );
      pushToast({ kind: 'info', title: 'Action undone', description: `Reverted: ${action.summary}` });
    } catch (err) {
      pushToast({ kind: 'error', title: 'Undo failed', description: (err as Error).message });
    }
  };

  const handleClearChat = () => {
    const initial: ChatMessage[] = [
      {
        id: 'msg_welcome',
        role: 'assistant',
        content:
          "Hello! I'm your LifeLoop AI assistant. I can help organize your day, manage tasks, add shopping items and keep track of reminders. What would you like to do?",
        timestamp: new Date().toISOString(),
      },
    ];
    setMessages(initial);
    saveChatHistory(initial);
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5 min-h-[calc(100vh-10rem)]">
      {/* Assistant Header */}
      <div className="ll-glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-ll-electric/40">
        <div className="flex items-center gap-3.5">
          <AiOrbAvatar size="lg" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display font-bold text-xl text-ll-navy">LifeLoop Copilot</h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-ll-bg-2 border border-ll-electric/40 text-[11px] font-semibold text-ll-primary-accessible">
                <Zap className="w-3 h-3" />
                {health?.gemini.status === 'connected'
                  ? `Connected · ${health.gemini.model}`
                  : 'Server Proxy'}
              </span>
            </div>
            <p className="text-xs text-ll-muted mt-1">
              Timezone: <span className="font-mono">{timezone}</span> · Executes verified database actions with Undo
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearChat}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-ll-border text-xs font-semibold text-ll-muted hover:text-ll-navy self-start sm:self-auto"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Reset Chat
        </button>
      </div>

      {/* Suggested Prompts */}
      <div aria-label="Suggested prompts" className="flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => sendPrompt(prompt)}
            className="px-3.5 py-2 rounded-full bg-ll-surface-elevated border border-ll-electric/40 text-xs font-semibold text-ll-navy hover:border-ll-primary hover:bg-ll-bg-2 transition-colors disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div ref={threadRef} className="flex-1 ll-glass-card p-4 sm:p-6 space-y-4 overflow-y-auto max-h-[54vh]">
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={msg.role === 'user' ? 'flex justify-end' : 'flex items-start gap-3'}
          >
            {msg.role === 'assistant' && <AiOrbAvatar size="sm" pulse={false} />}

            <div className={msg.role === 'user' ? 'max-w-lg' : 'max-w-xl w-full space-y-2.5'}>
              <div
                className={
                  msg.role === 'user'
                    ? 'll-btn-primary px-4 py-3 rounded-2xl rounded-br-sm text-sm text-white'
                    : msg.error
                      ? 'px-4 py-3 rounded-2xl rounded-tl-sm bg-[var(--ll-danger-bg)] border border-ll-danger/30 text-sm text-ll-danger'
                      : 'px-4 py-3 rounded-2xl rounded-tl-sm bg-ll-bg-2/85 border border-ll-border text-sm text-ll-navy whitespace-pre-wrap'
                }
              >
                <p>{msg.content}</p>
                {msg.error && msg.retryPrompt && (
                  <button
                    type="button"
                    onClick={() => sendPrompt(msg.retryPrompt!)}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-ll-surface-elevated border border-ll-danger/30 text-xs font-semibold text-ll-danger"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                )}
              </div>

              {/* Action Confirmation Cards */}
              {msg.actions?.map((act) => (
                <div
                  key={act.id}
                  className="p-3.5 rounded-2xl bg-ll-surface-elevated border border-ll-electric/45 shadow-ll-card flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-[var(--ll-success-bg)] text-ll-success flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ll-navy truncate">
                        {act.undone ? `Undone: ${act.summary}` : act.summary}
                      </p>
                      <p className="font-mono text-[11px] text-ll-muted">
                        tool: {act.tool} · {act.undone ? 'reverted' : act.executed ? 'persisted' : 'failed'}
                      </p>
                    </div>
                  </div>

                  {act.executed && !act.undone && act.createdIds && act.createdIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleUndoAction(msg.id, act)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-ll-border text-xs font-semibold text-ll-navy hover:border-ll-electric shrink-0"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Undo
                    </button>
                  )}
                </div>
              ))}

              <p className="text-[10px] font-mono text-ll-muted px-1">
                {formatDateTimeInTz(msg.timestamp, timezone, 'h:mm a')}
              </p>
            </div>
          </motion.div>
        ))}

        {sending && (
          <div className="flex items-center gap-3">
            <AiOrbAvatar size="sm" />
            <div className="px-4 py-3 rounded-2xl bg-ll-bg-2 border border-ll-border flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-ll-primary animate-bounce" />
              <span className="w-2 h-2 rounded-full bg-ll-electric animate-bounce [animation-delay:120ms]" />
              <span className="w-2 h-2 rounded-full bg-ll-accent animate-bounce [animation-delay:240ms]" />
            </div>
          </div>
        )}
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="ll-glass-card-strong p-2.5 border border-ll-electric/50 flex items-center gap-2"
      >
        <Sparkles className="w-5 h-5 text-ll-primary-accessible ml-2 shrink-0" aria-hidden="true" />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          placeholder="Ask LifeLoop AI in English or Hinglish — tasks, bills, reminders, shopping, or day planning..."
          aria-label="Message LifeLoop AI"
          className="flex-1 bg-transparent px-2 py-2 text-sm text-ll-navy placeholder:text-ll-muted focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="ll-btn-primary w-10 h-10 rounded-xl flex items-center justify-center disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
