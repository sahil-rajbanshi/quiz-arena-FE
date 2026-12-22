import { useEffect, useRef, useState, type Dispatch, type FormEvent } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Spinner';
import { formatTime } from '../../lib/format';
import type { ChatHistoryResponse, ChatMessage } from '../../types/api';
import type { AckResponse, ChatSendData } from '../../types/socket';
import type { RoomAction } from './roomReducer';

const MAX_CHAT_LENGTH = 500;

interface RoomChatPanelProps {
  open: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  loaded: boolean;
  hasMore: boolean;
  nextCursor: string | null;
  youId: string;
  disabled: boolean;
  disabledReason?: string;
  dispatch: Dispatch<RoomAction>;
  sendMessage: (text: string) => Promise<AckResponse<ChatSendData>>;
  loadHistory: (options?: {
    limit?: number;
    before?: string;
  }) => Promise<AckResponse<ChatHistoryResponse>>;
}

export function RoomChatPanel({
  open,
  onClose,
  messages,
  loaded,
  hasMore,
  nextCursor,
  youId,
  disabled,
  disabledReason,
  dispatch,
  sendMessage,
  loadHistory,
}: RoomChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const initialFetchRef = useRef(false);

  // Load recent chat history once when the panel first opens.
  useEffect(() => {
    if (!open || loaded || initialFetchRef.current) return;
    initialFetchRef.current = true;
    setLoadingHistory(true);
    setError(null);
    loadHistory({ limit: 50 })
      .then((result) => {
        if (result.ok) {
          dispatch({
            type: 'CHAT_HISTORY_LOADED',
            items: result.data.items,
            hasMore: result.data.hasMore,
            nextCursor: result.data.nextCursor,
            prepend: false,
          });
        } else {
          initialFetchRef.current = false;
          setError(result.error.message || 'Could not load chat history.');
        }
      })
      .finally(() => {
        setLoadingHistory(false);
      });
  }, [open, loaded, loadHistory, dispatch]);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [open, messages.length]);

  useEffect(() => {
    if (open && !disabled) {
      inputRef.current?.focus();
    }
  }, [open, disabled]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleLoadEarlier = async () => {
    if (!nextCursor || loadingHistory) return;
    setLoadingHistory(true);
    setError(null);
    try {
      const result = await loadHistory({ limit: 50, before: nextCursor });
      if (result.ok) {
        dispatch({
          type: 'CHAT_HISTORY_LOADED',
          items: result.data.items,
          hasMore: result.data.hasMore,
          nextCursor: result.data.nextCursor,
          prepend: true,
        });
      } else {
        setError(result.error.message || 'Could not load earlier messages.');
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || disabled) return;
    setSending(true);
    setError(null);
    try {
      const result = await sendMessage(trimmed);
      if (result.ok) {
        dispatch({ type: 'CHAT_MESSAGE', payload: result.data.message });
        setText('');
      } else {
        setError(
          result.error.code === 'RATE_LIMITED'
            ? 'Sending too fast — wait a moment and try again.'
            : result.error.message || 'Could not send message.',
        );
      }
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <aside className="chat-drawer card" aria-label="Room chat">
      <header className="chat-drawer__head">
        <h2>
          <MessageSquare size={17} aria-hidden="true" />
          Room chat
        </h2>
        <button
          type="button"
          className="icon-btn icon-btn--sm"
          onClick={onClose}
          aria-label="Close room chat"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      <div className="chat-messages" role="log" aria-live="polite">
        {hasMore && (
          <button
            type="button"
            className="btn btn-ghost btn-sm chat-messages__more"
            onClick={() => void handleLoadEarlier()}
            disabled={loadingHistory}
          >
            {loadingHistory ? <Spinner size={14} /> : null}
            {loadingHistory ? 'Loading…' : 'Load earlier messages'}
          </button>
        )}

        {loadingHistory && messages.length === 0 ? (
          <div className="chat-messages__empty">
            <Spinner size={18} />
            <span>Loading chat…</span>
          </div>
        ) : messages.length === 0 ? (
          <p className="chat-messages__empty">No messages yet. Say hello to the room.</p>
        ) : (
          messages.map((message) => {
            const isSelf = message.senderId === youId;
            return (
              <div key={message.id} className={`chat-msg${isSelf ? ' is-me' : ''}`}>
                <Avatar username={message.username} seed={message.senderId} size={28} />
                <div className="chat-msg__body">
                  <div className="chat-msg__meta">
                    <strong>{message.username}</strong>
                    {message.isHost && <Badge tone="accent">Host</Badge>}
                    <span>{formatTime(message.createdAt)}</span>
                  </div>
                  <p className="chat-msg__text">{message.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <div className="chat-drawer__foot">
        {error && (
          <Alert tone="error" title={undefined} onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}
        {disabled && disabledReason && <p className="hint">{disabledReason}</p>}
        <form className="chat-form" onSubmit={(event) => void handleSubmit(event)}>
          <input
            ref={inputRef}
            className="input chat-form__input"
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_CHAT_LENGTH}
            placeholder={disabled ? 'Chat unavailable' : 'Send a message…'}
            aria-label="Chat message"
            disabled={disabled || sending}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm chat-form__send"
            disabled={disabled || sending || text.trim().length === 0}
            aria-label="Send message"
          >
            {sending ? <Spinner size={15} /> : <Send size={15} aria-hidden="true" />}
          </button>
        </form>
        <span className="char-count chat-drawer__count">
          {text.length} / {MAX_CHAT_LENGTH}
        </span>
      </div>
    </aside>
  );
}
