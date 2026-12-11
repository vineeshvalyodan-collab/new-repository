import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  MessageSquare,
  RotateCcw,
  Send,
  Square,
  X,
} from 'lucide-react';
import type { AppMode, BloodRequest, Hospital } from '../types/healthcare';

interface CareAssistantChatProps {
  activeMode: AppMode;
  hospitals: Hospital[];
  bloodRequests: BloodRequest[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

const STARTER_PROMPTS = [
  'Which hospital has the earliest Cardiology slot today?',
  'Where is O- blood needed urgently right now?',
  'Am I eligible to donate whole blood today?',
  'Which department should I book for persistent knee pain?',
];

function renderInlineFormatting(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAssistantText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0);

  return (
    <div className="space-y-2">
      {blocks.map((block, blockIndex) => {
        const lines = block.split('\n').filter((l) => l.trim().length > 0);
        const isBulletList = lines.every((l) => /^[-*•]\s+/.test(l.trim()));

        if (isBulletList) {
          return (
            <ul key={blockIndex} className="list-disc pl-4 space-y-1">
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>
                  {renderInlineFormatting(line.trim().replace(/^[-*•]\s+/, ''))}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={blockIndex} className="whitespace-pre-line">
            {lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 && <br />}
                {renderInlineFormatting(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export default function CareAssistantChat({
  activeMode,
  hospitals,
  bloodRequests,
}: CareAssistantChatProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const liveContext = useMemo(() => {
    const hospitalsSummary = hospitals
      .map((h) => {
        const deptList = h.departments
          .map((d) => {
            const times =
              d.availableTimes.length > 0 ? d.availableTimes.join(', ') : 'None';
            return `${d.name} (${d.slotsLeft} slots left; times: ${times}; ${d.leadDoctor})`;
          })
          .join(' | ');
        return `- ${h.name} (${h.area}, ${h.city}, ${h.distanceKm} km): ${deptList}`;
      })
      .join('\n');

    const bloodRequestsSummary = bloodRequests
      .map(
        (r) =>
          `- [${r.bloodGroup}] ${r.urgency} | ${r.caseLabel} at ${r.hospitalName} (${r.area}) | ${r.unitsPledged}/${r.unitsNeeded} units pledged`
      )
      .join('\n');

    return {
      activeMode:
        activeMode === 'appointments'
          ? 'Book Hospital Appointment'
          : 'Urgent Blood & Donation',
      hospitalsSummary,
      bloodRequestsSummary,
    };
  }, [activeMode, hospitals, bloodRequests]);

  // Auto-scroll as messages update
  useEffect(() => {
    if (!isOpen) return;
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, isOpen, isStreaming, errorMessage]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  // Abort active stream on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
  };

  const sendMessage = async (rawText: string, baseMessages?: ChatMessage[]) => {
    const trimmed = rawText.trim();
    if (!trimmed || isStreaming) return;

    const history = baseMessages ?? messages;
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const assistantMsgId = `model-${Date.now() + 1}`;
    const nextConversation = [...history, userMsg];

    setMessages([...nextConversation, { id: assistantMsgId, role: 'model', text: '' }]);
    setInputValue('');
    setErrorMessage(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextConversation.map((m) => ({ role: m.role, text: m.text })),
          context: liveContext,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let serverError = 'Unable to reach the assistant right now.';
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) serverError = payload.error;
        } catch {
          // Use fallback message
        }
        throw new Error(serverError);
      }

      if (!response.body) {
        throw new Error('No response stream received from server.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const eventChunk of events) {
          const dataLine = eventChunk
            .split('\n')
            .find((line) => line.startsWith('data: '));
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine.slice(6)) as {
            text?: string;
            done?: boolean;
            error?: string;
          };

          if (parsed.error) {
            throw new Error(parsed.error);
          }

          if (parsed.text) {
            accumulatedText += parsed.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, text: accumulatedText } : m
              )
            );
          }
        }
      }

      if (!accumulatedText.trim()) {
        throw new Error('The assistant returned an empty response. Please try again.');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        // Keep whatever text was streamed before cancellation; remove empty placeholder
        setMessages((prev) =>
          prev.filter((m) => !(m.id === assistantMsgId && m.text.trim() === ''))
        );
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : 'Something went wrong while contacting the assistant.';
        setErrorMessage(msg);
        setMessages((prev) =>
          prev.filter((m) => !(m.id === assistantMsgId && m.text.trim() === ''))
        );
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(inputValue);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(inputValue);
    }
  };

  const handleRetryLast = () => {
    const lastUserIndex = [...messages]
      .reverse()
      .findIndex((m) => m.role === 'user');
    if (lastUserIndex === -1) return;
    const actualIndex = messages.length - 1 - lastUserIndex;
    const lastUserText = messages[actualIndex].text;
    const priorMessages = messages.slice(0, actualIndex);
    void sendMessage(lastUserText, priorMessages);
  };

  const handleResetChat = () => {
    stopStreaming();
    setMessages([]);
    setErrorMessage(null);
    inputRef.current?.focus();
  };

  return (
    <>
      {/* Floating Chat Launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open CareLink AI Assistant"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-full shadow-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Care Assistant</span>
        </button>
      )}

      {/* Expandable Chat Panel */}
      {isOpen && (
        <aside
          aria-label="CareLink AI Assistant"
          className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[400px] h-[540px] max-h-[calc(100vh-2.5rem)] bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden"
        >
          {/* Chat Header */}
          <div className="px-4 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
                CareLink Assistant
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Hospital slots, departments &amp; blood eligibility
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  aria-label="Reset conversation"
                  title="New conversation"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close CareLink Assistant"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Viewport */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-slate-50/50"
          >
            {messages.length === 0 ? (
              <div className="space-y-4 py-2">
                <div className="bg-white border border-slate-200 rounded-xl p-3.5 text-sm text-slate-700 leading-relaxed">
                  Ask about live outpatient slots, which medical department fits your visit,
                  active urgent blood shortages, or whole-blood donor eligibility.
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-500 px-0.5">
                    Suggested questions
                  </p>
                  <div className="space-y-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="w-full text-left px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 bg-white border border-slate-200 hover:border-sky-300 hover:text-sky-900 rounded-xl transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isWaitingForFirstToken = !isUser && msg.text === '' && isStreaming;

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-sky-700 text-white rounded-br-sm'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                      }`}
                    >
                      {isWaitingForFirstToken ? (
                        <span className="text-slate-400">Checking live availability...</span>
                      ) : isUser ? (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <FormattedAssistantText text={msg.text} />
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {errorMessage && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-800 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">{errorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={handleRetryLast}
                  className="text-xs font-semibold text-red-700 hover:text-red-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Input Composer */}
          <div className="border-t border-slate-200 bg-white p-3 shrink-0 space-y-2">
            <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
              <label htmlFor="care-assistant-input" className="sr-only">
                Ask CareLink Assistant
              </label>
              <textarea
                id="care-assistant-input"
                ref={inputRef}
                rows={1}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about slots, departments, or blood needs..."
                disabled={isStreaming}
                className="flex-1 resize-none max-h-24 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 disabled:opacity-60"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  aria-label="Stop response"
                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 text-white shrink-0 transition-colors cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputValue.trim()}
                  aria-label="Send message"
                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-sky-700 hover:bg-sky-800 disabled:bg-slate-200 disabled:text-slate-400 text-white shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </form>

            <p className="text-[11px] text-slate-400 leading-tight px-0.5">
              Informational guidance only. Call emergency services for urgent medical crises.
            </p>
          </div>
        </aside>
      )}
    </>
  );
}
