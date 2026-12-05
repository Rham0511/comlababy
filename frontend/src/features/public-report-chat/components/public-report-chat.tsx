import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  Clock3,
  MessageCircle,
  Plus,
  Send,
  X,
} from 'lucide-react'

type Message = {
  role: 'user' | 'assistant'
  content: string
}

type ReportDraft = {
  category: 'equipment' | 'pc_station' | 'laboratory_facility'
  equipmentId: string
  location: string
  description: string
  readyForReview: boolean
}

type Thread = {
  id: string
  title: string
  updatedAt: number
  messages: Message[]
  intent: 'help' | 'report'
  category: string
  draft: ReportDraft | null
}

type ChatResponse = {
  reply: string
  intent: 'help' | 'report'
  draft: ReportDraft | null
}

const historyStorageKey = 'comlab-public-chat-history'
const reportDraftStorageKey = 'comlab-public-report-draft'
const welcomeMessage =
  'Hi! Ask me about ComLab or describe an issue. I’ll help gather the details.'

const suggestions = [
  {
    prompt: 'What can I do in the ComLab system?',
    label: 'What can I do in ComLab?',
  },
  {
    prompt: 'How do I register for an account?',
    label: 'How do I register?',
  },
  {
    prompt: 'How can I borrow equipment?',
    label: 'How can I borrow equipment?',
  },
  {
    prompt: 'I want to report a problem, but I’m not sure what details you need.',
    label: 'I want to report a problem',
  },
]

const categoryLabels: Record<ReportDraft['category'], string> = {
  equipment: 'Equipment issue',
  pc_station: 'PC station issue',
  laboratory_facility: 'Laboratory / facility issue',
}

const equipmentLabels: Record<ReportDraft['category'], string> = {
  equipment: 'Equipment name or asset ID',
  pc_station: 'PC station ID',
  laboratory_facility: 'Related equipment or PC',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isMessage(value: unknown): value is Message {
  return (
    isRecord(value) &&
    (value.role === 'user' || value.role === 'assistant') &&
    typeof value.content === 'string' &&
    value.content.length > 0 &&
    value.content.length <= 1200
  )
}

function isDraft(value: unknown): value is ReportDraft {
  return (
    isRecord(value) &&
    (value.category === 'equipment' ||
      value.category === 'pc_station' ||
      value.category === 'laboratory_facility') &&
    typeof value.equipmentId === 'string' &&
    typeof value.location === 'string' &&
    typeof value.description === 'string' &&
    typeof value.readyForReview === 'boolean'
  )
}

function isThread(value: unknown): value is Thread {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.updatedAt === 'number' &&
    Array.isArray(value.messages) &&
    value.messages.length > 0 &&
    value.messages.length <= 12 &&
    value.messages.every(isMessage) &&
    (value.intent === 'help' || value.intent === 'report') &&
    typeof value.category === 'string' &&
    (value.draft === null || isDraft(value.draft))
  )
}

function isChatResponse(value: unknown): value is ChatResponse {
  return (
    isRecord(value) &&
    typeof value.reply === 'string' &&
    value.reply.trim().length > 0 &&
    (value.intent === 'help' || value.intent === 'report') &&
    (value.draft === null || isDraft(value.draft))
  )
}

function createConversation(): Thread {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
    title: '',
    updatedAt: Date.now(),
    messages: [],
    intent: 'help',
    category: '',
    draft: null,
  }
}

function readHistory(): Thread[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(historyStorageKey) ?? '[]',
    )
    if (!Array.isArray(saved)) {
      throw new Error('Saved conversations have an invalid format.')
    }

    return saved.filter(isThread).slice(0, 30)
  } catch (error) {
    console.warn('Unable to load saved chatbot conversations.', error)
    return []
  }
}

function PublicReportChat() {
  const [isOpen, setIsOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [threads, setThreads] = useState<Thread[]>(readHistory)
  const [thread, setThread] = useState<Thread>(createConversation)
  const [input, setInput] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [handoffBusy, setHandoffBusy] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isOpen && !isHistoryOpen) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [isOpen, isHistoryOpen])

  useEffect(() => {
    if (!isOpen) return

    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [isOpen])

  useEffect(() => {
    messagesRef.current?.scrollTo({
      top: messagesRef.current.scrollHeight,
      behavior: 'smooth',
    })
  }, [thread.messages, status])

  const saveThread = (nextThread: Thread) => {
    if (nextThread.messages.length === 0) return

    const nextThreads = [
      nextThread,
      ...threads.filter((savedThread) => savedThread.id !== nextThread.id),
    ]
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .slice(0, 30)

    setThreads(nextThreads)
    try {
      window.localStorage.setItem(
        historyStorageKey,
        JSON.stringify(nextThreads),
      )
    } catch (error) {
      console.warn('Unable to save chatbot conversation history.', error)
    }
  }

  const sendMessage = async (rawMessage: string) => {
    const message = rawMessage.trim()
    if (busy || message.length < 2) return
    if (thread.messages.length >= 11) {
      setStatus(
        'This chat has reached its limit. Please continue with the report form or start a new chat.',
      )
      return
    }

    const userMessage: Message = { role: 'user', content: message }
    const requestMessages = [...thread.messages, userMessage]
    setThread({ ...thread, messages: requestMessages })
    setInput('')
    setStatus('')
    setBusy(true)

    try {
      const response = await fetch('/api/public-report-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ messages: requestMessages }),
      })
      const result: unknown = await response.json().catch(() => null)

      if (!response.ok) {
        const messageFromServer =
          isRecord(result) && typeof result.error === 'string'
            ? result.error
            : 'Unable to continue the chat.'
        throw new Error(messageFromServer)
      }
      if (!isChatResponse(result)) {
        throw new Error('The assistant returned an invalid response.')
      }

      const nextMessages = [
        ...requestMessages,
        { role: 'assistant' as const, content: result.reply },
      ]
      const firstUserMessage = nextMessages.find(
        (item) => item.role === 'user',
      )
      const nextThread: Thread = {
        ...thread,
        title: firstUserMessage?.content.trim().slice(0, 52) ?? '',
        updatedAt: Date.now(),
        messages: nextMessages,
        intent: result.intent,
        category: result.draft?.category ?? '',
        draft: result.intent === 'report' ? result.draft : null,
      }
      setThread(nextThread)
      saveThread(nextThread)
    } catch (error) {
      setThread(thread)
      setInput(message)
      setStatus(
        error instanceof Error
          ? error.message
          : 'Unable to continue the chat. Please try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void sendMessage(input)
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) {
      return
    }
    event.preventDefault()
    void sendMessage(input)
  }

  const startNewConversation = () => {
    if (busy) return
    setThread(createConversation())
    setInput('')
    setStatus('')
    setIsHistoryOpen(false)
  }

  const openConversation = (selectedThread: Thread) => {
    if (busy) return
    setThread(selectedThread)
    setStatus('')
    setIsHistoryOpen(false)
  }

  const updateDraft = (field: keyof Omit<ReportDraft, 'category' | 'readyForReview'>, value: string) => {
    if (!thread.draft) return
    const nextThread = {
      ...thread,
      draft: { ...thread.draft, [field]: value },
    }
    setThread(nextThread)
    saveThread(nextThread)
  }

  const continueToAuth = async (destination: 'login' | 'register') => {
    const draft = thread.draft
    if (!draft) return

    const reviewedDraft: ReportDraft = {
      ...draft,
      equipmentId: draft.equipmentId.trim(),
      location: draft.location.trim(),
      description: draft.description.trim(),
    }
    if (
      reviewedDraft.equipmentId.length < 2 ||
      reviewedDraft.description.length < 8 ||
      (reviewedDraft.category === 'laboratory_facility' &&
        !reviewedDraft.location)
    ) {
      setStatus(
        'Complete the equipment ID, description, and any required room/location before continuing.',
      )
      return
    }

    setHandoffBusy(true)
    setStatus('')
    try {
      window.localStorage.setItem(
        reportDraftStorageKey,
        JSON.stringify(reviewedDraft),
      )
      const response = await fetch('/api/public-report-chat/continue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ draft: reviewedDraft }),
      })
      const result: unknown = await response.json().catch(() => null)

      if (!response.ok) {
        const messageFromServer =
          isRecord(result) && typeof result.error === 'string'
            ? result.error
            : 'Unable to continue to sign in. Please try again.'
        throw new Error(messageFromServer)
      }

      const nextLocation =
        isRecord(result) && typeof result[destination] === 'string'
          ? result[destination]
          : isRecord(result) && typeof result.redirect === 'string'
            ? result.redirect
            : null
      if (!nextLocation) {
        throw new Error('Unable to prepare the sign-in page. Please try again.')
      }
      window.location.assign(nextLocation)
    } catch (error) {
      console.error('Unable to continue from the public report chat.', error)
      setStatus(
        error instanceof Error
          ? error.message
          : 'Unable to continue to sign in. Please try again.',
      )
    } finally {
      setHandoffBusy(false)
    }
  }

  const reviewDraft = thread.draft?.readyForReview ? thread.draft : null

  return (
    <div className="fixed bottom-4 right-4 z-[80] font-sans text-emerald-50">
      <section
        aria-labelledby="public-report-chat-title"
        aria-modal="true"
        className={`absolute bottom-[4.1rem] right-0 flex h-[min(610px,calc(100dvh-6rem))] min-h-[360px] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[1.15rem] border border-emerald-200/25 bg-gradient-to-br from-[#051a12] to-[#020f0b] shadow-[0_22px_60px_rgba(0,0,0,0.5)] backdrop-blur-xl ${
          isOpen ? '' : 'hidden'
        }`}
        id="public-report-chat-panel"
        role="dialog"
      >
        <header className="flex items-center justify-between gap-4 border-b border-emerald-200/15 px-4 py-4">
          <div>
            <h2
              className="m-0 text-base font-extrabold text-emerald-50"
              id="public-report-chat-title"
            >
              ComLab Assistant
            </h2>
            <p className="mb-0 mt-1 text-xs text-emerald-200">
              Ask about ComLab or describe a problem
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              aria-label="New conversation"
              className="grid size-8 place-items-center rounded-lg border border-emerald-200/20 bg-white/[0.06] text-emerald-50 transition hover:border-emerald-300/50 hover:bg-emerald-500/15 disabled:opacity-50"
              disabled={busy || handoffBusy}
              onClick={startNewConversation}
              title="New conversation"
              type="button"
            >
              <Plus aria-hidden="true" className="size-4" />
            </button>
            <button
              aria-expanded={isHistoryOpen}
              aria-label="Conversation history"
              className="grid size-8 place-items-center rounded-lg border border-emerald-200/20 bg-white/[0.06] text-emerald-50 transition hover:border-emerald-300/50 hover:bg-emerald-500/15 disabled:opacity-50"
              disabled={busy || handoffBusy}
              onClick={() => setIsHistoryOpen((open) => !open)}
              title="Conversation history"
              type="button"
            >
              <Clock3 aria-hidden="true" className="size-4" />
            </button>
            <button
              aria-label="Close report chat"
              className="grid size-10 place-items-center rounded-xl border border-emerald-200/20 bg-white/[0.06] text-emerald-50 transition hover:bg-white/10"
              onClick={() => setIsOpen(false)}
              type="button"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
        </header>

        {isHistoryOpen ? (
          <section
            aria-label="Conversation history"
            className="min-h-0 flex-1 overflow-y-auto p-3"
          >
            <h3 className="mb-3 text-xs font-semibold text-emerald-200">
              Recent conversations
            </h3>
            {threads.length === 0 ? (
              <p className="my-2 text-xs text-emerald-100/65">
                No saved conversations yet.
              </p>
            ) : (
              <div className="grid gap-2">
                {threads.map((savedThread) => (
                  <button
                    aria-current={savedThread.id === thread.id}
                    className="grid gap-1 rounded-xl border border-emerald-200/15 bg-white/[0.035] p-3 text-left transition hover:border-emerald-300/50 hover:bg-emerald-500/10 aria-current:border-emerald-300/50 aria-current:bg-emerald-500/15"
                    key={savedThread.id}
                    onClick={() => openConversation(savedThread)}
                    type="button"
                  >
                    <span className="truncate text-sm text-emerald-50">
                      {savedThread.title}
                    </span>
                    <time className="text-[0.68rem] text-emerald-100/55">
                      {new Date(savedThread.updatedAt).toLocaleString()}
                    </time>
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            <div
              aria-live="polite"
              aria-relevant="additions"
              className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3"
              id="public-report-chat-messages"
              ref={messagesRef}
              role="log"
            >
              {thread.messages.length === 0 ? (
                <p className="max-w-[88%] self-start rounded-xl rounded-bl-sm border border-white/[0.04] bg-white/[0.07] px-3 py-2.5 text-sm leading-5 text-emerald-50/90">
                  {welcomeMessage}
                </p>
              ) : (
                thread.messages.map((message, index) => (
                  <p
                    className={`max-w-[88%] whitespace-pre-wrap rounded-xl px-3 py-2.5 text-sm leading-5 ${
                      message.role === 'user'
                        ? 'self-end rounded-br-sm bg-emerald-600 text-white'
                        : 'self-start rounded-bl-sm border border-white/[0.04] bg-white/[0.07] text-emerald-50/90'
                    }`}
                    key={`${thread.id}-${index}`}
                  >
                    {message.content}
                  </p>
                ))
              )}
              {thread.messages.length === 0 && (
                <div
                  aria-label="Suggested questions"
                  className="mt-auto grid justify-items-start gap-2 pb-1"
                  id="public-report-chat-suggestions"
                >
                  {suggestions.map((suggestion) => (
                    <button
                      className="max-w-full rounded-xl border border-emerald-200/15 bg-white/[0.035] px-3 py-2 text-left text-xs leading-5 text-emerald-50/85 transition hover:border-emerald-300/45 hover:bg-emerald-500/10 disabled:opacity-50"
                      disabled={busy}
                      key={suggestion.prompt}
                      onClick={() => void sendMessage(suggestion.prompt)}
                      type="button"
                    >
                      {suggestion.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {reviewDraft && (
              <section
                aria-label="Review report details"
                className="grid max-h-52 gap-2 overflow-y-auto border-t border-emerald-200/10 p-3"
                id="public-report-chat-review"
              >
                <p className="m-0 text-xs font-semibold text-emerald-200">
                  {categoryLabels[reviewDraft.category]}
                </p>
                <label className="grid gap-1 text-xs text-emerald-100/80">
                  <span>{equipmentLabels[reviewDraft.category]}</span>
                  <input
                    autoComplete="off"
                    className="min-w-0 rounded-lg border border-emerald-200/15 bg-black/20 px-3 py-2 text-sm text-emerald-50 outline-none focus:border-emerald-300/60 focus:ring-2 focus:ring-emerald-300/20"
                    maxLength={120}
                    onChange={(event) =>
                      updateDraft('equipmentId', event.currentTarget.value)
                    }
                    value={reviewDraft.equipmentId}
                  />
                </label>
                <label className="grid gap-1 text-xs text-emerald-100/80">
                  Room or location
                  <input
                    autoComplete="off"
                    className="min-w-0 rounded-lg border border-emerald-200/15 bg-black/20 px-3 py-2 text-sm text-emerald-50 outline-none focus:border-emerald-300/60 focus:ring-2 focus:ring-emerald-300/20"
                    maxLength={120}
                    onChange={(event) =>
                      updateDraft('location', event.currentTarget.value)
                    }
                    value={reviewDraft.location}
                  />
                </label>
                <label className="grid gap-1 text-xs text-emerald-100/80">
                  Issue description
                  <textarea
                    className="min-w-0 resize-y rounded-lg border border-emerald-200/15 bg-black/20 px-3 py-2 text-sm text-emerald-50 outline-none focus:border-emerald-300/60 focus:ring-2 focus:ring-emerald-300/20"
                    maxLength={1200}
                    onChange={(event) =>
                      updateDraft('description', event.currentTarget.value)
                    }
                    value={reviewDraft.description}
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                    disabled={busy || handoffBusy}
                    onClick={() => void continueToAuth('login')}
                    type="button"
                  >
                    Sign in to continue
                  </button>
                  <button
                    className="flex-1 rounded-lg border border-emerald-200/20 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-emerald-50 transition hover:bg-white/10 disabled:opacity-50"
                    disabled={busy || handoffBusy}
                    onClick={() => void continueToAuth('register')}
                    type="button"
                  >
                    Register as student
                  </button>
                </div>
              </section>
            )}
          </>
        )}

        {status && (
          <p
            className="m-0 border-t border-red-300/20 px-3 py-2 text-xs text-red-200"
            id="public-report-chat-status"
            role="status"
          >
            {status}
          </p>
        )}

        {!isHistoryOpen && (
          <form
            className="flex items-end gap-2 border-t border-emerald-200/15 p-3"
            id="public-report-chat-form"
            onSubmit={handleSubmit}
          >
            <textarea
              aria-label="Message ComLab Assistant"
              autoComplete="off"
              className="max-h-28 min-h-12 min-w-0 flex-1 resize-none rounded-xl border border-emerald-300/35 bg-emerald-950/40 px-3 py-3 text-sm text-emerald-50 outline-none placeholder:text-emerald-100/55 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
              enterKeyHint="send"
              id="public-report-chat-input"
              maxLength={600}
              onChange={(event) => setInput(event.currentTarget.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Type a message…"
              ref={inputRef}
              required
              rows={1}
              value={input}
            />
            <button
              aria-label="Send message"
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-emerald-300/30 bg-gradient-to-br from-emerald-600 to-emerald-700 text-white transition hover:brightness-110 disabled:cursor-wait disabled:opacity-55"
              disabled={busy || input.trim().length < 2}
              type="submit"
            >
              <Send aria-hidden="true" className="size-4" />
            </button>
          </form>
        )}
      </section>

      <button
        aria-controls="public-report-chat-panel"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Open ComLab Assistant"
        className="grid size-[3.6rem] place-items-center rounded-full border border-emerald-200/50 bg-gradient-to-br from-emerald-600 to-emerald-700 text-white shadow-[0_12px_30px_rgba(0,0,0,0.35),0_0_0_4px_rgba(16,185,129,0.1)] transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-200"
        id="public-report-chat-toggle"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <MessageCircle aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}

export default PublicReportChat
