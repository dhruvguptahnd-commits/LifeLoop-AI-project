import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { useWorkspace } from '@/hooks/useWorkspace';
import {
  loadChatHistory,
  saveChatHistory,
  sendAssistantMessage,
  undoAssistantAction,
} from '@/services/dataService';
import { cn, createId } from '@/lib/utils';
import { formatDateTimeInTz } from '@/utils/dateUtils';
import type { AIProposedAction, ChatMessage } from '@/types';
import { AiOrbAvatar } from '@/components/ui/LogoMark';
import { SpatialOrb3D } from '@/components/ui/SpatialOrb3D';

const SUGGESTED_PROMPTS = [
  'Summarize my tasks, unpaid bills, and upcoming reminders.',
  'Remind me to pay electricity tomorrow at 9 AM.',
  'Add an Internet bill for $55 due next Friday.',
  'Add milk and bread to my shopping list.',
  'What should I prioritize first today?',
];

const VOICE_LANGS = [
  { code: 'en-IN', label: 'EN (India)' },
  { code: 'en-US', label: 'EN (US)' },
  { code: 'hi-IN', label: 'हिन्दी / Hinglish' },
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function cleanSpeechText(text: string): string {
  return text
    .replace(/[*_`#>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function AssistantPage() {
  const { data: workspace, health, invalidateWorkspace } = useWorkspace();
  const { pushToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadChatHistory());
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [aiMode, setAiMode] = useState<'fast' | 'deep'>('deep');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const timezone = workspace?.profile?.timezone || 'UTC';
  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    saveChatHistory(messages);
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (ttsSupported) window.speechSynthesis.cancel();
    };
  }, [ttsSupported]);

  const speakMessage = (msgId: string, text: string) => {
    if (!ttsSupported) return;
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanSpeechText(text));
    utterance.lang = voiceLang;
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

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

      const t0 = performance.now();
      const res = await sendAssistantMessage({
        message: trimmed,
        timezone,
        mode: aiMode,
        history: historyPayload.slice(0, -1),
      });
      const clientMs = Math.round(performance.now() - t0);

      const assistantMsg: ChatMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toISOString(),
        actions: res.actions,
        latencyMs: res.latencyMs ?? clientMs,
        modelUsed: res.modelUsed,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (autoSpeak && ttsSupported) {
        speakMessage(assistantMsg.id, assistantMsg.content);
      }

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

  const toggleVoiceInput = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      pushToast({
        kind: 'error',
        title: 'Voice input unsupported',
        description: 'Use Chrome or Edge to enable microphone voice commands.',
      });
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new Ctor();
    recognition.lang = voiceLang;
    recognition.interimResults = true;
    recognition.continuous = false;

    let finalTranscript = '';

    recognition.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const part = result[0]?.transcript ?? '';
        combined += part;
        if (result.isFinal) {
          finalTranscript += `${part} `;
        }
      }
      setInput(combined.trim());
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error && event.error !== 'no-speech' && event.error !== 'aborted') {
        pushToast({
          kind: 'error',
          title: 'Microphone error',
          description: `Voice capture failed (${event.error}). Check browser mic permission.`,
        });
      }
    };

    recognition.onend = () => {
      setListening(false);
      const spoken = finalTranscript.trim();
      if (spoken) {
        void sendPrompt(spoken);
      }
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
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
    if (ttsSupported) window.speechSynthesis.cancel();
    setSpeakingMsgId(null);
    const initial: ChatMessage[] = [
      {
        id: 'msg_welcome',
        role: 'assistant',
        content:
          "Hello! I'm your LifeLoop AI assistant. You can type or tap the mic to manage tasks, bills, shopping items, and reminders. What would you like to do?",
        timestamp: new Date().toISOString(),
      },
    ];
    setMessages(initial);
    saveChatHistory(initial);
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-5 min-h-[calc(100vh-10rem)]">
      {/* Assistant Header with 3D Spatial Core */}
      <div className="ll-glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-ll-electric/40">
        <div className="flex items-center gap-3.5">
          <SpatialOrb3D size="md" active={sending || listening || speakingMsgId !== null} />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display font-bold text-xl text-ll-navy">LifeLoop Copilot</h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-ll-bg-2 border border-ll-electric/40 text-[11px] font-semibold text-ll-primary-accessible">
                <Zap className="w-3 h-3" />
                {health?.gemini.status === 'connected'
                  ? `Connected · ${health.gemini.model}`
                  : 'Server Proxy'}
              </span>
              {(listening || speakingMsgId !== null) && (
                <span className="inline-flex items-end gap-0.5 h-4 px-2 py-0.5 rounded-full bg-ll-bg-2 border border-ll-electric/50">
                  {[0, 1, 2, 3, 4].map((bar) => (
                    <motion.span
                      key={bar}
                      animate={{ height: ['25%', '100%', '35%'] }}
                      transition={{
                        duration: 0.65,
                        repeat: Infinity,
                        delay: bar * 0.1,
                        ease: 'easeInOut',
                      }}
                      className="w-0.5 rounded-full bg-electric-gradient"
                    />
                  ))}
                </span>
              )}
            </div>
            <p className="text-xs text-ll-muted mt-1">
              Timezone: <span className="font-mono">{timezone}</span> · Voice &amp; text actions with Undo
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex p-0.5 rounded-xl bg-ll-bg-2 border border-ll-border">
            <button
              type="button"
              onClick={() => setAiMode('deep')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1',
                aiMode === 'deep' ? 'll-btn-primary text-white' : 'text-ll-muted hover:text-ll-navy',
              )}
            >
              <Sparkles className="w-3 h-3" />
              3.5 Flash
            </button>
            <button
              type="button"
              onClick={() => setAiMode('fast')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1',
                aiMode === 'fast' ? 'll-btn-primary text-white' : 'text-ll-muted hover:text-ll-navy',
              )}
            >
              <Zap className="w-3 h-3" />
              Fast Lite
            </button>
          </div>

          <select
            aria-label="Voice language"
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value)}
            className="ll-input px-2.5 py-1.5 text-xs font-semibold"
          >
            {VOICE_LANGS.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>

          {ttsSupported && (
            <button
              type="button"
              onClick={() => {
                if (autoSpeak) window.speechSynthesis.cancel();
                setAutoSpeak((s) => !s);
              }}
              aria-label={autoSpeak ? 'Disable voice replies' : 'Enable voice replies'}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors',
                autoSpeak
                  ? 'bg-ll-bg-2 border-ll-electric text-ll-primary-accessible'
                  : 'border-ll-border text-ll-muted hover:text-ll-navy',
              )}
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{autoSpeak ? 'Voice On' : 'Voice Off'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleClearChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-ll-border text-xs font-semibold text-ll-muted hover:text-ll-navy"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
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

              <div className="flex items-center gap-2 px-1">
                <p className="text-[10px] font-mono text-ll-muted">
                  {formatDateTimeInTz(msg.timestamp, timezone, 'h:mm a')}
                </p>
                {msg.role === 'assistant' && typeof msg.latencyMs === 'number' && !msg.error && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-ll-bg-2 border border-ll-border font-mono text-[10px] text-ll-primary-accessible">
                    <Zap className="w-2.5 h-2.5" />
                    {(msg.latencyMs / 1000).toFixed(2)}s
                  </span>
                )}
                {msg.role === 'assistant' && !msg.error && ttsSupported && (
                  <button
                    type="button"
                    onClick={() => speakMessage(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-ll-primary-accessible hover:underline"
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>{speakingMsgId === msg.id ? 'Stop' : 'Listen'}</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        ))}

        {sending && (
          <div className="flex items-center gap-3">
            <AiOrbAvatar size="sm" />
            <div className="px-4 py-2.5 rounded-2xl bg-ll-bg-2 border border-ll-border flex items-center gap-2.5">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-ll-primary animate-bounce" />
                <span className="w-2 h-2 rounded-full bg-ll-electric animate-bounce [animation-delay:120ms]" />
                <span className="w-2 h-2 rounded-full bg-ll-accent animate-bounce [animation-delay:240ms]" />
              </div>
              <span className="text-xs font-medium text-ll-muted">
                {aiMode === 'fast' ? 'Responding in Fast Lite mode...' : 'Analyzing deeply with Gemini 3.5 Flash...'}
              </span>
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
          placeholder={
            listening
              ? 'Listening... speak your command now'
              : 'Ask LifeLoop AI by voice or text (English / Hinglish)...'
          }
          aria-label="Message LifeLoop AI"
          className="flex-1 bg-transparent px-2 py-2 text-sm text-ll-navy placeholder:text-ll-muted focus:outline-none"
        />
        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoiceInput}
            disabled={sending}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            title={listening ? 'Stop listening' : 'Speak command'}
            className={cn(
              'w-10 h-10 rounded-xl flex items-center justify-center transition-all shrink-0',
              listening
                ? 'bg-ll-danger text-white ring-4 ring-ll-danger/25 animate-pulse'
                : 'bg-ll-bg-2 border border-ll-border text-ll-primary-accessible hover:border-ll-electric',
            )}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}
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
