import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Users,
  Play,
  LogOut,
  Send,
  Trophy,
  Clock,
  Check,
  Radio,
} from 'lucide-react';
import { api, connectArena, sendEvent, refreshSession, readSession } from '../lib/api';
import QuizPicker from '../components/QuizPicker';
import { PageHeading } from './Lounge';

export function JoinPage({ user, open }) {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(location.search).get('t');
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api('/rooms/' + encodeURIComponent(code) + (token ? '?t=' + encodeURIComponent(token) : ''), {
      signal: controller.signal,
    })
      .then((d) => setRoom(d.room))
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => controller.abort();
  }, [code, token]);
  const enter = () => navigate('/room/' + code, { state: { token } });
  return (
    <>
      <button className="back-link" onClick={() => navigate('/')}>
        <ArrowLeft size={16} /> Back to overview
      </button>
      <PageHeading title="Join a room" subtitle={'Room code ' + code.toUpperCase()} />
      {error ? (
        <div className="empty-state large">
          <p role="alert">{error}</p>
          <button className="button button-outline" onClick={() => open({ type: 'join' })}>
            Enter another code
          </button>
        </div>
      ) : !room ? (
        <p role="status">Loading room…</p>
      ) : (
        <div className="room-panel join-preview">
          <div className="empty-icon">
            <Users size={24} />
          </div>
          <h2>{room.quiz?.title || 'Quiz room'}</h2>
          <p>Hosted by {room.host?.username || 'a player'}</p>
          <div className="detail-meta">
            <span>
              <Users size={16} /> {room.players.count} / {room.players.max} players
            </span>
            <span>{room.status}</span>
          </div>
          {(room.joinable && (!token || room.inviteStatus === 'valid')) ||
          room.status === 'active' ? (
            <button
              className="button button-primary"
              onClick={() => (user ? enter() : open({ type: 'auth', after: null }))}
            >
              {user
                ? room.status === 'active'
                  ? 'Reconnect to game'
                  : 'Enter lobby'
                : 'Sign in to join'}{' '}
              <ArrowRight size={16} />
            </button>
          ) : (
            <p role="alert">This room or invite is no longer available.</p>
          )}
          {room.status === 'active' && (
            <p className="muted">Only the host and existing players can reconnect.</p>
          )}
          {!user && (room.joinable || room.status === 'active') && (
            <p className="muted">After signing in, return to this room to continue.</p>
          )}
        </div>
      )}
    </>
  );
}
export function RoomPage({ user, open }) {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const socketRef = useRef(null);
  const [room, setRoom] = useState(null);
  const [question, setQuestion] = useState(null);
  const [reveal, setReveal] = useState(null);
  const [result, setResult] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('Connecting');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [invite, setInvite] = useState(location.state?.invite || '');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(false);
  const [clockOffset, setClockOffset] = useState(0);
  const [notice, setNotice] = useState('');
  const currentQuestionId = useRef(null);
  const userId = user?.id;
  const token = location.state?.token;
  useEffect(() => {
    if (!userId) return;
    const socket = connectArena();
    socketRef.current = socket;
    let active = true;
    let retryTimer = null;
    let retryAttempt = 0;
    const call = (event, payload) => sendEvent(socket, event, payload);
    const cancelRetry = () => {
      clearTimeout(retryTimer);
      retryTimer = null;
    };
    const retry = (fn) => {
      if (!active) return;
      cancelRetry();
      retryTimer = setTimeout(
        () => {
          retryTimer = null;
          if (active) fn();
        },
        Math.min(1000 * 2 ** retryAttempt++, 15000),
      );
    };
    const join = async () => {
      if (!active) return;
      setStatus('Joining');
      setError('');
      try {
        await call('room:join', { code, ...(token ? { token } : {}) });
        if (!active) return;
        retryAttempt = 0;
        setStatus('Connected');
        try {
          const history = await call('chat:history', { limit: 50 });
          if (active)
            setMessages((old) => [
              ...new Map([...(history.items || []), ...old].map((m) => [m.id, m])).values(),
            ]);
        } catch {}
      } catch (e) {
        if (active) {
          if (
            ['ACK_TIMEOUT', 'DISCONNECTED', 'RATE_LIMITED', 'SERVER_SHUTTING_DOWN'].includes(e.code)
          ) {
            setStatus('Reconnecting');
            setError(e.message);
            if (socket.connected) retry(join);
          } else {
            setStatus('Join failed');
            setError(e.message);
          }
        }
      }
    };
    const refreshAndConnect = async () => {
      if (!active) return;
      setStatus('Refreshing session');
      try {
        const saved = readSession()?.accessToken;
        const token = saved && saved !== socket.auth?.token ? saved : await refreshSession();
        if (active) {
          socket.auth = { token };
          socket.connect();
        }
      } catch (error) {
        if (active) {
          setStatus('Disconnected');
          setError(error.message);
          if (readSession()?.refreshToken) retry(refreshAndConnect);
        }
      }
    };
    socket.on('connect', () => {
      cancelRetry();
      join();
    });
    socket.on('connect_error', async (e) => {
      if (!active) return;
      if (e.data?.code === 'AUTH_EXPIRED') {
        refreshAndConnect();
      } else {
        setStatus('Reconnecting');
        setError(e.message || 'Cannot connect to the arena.');
      }
    });
    socket.on('disconnect', () => {
      cancelRetry();
      if (active) setStatus('Reconnecting');
    });
    socket.on('room:state', (state) => {
      if (!active) return;
      setRoom(state);
      if (state.serverNow) setClockOffset(new Date(state.serverNow).getTime() - Date.now());
      setNow(Date.now());
      if (state.currentQuestion) {
        const q = state.currentQuestion;
        currentQuestionId.current = q.id;
        setQuestion({ ...q, index: q.index, total: q.total });
        setSelected(
          q.answered || state.you?.answeredCurrent ? (state.you?.selectedIndex ?? -1) : null,
        );
        setReveal(
          q.closed
            ? { index: q.index, correctIndex: q.correctIndex, correctOption: q.correctOption }
            : null,
        );
        setDeadline(
          q.closed
            ? null
            : Date.now() + Math.max(0, new Date(q.endsAt) - new Date(state.serverNow)),
        );
      } else {
        currentQuestionId.current = null;
        setQuestion(null);
        setReveal(null);
        setSelected(null);
        setDeadline(null);
      }
      if (state.status === 'finished')
        api('/rooms/' + code + '/results')
          .then((d) => {
            if (active) setResult(d.results);
          })
          .catch(() => {});
    });
    socket.on('room:updated', (data) => {
      if (!active) return;
      if (data.serverNow) setClockOffset(new Date(data.serverNow).getTime() - Date.now());
      setRoom((old) => ({ ...old, ...data, you: old?.you }));
    });
    socket.on('room:time_warning', (data) => {
      if (active) {
        setClockOffset(new Date(data.serverNow).getTime() - Date.now());
        setNow(Date.now());
      }
    });
    socket.on('room:extended', (data) => {
      if (active) {
        setNotice('Room extended by ' + data.addedMinutes + ' minutes.');
        setTimeout(() => setNotice(''), 4000);
      }
    });
    socket.on('host:changed', () => {
      if (active) call('room:join', { code, ...(token ? { token } : {}) }).catch(() => {});
    });
    socket.on('game:started', () => {
      if (active) {
        setReveal(null);
        setResult(null);
        setRoom((old) => ({ ...old, status: 'active' }));
      }
    });
    socket.on('question:start', (data) => {
      if (!active) return;
      currentQuestionId.current = data.question.id;
      setQuestion({ ...data.question, index: data.index, total: data.total });
      setReveal(null);
      setSelected(null);
      setDeadline(Date.now() + Math.max(0, new Date(data.endsAt) - new Date(data.serverNow)));
      setNow(Date.now());
    });
    socket.on('question:end', (data) => {
      if (active) {
        setReveal(data);
        setDeadline(null);
        setRoom((old) => ({ ...old, leaderboard: data.leaderboard }));
      }
    });
    socket.on('game:finished', (data) => {
      if (active) {
        setResult(data);
        setQuestion(null);
        setRoom((old) => ({ ...old, status: 'finished' }));
      }
    });
    socket.on('room:reopened', (data) => {
      if (active) {
        currentQuestionId.current = null;
        setResult(null);
        setQuestion(null);
        setReveal(null);
        setSelected(null);
        setDeadline(null);
        setRoom((old) => ({
          ...old,
          status: 'lobby',
          quizTitle: data.quizTitle,
          quizId: data.quizId,
        }));
      }
    });
    socket.on('room:closed', () => {
      if (active) {
        setError('This room has been closed.');
        setStatus('Closed');
        setRoom((old) => ({ ...old, status: 'cancelled' }));
      }
    });
    socket.on('chat:message', (m) => {
      if (active) setMessages((old) => (old.some((x) => x.id === m.id) ? old : [...old, m]));
    });
    socket.connect();
    return () => {
      active = false;
      cancelRetry();
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code, userId, token]);
  useEffect(() => {
    if (!deadline && !room?.roomExpiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), deadline ? 250 : 1000);
    return () => clearInterval(timer);
  }, [deadline, room?.roomExpiresAt]);
  async function action(event, payload = {}) {
    setError('');
    setBusy(true);
    try {
      return await sendEvent(socketRef.current, event, payload);
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function leave() {
    if (
      room?.you?.isHost &&
      room.status === 'lobby' &&
      !window.confirm('Leave this lobby? Host control may transfer to another player.')
    )
      return;
    if (socketRef.current?.connected) await action('room:leave');
    navigate('/');
  }
  async function copy() {
    try {
      const link = invite || (await api('/rooms/' + code + '/invite')).invite.link;
      setInvite(link);
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copy is unavailable. Share room code ' + code + ' instead.');
    }
  }
  async function renewInvite() {
    if (!window.confirm('Renew the invite link? The previous link will stop working.')) return;
    setBusy(true);
    setError('');
    try {
      setInvite(
        (await api('/rooms/' + code + '/invite', { method: 'POST', body: {} })).invite.link,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function stopRoom() {
    if (!window.confirm('Close this room permanently? Its chat and answers will be removed.'))
      return;
    const stopped = await action('room:stop');
    if (stopped) navigate('/');
  }
  async function answer(i) {
    const id = question.id;
    const ack = await action('answer:submit', { questionId: id, selectedIndex: i });
    if (ack?.accepted && currentQuestionId.current === id) setSelected(i);
  }
  async function chat(e) {
    e.preventDefault();
    if (!message.trim()) return;
    const ack = await action('chat:send', { text: message.trim() });
    if (ack) setMessage('');
  }
  if (!user)
    return (
      <>
        <PageHeading title="Live room" subtitle="Sign in to enter this room." />
        <div className="empty-state large">
          <button className="button button-primary" onClick={() => open({ type: 'auth' })}>
            Sign in
          </button>
        </div>
      </>
    );
  const host = room?.you?.isHost || room?.hostId === userId;
  const seconds = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  const roomSeconds = room?.roomExpiresAt
    ? Math.max(0, Math.ceil((new Date(room.roomExpiresAt).getTime() - (now + clockOffset)) / 1000))
    : null;
  return (
    <>
      <div className="room-top">
        <button className="back-link" onClick={leave}>
          <LogOut size={16} /> Leave room
        </button>
        <span className="connection">
          <Radio size={15} /> {status}
        </span>
      </div>
      <PageHeading title={room?.quizTitle || 'Live room'} subtitle={'Room ' + code.toUpperCase()} />
      {room?.quizId && (
        <Link
          className="text-link room-quiz-link"
          to={'/quiz/' + room.quizId}
          target="_blank"
          rel="noreferrer"
        >
          Open quiz page
        </Link>
      )}
      {roomSeconds !== null && (
        <p className="room-countdown">
          <Clock size={15} /> Room time left {Math.floor(roomSeconds / 60)}:
          {String(roomSeconds % 60).padStart(2, '0')}
        </p>
      )}
      {host && roomSeconds !== null && roomSeconds <= 180 && room?.status !== 'cancelled' && (
        <div className="room-warning" role="alert">
          <div>
            <strong>
              {roomSeconds === 0 ? 'Room time has ended' : 'Room ends in under 3 minutes'}
            </strong>
            <p>Extend the room by 30 minutes to keep playing.</p>
          </div>
          <button
            className="button button-primary"
            disabled={busy || status !== 'Connected'}
            onClick={() => action('room:extend', { addMinutes: 30 })}
          >
            Extend 30 minutes
          </button>
        </div>
      )}
      {notice && (
        <p className="room-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!room ? (
        <div className="empty-state large" role="status">
          {status === 'Join failed' ? 'Could not join this room.' : 'Connecting to room…'}
          {status === 'Join failed' && (
            <button className="button button-outline" onClick={() => navigate('/')}>
              Back to overview
            </button>
          )}
        </div>
      ) : (
        <div className="room-layout">
          <div className="room-panel">
            {room.status === 'lobby' && (
              <>
                <h2>Lobby</h2>
                <p className="muted">Share this code with your players.</p>
                <div className="room-code">
                  <strong>{code.toUpperCase()}</strong>
                  <button className="button button-outline" onClick={copy}>
                    {copied ? <Check size={16} /> : <Copy size={16} />}{' '}
                    {copied ? 'Copied' : 'Copy invite'}
                  </button>
                </div>
                <h3 className="subheading">
                  <Users size={19} /> Players ({room.players?.length || 0} /{' '}
                  {room.settings?.maxPlayers})
                </h3>
                <div className="player-list">
                  {room.players?.length ? (
                    room.players.map((p) => (
                      <div key={p.userId}>
                        <span className="mini-avatar">{p.username[0].toUpperCase()}</span>
                        <strong>{p.username}</strong>
                        <span>{p.connected ? 'Connected' : 'Away'}</span>
                      </div>
                    ))
                  ) : (
                    <p className="muted">Waiting for players to join.</p>
                  )}
                </div>
                {host && (
                  <div className="dialog-actions">
                    <button
                      className="button button-primary"
                      disabled={busy || !room.players?.length || status !== 'Connected'}
                      onClick={() => action('game:start')}
                    >
                      <Play size={16} /> Start game
                    </button>
                    <button
                      className="button button-outline"
                      disabled={busy}
                      onClick={() => action('host:play', { playing: !room.you?.isPlaying })}
                    >
                      {room.you?.isPlaying ? 'Observe only' : 'Play alongside'}
                    </button>
                  </div>
                )}
              </>
            )}
            {room.status === 'active' &&
              (question ? (
                <>
                  <div className="question-status">
                    <span>
                      Question {question.index + 1} of {question.total}
                    </span>
                    <span>
                      <Clock size={16} /> {seconds}s
                    </span>
                  </div>
                  <div className="timer-track">
                    <div
                      style={{
                        width: Math.min(100, (seconds / (question.timeLimitSec || 20)) * 100) + '%',
                      }}
                    />
                  </div>
                  <h2 className="question-title">{question.text}</h2>
                  <div className="answer-list">
                    {question.options.map((o, i) => (
                      <button
                        key={i}
                        className={`answer-option ${reveal?.correctIndex === i ? 'correct' : ''} ${selected === i ? 'chosen' : ''}`}
                        disabled={
                          busy ||
                          !!reveal ||
                          selected !== null ||
                          !room.you?.isPlaying ||
                          seconds === 0
                        }
                        onClick={() => answer(i)}
                      >
                        <span>{String.fromCharCode(65 + i)}</span>
                        {o}
                      </button>
                    ))}
                  </div>
                  {reveal ? (
                    <p className="muted">Correct answer: {reveal.correctOption}</p>
                  ) : selected !== null ? (
                    <p className="muted">Answer submitted. Waiting for the round to end.</p>
                  ) : !room.you?.isPlaying ? (
                    <p className="muted">You are observing this game.</p>
                  ) : null}
                </>
              ) : (
                <p className="muted">Waiting for the next question…</p>
              ))}
            {room.status === 'finished' && (
              <>
                <div className="empty-icon">
                  <Trophy size={24} />
                </div>
                <h2>Game results</h2>
                <p className="muted">Final standings</p>
              </>
            )}
            {room.status === 'cancelled' && <p>This room has closed.</p>}
            {(result?.leaderboard || (room.status === 'finished' && room.leaderboard)) && (
              <div className="leaderboard">
                {(result?.leaderboard || room.leaderboard).map((p) => (
                  <div key={p.userId}>
                    <b>#{p.rank}</b>
                    <span>{p.username}</span>
                    <strong>{p.score.toLocaleString()} pts</strong>
                  </div>
                ))}
              </div>
            )}
            {room.status === 'finished' && (
              <div className="dialog-actions">
                <button
                  className="button button-outline"
                  onClick={() => navigate('/results/' + code)}
                >
                  Review answers
                </button>
                {host && (
                  <button
                    className="button button-primary"
                    disabled={busy || roomSeconds === 0}
                    onClick={() => setPicker(true)}
                  >
                    Choose next quiz
                  </button>
                )}
              </div>
            )}
            {room.status === 'expired' && (
              <p className="muted">This room has reached its time limit.</p>
            )}
            {host && room.status !== 'cancelled' && (
              <details className="host-controls">
                <summary>Host controls</summary>
                <div className="host-control-actions">
                  {room.status === 'lobby' && (
                    <button className="button button-outline" disabled={busy} onClick={renewInvite}>
                      Renew invite link
                    </button>
                  )}
                  {room.canExtend && (
                    <button
                      className="button button-outline"
                      disabled={busy}
                      onClick={() => action('room:extend', { addMinutes: 30 })}
                    >
                      Extend 30 minutes
                    </button>
                  )}
                  {(room.status === 'lobby' || room.status === 'active' || room.persistent) && (
                    <button
                      className="button button-outline danger-action"
                      disabled={busy}
                      onClick={stopRoom}
                    >
                      Close room
                    </button>
                  )}
                </div>
              </details>
            )}
          </div>
          <aside className="room-panel chat-panel">
            <h2>Room chat</h2>
            <div className="chat-messages">
              {!messages.length && <p className="muted">No messages yet. Say hello to the room.</p>}
              {messages.map((m) => (
                <div className="chat-message" key={m.id}>
                  <strong>
                    {m.username}
                    {m.isHost ? ' · Host' : ''}
                  </strong>
                  <p>{m.text}</p>
                </div>
              ))}
            </div>
            <form className="chat-form" onSubmit={chat}>
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a message"
                aria-label="Chat message"
                maxLength={500}
              />
              <button
                className="button button-primary"
                disabled={!message.trim() || busy}
                aria-label="Send message"
              >
                <Send size={16} />
              </button>
            </form>
          </aside>
        </div>
      )}
      {picker && (
        <QuizPicker
          close={() => setPicker(false)}
          currentQuizId={room?.quizId}
          busy={busy}
          actionError={error}
          onChoose={async (quizId) => Boolean(await action('room:reopen', { quizId }))}
        />
      )}
    </>
  );
}

export function ReviewPage() {
  const { code } = useParams();
  const location = useLocation();
  const roundId = new URLSearchParams(location.search).get('round');
  const base = '/rooms/' + code + (roundId ? '/rounds/' + roundId : '');
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { results } = await api(base + '/results');
        let review,
          hostReview = false;
        try {
          review = (await api(base + '/answers/me')).review;
        } catch {
          review = (await api(base + '/answers')).answers;
          hostReview = true;
        }
        if (active) setData({ results, review, hostReview });
      } catch (e) {
        if (active) setError(e.message);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [base]);
  return (
    <>
      <button className="back-link" onClick={() => navigate('/history')}>
        <ArrowLeft size={16} /> Game history
      </button>
      <PageHeading title="Game review" subtitle={'Room ' + code.toUpperCase()} />
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p role="status">Loading review…</p>
      ) : (
        <>
          <div className="room-panel">
            <h2>{data.results.quizTitle}</h2>
            <p className="muted">
              {data.hostReview
                ? 'Host review'
                : `Rank ${data.review.rank} · ${data.review.score.toLocaleString()} points`}
            </p>
            <div className="leaderboard">
              {data.results.leaderboard.map((p) => (
                <div key={p.userId}>
                  <b>#{p.rank}</b>
                  <span>{p.username}</span>
                  <strong>{p.score.toLocaleString()} pts</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="review-questions">
            {data.review.questions.map((q) => (
              <section className="room-panel" key={q.questionId}>
                <p className="muted">Question {q.index + 1}</p>
                <h3 className="question-title">{q.text}</h3>
                <p className="review-correct">Correct answer: {q.options[q.correctIndex]}</p>
                {data.hostReview ? (
                  q.answers.map((a) => (
                    <p className="muted" key={a.userId}>
                      {a.username}: {q.options[a.selectedIndex] ?? 'No answer'} · {a.pointsAwarded}{' '}
                      pts
                    </p>
                  ))
                ) : (
                  <p className="muted">
                    Your answer:{' '}
                    {q.selectedIndex === null ? 'No answer' : q.options[q.selectedIndex]} ·{' '}
                    {q.pointsAwarded} pts
                  </p>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
