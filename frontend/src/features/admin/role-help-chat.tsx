import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Bot, Clock3, History, MessageCircle, Plus, Send, X } from 'lucide-react'
import './role-help-chat.css'

type HelpChat = {
  id: string
  title: string
  lastMessage: string
  updatedAt: string
}

type HelpMessage = {
  id: string
  sender: 'user' | 'assistant'
  content: string
  createdAt: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseChat(value: unknown): HelpChat | null {
  if (!isRecord(value) || (typeof value.id !== 'string' && typeof value.id !== 'number')) return null
  return {
    id: String(value.id),
    title: typeof value.title === 'string' && value.title ? value.title : 'New chat',
    lastMessage: typeof value.lastMessage === 'string' ? value.lastMessage : '',
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
  }
}

function parseMessage(value: unknown): HelpMessage | null {
  if (
    !isRecord(value) ||
    (typeof value.id !== 'string' && typeof value.id !== 'number') ||
    (value.sender !== 'user' && value.sender !== 'assistant') ||
    typeof value.content !== 'string'
  ) return null
  return {
    id: String(value.id),
    sender: value.sender,
    content: value.content,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
  }
}

async function responsePayload(response: Response) {
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `ComLab Help request failed (HTTP ${response.status}).`
    throw new Error(message)
  }
  if (!isRecord(payload)) throw new Error('ComLab Help returned an invalid response.')
  return payload
}

export default function RoleHelpChat() {
  const [isOpen, setIsOpen] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [chats, setChats] = useState<HelpChat[]>([])
  const [selectedChatId, setSelectedChatId] = useState('')
  const [messages, setMessages] = useState<HelpMessage[]>([])
  const [input, setInput] = useState('')
  const [loadingChats, setLoadingChats] = useState(false)
  const [loadedMessagesChatId, setLoadedMessagesChatId] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const loadingMessages = isOpen && Boolean(selectedChatId) && loadedMessagesChatId !== selectedChatId
  const inputRef = useRef<HTMLInputElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen || loaded) return
    const controller = new AbortController()
    void fetch('/api/help/chats', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(responsePayload)
      .then((payload) => {
        const nextChats = Array.isArray(payload.chats)
          ? payload.chats.map(parseChat).filter((chat): chat is HelpChat => chat !== null)
          : []
        setChats(nextChats)
        if (nextChats.length) setSelectedChatId(nextChats[0].id)
        setLoaded(true)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Unable to load chat history.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingChats(false)
      })
    return () => controller.abort()
  }, [isOpen, loaded])

  useEffect(() => {
    if (!isOpen || !selectedChatId) return
    const controller = new AbortController()
    void fetch(`/api/help/chats/${encodeURIComponent(selectedChatId)}/messages`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(responsePayload)
      .then((payload) => {
        const nextMessages = Array.isArray(payload.messages)
          ? payload.messages.map(parseMessage).filter((message): message is HelpMessage => message !== null)
          : []
        setMessages(nextMessages)
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Unable to load this conversation.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedMessagesChatId(selectedChatId)
      })
    return () => controller.abort()
  }, [isOpen, selectedChatId])

  useEffect(() => {
    if (isOpen) inputRef.current?.focus({ preventScroll: true })
  }, [isOpen, selectedChatId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, busy, isOpen])

  useEffect(() => {
    if (!isOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) triggerRef.current?.focus({ preventScroll: true })
  }, [isOpen])

  async function createChat() {
    setBusy(true)
    setError('')
    try {
      const payload = await responsePayload(await fetch('/api/help/chats', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      }))
      const chat = parseChat(payload.chat)
      if (!chat) throw new Error('ComLab Help could not start a new conversation.')
      setChats((current) => [chat, ...current])
      setMessages([])
      setSelectedChatId(chat.id)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to start a new chat.')
    } finally {
      setBusy(false)
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = input.trim()
    if (question.length < 2 || busy) return
    setBusy(true)
    setError('')
    try {
      let chatId = selectedChatId
      if (!chatId) {
        const createPayload = await responsePayload(await fetch('/api/help/chats', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }))
        const chat = parseChat(createPayload.chat)
        if (!chat) throw new Error('ComLab Help could not start a new conversation.')
        chatId = chat.id
        setChats((current) => [chat, ...current])
        setSelectedChatId(chatId)
      }

      const payload = await responsePayload(await fetch('/api/help/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId, question }),
      }))
      if (typeof payload.answer !== 'string' || !payload.answer.trim()) {
        throw new Error('ComLab Help did not return an answer.')
      }
      const answer = payload.answer
      const now = new Date().toISOString()
      setMessages((current) => [
        ...current,
        { id: `${Date.now()}-user`, sender: 'user', content: question, createdAt: now },
        { id: `${Date.now()}-assistant`, sender: 'assistant', content: answer, createdAt: now },
      ])
      setChats((current) => current.map((chat) => chat.id === chatId
        ? { ...chat, title: chat.title === 'New chat' ? question.slice(0, 120) : chat.title, lastMessage: answer, updatedAt: now }
        : chat))
      setInput('')
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Unable to send your question.')
    } finally {
      setBusy(false)
    }
  }

  function toggleChat() {
    const nextOpen = !isOpen
    if (nextOpen) {
      setError('')
      if (!loaded) setLoadingChats(true)
    } else {
      setLoadedMessagesChatId('')
      setMessages([])
    }
    setIsOpen(nextOpen)
  }

  function selectChat(chatId: string) {
    setError('')
    setSelectedChatId(chatId)
  }

  return (
    <>
      <button
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close ComLab Help' : 'Open ComLab Help'}
        className="portal-help-trigger"
        onClick={toggleChat}
        ref={triggerRef}
        title="ComLab Help"
        type="button"
      >
        <MessageCircle aria-hidden="true" size={17} />
      </button>
      {isOpen && (
        <div className="role-help-backdrop">
          <section aria-labelledby="role-help-title" className="role-help-dialog" role="dialog">
            <header className="role-help-header">
              <span className="role-help-avatar"><Bot aria-hidden="true" size={19} /></span>
              <div className="role-help-heading"><h2 id="role-help-title">ComLab Help</h2><p>Guidance for your account and role</p></div>
              <div className="role-help-header-actions">
                <button
                  aria-label="New chat"
                  className="role-help-header-action"
                  disabled={busy || loadingChats}
                  onClick={() => void createChat()}
                  title="New chat"
                  type="button"
                >
                  <Plus aria-hidden="true" size={17} />
                </button>
                <button
                  aria-controls="role-help-history"
                  aria-expanded={showHistory}
                  aria-label={showHistory ? 'Hide conversation history' : 'Show conversation history'}
                  className={`role-help-header-action${showHistory ? ' is-active' : ''}`}
                  onClick={() => setShowHistory((visible) => !visible)}
                  title={showHistory ? 'Hide conversation history' : 'Show conversation history'}
                  type="button"
                >
                  <History aria-hidden="true" size={17} />
                </button>
              </div>
              <button aria-label="Close ComLab Help" className="role-help-close" onClick={() => setIsOpen(false)} type="button"><X size={17} /></button>
            </header>
            <div className={`role-help-layout${showHistory ? '' : ' has-hidden-history'}`}>
              <aside aria-label="Chat history" className="role-help-history" id="role-help-history">
                <div className="role-help-history-toolbar">
                  <span className="role-help-history-label">Recent conversations</span>
                  <button className="role-help-new" disabled={busy || loadingChats} onClick={() => void createChat()} type="button">
                    <Plus size={15} /> New chat
                  </button>
                </div>
                <div className="role-help-chat-list">
                  {chats.map((chat) => (
                    <button
                      aria-current={chat.id === selectedChatId ? 'true' : undefined}
                      className={`role-help-chat-item${chat.id === selectedChatId ? ' is-active' : ''}`}
                      disabled={busy}
                      key={chat.id}
                      onClick={() => selectChat(chat.id)}
                      type="button"
                    >
                      <strong>{chat.title}</strong>
                      <span>{chat.lastMessage || 'No messages yet'}</span>
                    </button>
                  ))}
                  {!loadingChats && !chats.length && <p className="role-help-history-empty">Your conversations will appear here.</p>}
                </div>
              </aside>
              <div className="role-help-conversation">
                <div aria-live="polite" className="role-help-messages" role="log">
                  {loadingChats || loadingMessages
                    ? <p className="role-help-state"><Clock3 size={15} /> Loading conversation…</p>
                    : messages.length
                      ? messages.map((message) => (
                        <article className={`role-help-message is-${message.sender}`} key={message.id}>
                          <span>{message.content}</span>
                        </article>
                      ))
                      : <div className="role-help-welcome"><Bot aria-hidden="true" size={24} /><strong>How can I help?</strong><span>Ask about features and workflows available to your account.</span></div>}
                  {busy && <p className="role-help-state">ComLab Help is thinking…</p>}
                  <div ref={messagesEndRef} />
                </div>
                {error && <p className="role-help-error" role="alert">{error}</p>}
                <form className="role-help-compose" onSubmit={(event) => void sendMessage(event)}>
                  <input
                    aria-label="Ask ComLab Help"
                    maxLength={500}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder="Ask a question…"
                    ref={inputRef}
                    value={input}
                  />
                  <button aria-label="Send question" disabled={busy || input.trim().length < 2} type="submit"><Send size={16} /></button>
                </form>
                <p className="role-help-disclaimer">Answers are based on your role’s ComLab guide.</p>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
