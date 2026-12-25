'use client';

import { Bot, Send, Sparkles, User } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';

import { ListingCard } from '@/components/marketplace/listing-card';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/format';
import type { AssistantReply, Listing } from '@/lib/types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  recommendedListings?: Listing[];
  suggestedCategories?: Array<{ id?: string; name: string; slug: string }>;
  mode?: AssistantReply['mode'];
}

const SUGGESTIONS = [
  'Find a laptop under 30,000 taka in Dhaka',
  'Show me bicycles in good condition',
  'What furniture is available for a small apartment?',
  'How does Bechedaw protect buyers?',
];

let messageCounter = 0;
const nextId = () => `m-${++messageCounter}`;

export function AssistantView() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hi! I'm the Bechedaw shopping assistant. Tell me what you're looking for — a product, a budget, or a location — and I'll search live listings for you.",
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > 1000) {
      setError('Please keep your message under 1000 characters.');
      return;
    }
    setError(null);
    setInput('');

    const history = messages
      .filter((message) => message.id !== 'welcome')
      .slice(-8)
      .map((message) => ({ role: message.role, content: message.content }));

    const userMessage: ChatMessage = { id: nextId(), role: 'user', content: trimmed };
    setMessages((list) => [...list, userMessage]);
    setSending(true);
    try {
      const res = await apiFetch<{ success: true; data: AssistantReply }>('/api/v1/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed, history }),
      });
      const reply = res.data;
      setMessages((list) => [
        ...list,
        {
          id: nextId(),
          role: 'assistant',
          content: reply.reply,
          recommendedListings: reply.recommendedListings,
          suggestedCategories: reply.suggestedCategories,
          mode: reply.mode,
        },
      ]);
    } catch (err) {
      setError(errorMessage(err));
      // Keep the user's message visible; offer them to retry by re-sending.
    } finally {
      setSending(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <div className="page-wrap py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand-600">
              <Sparkles className="size-3.5" /> Smart shopping
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-brand-950">
              Bechedaw AI Assistant
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600">
              Ask in plain English or Bangla-English. The assistant searches live Bechedaw listings
              and only recommends real, available items.
            </p>
          </div>
          <span className="rounded-full border border-brand-200 bg-white px-3 py-1 text-[11px] font-semibold text-brand-700">
            Up to 20 questions / minute
          </span>
        </div>

        <div className="surface overflow-hidden">
          <div ref={scrollRef} className="max-h-[60vh] min-h-[380px] space-y-5 overflow-y-auto bg-gradient-to-b from-brand-50/40 to-white p-4 sm:p-6">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  'flex gap-3',
                  message.role === 'user' ? 'flex-row-reverse' : 'flex-row',
                )}
              >
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full',
                    message.role === 'user'
                      ? 'bg-brand-700 text-white'
                      : 'bg-gradient-to-br from-brand-500 to-emerald-600 text-white',
                  )}
                >
                  {message.role === 'user' ? <User className="size-4" /> : <Bot className="size-4" />}
                </span>
                <div className={cn('min-w-0 max-w-[85%] space-y-3', message.role === 'user' && 'flex flex-col items-end')}>
                  <div
                    className={cn(
                      'rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm',
                      message.role === 'user'
                        ? 'rounded-tr-sm bg-brand-700 text-white'
                        : 'rounded-tl-sm border border-brand-100 bg-white text-slate-700',
                    )}
                  >
                    <p className="whitespace-pre-line break-words">{message.content}</p>
                    {message.role === 'assistant' && message.mode ? (
                      <p className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {message.mode === 'gemini' ? 'Gemini-powered answer' : 'Live catalog search'}
                      </p>
                    ) : null}
                  </div>

                  {message.recommendedListings && message.recommendedListings.length > 0 ? (
                    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                      {message.recommendedListings.slice(0, 4).map((listing) => (
                        <ListingCard key={listing.id} listing={listing} />
                      ))}
                    </div>
                  ) : null}

                  {message.role === 'assistant' &&
                  message.suggestedCategories &&
                  message.suggestedCategories.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {message.suggestedCategories.map((category) => (
                        <Link
                          key={category.slug || category.name}
                          href={`/listings?category=${encodeURIComponent(category.slug)}`}
                          className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-semibold text-brand-700 transition hover:bg-brand-50"
                        >
                          {category.name}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {sending ? (
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-emerald-600 text-white">
                  <Bot className="size-4" />
                </span>
                <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-brand-100 bg-white px-4 py-3">
                  <span className="size-2 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.3s]" />
                  <span className="size-2 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.15s]" />
                  <span className="size-2 animate-bounce rounded-full bg-brand-400" />
                </div>
              </div>
            ) : null}
          </div>

          <div className="border-t border-brand-100 bg-white p-4 sm:p-5">
            {error ? (
              <Alert tone="error" className="mb-3">
                {error}
              </Alert>
            ) : null}

            {messages.length <= 1 ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void sendMessage(suggestion)}
                    disabled={sending}
                    className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 transition hover:border-brand-400 hover:bg-brand-100 disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}

            <form onSubmit={onSubmit} className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Ask about products, budgets or locations…"
                rows={2}
                maxLength={1000}
                disabled={sending}
                className="input-base min-h-[52px] flex-1 resize-none"
                aria-label="Message the assistant"
              />
              <Button type="submit" loading={sending} disabled={!input.trim()} className="h-[52px] px-5">
                <Send className="size-4" /> Send
              </Button>
            </form>
            <p className="mt-2 text-[11px] text-slate-400">
              Press Enter to send, Shift + Enter for a new line. AI answers use live catalog data;
              always check the listing page before buying.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
