import { describe, expect, it } from 'vitest';
import type { LeaderboardEntry } from '../../types/api';
import type {
  GameFinishedEvent,
  PlayerState,
  QuestionEndEvent,
  QuestionStartEvent,
  RoomStateEvent,
  RoomUpdatedEvent,
} from '../../types/socket';
import {
  createInitialRoomState,
  leaderboardFromPlayers,
  roomReducer,
  winnersFromLeaderboard,
  type RoomAction,
  type RoomGameState,
} from './roomReducer';

const NOW = Date.parse('2026-03-01T12:00:00.000Z');
const iso = (offsetMs = 0) => new Date(NOW + offsetMs).toISOString();

const players: PlayerState[] = [
  {
    userId: 'u2',
    username: 'Bea',
    score: 0,
    connected: true,
    joinedAt: iso(-1000),
  },
  {
    userId: 'u1',
    username: 'Ada',
    score: 0,
    connected: true,
    joinedAt: iso(-5000),
  },
  {
    userId: 'u3',
    username: 'Cy',
    score: 0,
    connected: false,
    joinedAt: iso(-3000),
  },
];

function stateEvent(overrides: Partial<RoomStateEvent> = {}): RoomStateEvent {
  return {
    code: 'ABC123',
    status: 'lobby',
    quizTitle: 'Space Trivia',
    hostId: 'u1',
    settings: { maxPlayers: 8, interludeSec: 5 },
    players,
    leaderboard: [],
    you: { id: 'u1', username: 'Ada', score: 0, isHost: true, answeredCurrent: false },
    currentQuestion: null,
    startedAt: null,
    finishedAt: null,
    serverNow: iso(),
    ...overrides,
  };
}

function questionStart(overrides: Partial<QuestionStartEvent> = {}): QuestionStartEvent {
  return {
    index: 0,
    total: 2,
    question: {
      id: 'q1',
      text: 'Which planet has the most moons?',
      options: ['Earth', 'Saturn', 'Mars', 'Venus'],
      timeLimitSec: 20,
      points: 1000,
    },
    startedAt: iso(1000),
    endsAt: iso(21_000),
    serverNow: iso(1000),
    ...overrides,
  };
}

function run(state: RoomGameState, ...actions: RoomAction[]): RoomGameState {
  return actions.reduce(roomReducer, state);
}

function inActiveQuestion(): RoomGameState {
  return run(
    createInitialRoomState('ABC123'),
    { type: 'ROOM_STATE', payload: stateEvent(), receivedAt: NOW - 50 },
    { type: 'GAME_STARTED', payload: { code: 'ABC123', quizTitle: 'Space Trivia', totalQuestions: 2, startedAt: iso(), serverNow: iso() }, receivedAt: NOW },
    { type: 'QUESTION_START', payload: questionStart(), receivedAt: NOW + 1000 },
  );
}

describe('leaderboard helpers', () => {
  it('sorts by score descending, then earlier join first', () => {
    const board = leaderboardFromPlayers([
      { ...players[0], score: 500 },
      { ...players[1], score: 900 },
      { ...players[2], score: 500 },
    ]);
    expect(board.map((entry) => [entry.rank, entry.userId, entry.score])).toEqual([
      [1, 'u1', 900],
      [2, 'u3', 500],
      [3, 'u2', 500],
    ]);
    expect(board[1].connected).toBe(false);
    expect(board[2].connected).toBe(true);
  });

  it('only returns winners when the top score is above zero, including ties', () => {
    const board: LeaderboardEntry[] = [
      { rank: 1, userId: 'u1', username: 'Ada', score: 800, connected: true },
      { rank: 2, userId: 'u2', username: 'Bea', score: 800, connected: true },
      { rank: 3, userId: 'u3', username: 'Cy', score: 400, connected: true },
    ];
    expect(winnersFromLeaderboard(board).map((entry) => entry.userId)).toEqual(['u1', 'u2']);
    expect(
      winnersFromLeaderboard(board.map((entry) => ({ ...entry, score: 0 }))),
    ).toEqual([]);
    expect(winnersFromLeaderboard([])).toEqual([]);
  });
});

describe('roomReducer — snapshots and reconnects', () => {
  it('starts synced=false with an empty lobby', () => {
    const initial = createInitialRoomState('ABC123');
    expect(initial.synced).toBe(false);
    expect(initial.phase).toBe('lobby');
    expect(initial.code).toBe('ABC123');
  });

  it('syncs a lobby snapshot and derives leaderboard/clock offset', () => {
    const state = roomReducer(createInitialRoomState(), {
      type: 'ROOM_STATE',
      payload: stateEvent({ leaderboard: undefined as unknown as LeaderboardEntry[] }),
      receivedAt: NOW - 120,
    });
    expect(state.synced).toBe(true);
    expect(state.phase).toBe('lobby');
    expect(state.status).toBe('lobby');
    expect(state.clockOffsetMs).toBe(120);
    expect(state.players).toHaveLength(3);
    expect(state.leaderboard.map((entry) => entry.userId)).toEqual(['u1', 'u3', 'u2']);
    expect(state.you.isHost).toBe(true);
  });

  it('hydrates an open question including prior answer state for the same question', () => {
    const answered = run(
      inActiveQuestion(),
      { type: 'ANSWER_ACCEPTED', questionId: 'q1', selectedIndex: 1 },
      { type: 'ANSWER_COUNT', payload: { questionId: 'q1', index: 0, answered: 1, total: 3 } },
    );
    expect(answered.answered).toBe(true);
    expect(answered.selectedIndex).toBe(1);
    expect(answered.you.answeredCurrent).toBe(true);
    expect(answered.answerCount?.answered).toBe(1);

    const resynced = roomReducer(answered, {
      type: 'ROOM_STATE',
      payload: stateEvent({
        status: 'active',
        players: players.map((player) => ({ ...player, score: player.userId === 'u2' ? 420 : 0 })),
        leaderboard: [
          { rank: 1, userId: 'u2', username: 'Bea', score: 420, connected: true },
          { rank: 2, userId: 'u1', username: 'Ada', score: 0, connected: true },
          { rank: 3, userId: 'u3', username: 'Cy', score: 0, connected: false },
        ],
        you: { id: 'u1', username: 'Ada', score: 0, isHost: true, answeredCurrent: true },
        currentQuestion: {
          id: 'q1',
          index: 0,
          total: 2,
          text: 'Which planet has the most moons?',
          options: ['Earth', 'Saturn', 'Mars', 'Venus'],
          timeLimitSec: 20,
          points: 1000,
          startedAt: iso(1000),
          endsAt: iso(21_000),
          closed: false,
          answered: true,
        },
      }),
      receivedAt: NOW + 4000,
    });
    expect(resynced.phase).toBe('question');
    expect(resynced.question?.id).toBe('q1');
    expect(resynced.question?.endsAtMs).toBe(NOW + 21_000);
    expect(resynced.answered).toBe(true);
    expect(resynced.selectedIndex).toBe(1);
    expect(resynced.answerCount?.answered).toBe(1);
    expect(resynced.leaderboard[0]).toMatchObject({ userId: 'u2', score: 420 });
  });

  it('treats a closed currentQuestion as an interlude with an unknown end time', () => {
    const state = roomReducer(inActiveQuestion(), {
      type: 'ROOM_STATE',
      payload: stateEvent({
        status: 'active',
        players: players.map((player) => ({ ...player, score: 100 })),
        currentQuestion: {
          id: 'q1',
          index: 0,
          total: 2,
          text: 'Which planet has the most moons?',
          options: ['Earth', 'Saturn', 'Mars', 'Venus'],
          timeLimitSec: 20,
          points: 1000,
          startedAt: iso(1000),
          endsAt: iso(21_000),
          closed: true,
          answered: true,
        },
      }),
      receivedAt: NOW + 22_000,
    });
    expect(state.phase).toBe('interlude');
    expect(state.question).toBeNull();
    expect(state.lastResult).toBeNull();
    expect(state.lastOptions).toEqual(['Earth', 'Saturn', 'Mars', 'Venus']);
    expect(state.interlude).toEqual({ index: 0, total: 2, endsAtMs: null, isFinal: false });
  });

  it('treats an active game without a current question as waiting for the first question', () => {
    const state = roomReducer(createInitialRoomState('ABC123'), {
      type: 'ROOM_STATE',
      payload: stateEvent({ status: 'active', currentQuestion: null }),
      receivedAt: NOW,
    });
    expect(state.phase).toBe('interlude');
    expect(state.interlude).toEqual({ index: -1, total: 0, endsAtMs: null, isFinal: false });
  });

  it('turns a finished snapshot into the finished phase with winners', () => {
    const leaderboard: LeaderboardEntry[] = [
      { rank: 1, userId: 'u2', username: 'Bea', score: 1500, connected: true },
      { rank: 2, userId: 'u1', username: 'Ada', score: 1200, connected: true },
    ];
    const state = roomReducer(createInitialRoomState('ABC123'), {
      type: 'ROOM_STATE',
      payload: stateEvent({
        status: 'finished',
        players: players.map((player) => ({
          ...player,
          score: leaderboard.find((entry) => entry.userId === player.userId)?.score ?? 0,
        })),
        leaderboard,
        finishedAt: iso(60_000),
      }),
      receivedAt: NOW + 60_000,
    });
    expect(state.phase).toBe('finished');
    expect(state.status).toBe('finished');
    expect(state.finished?.leaderboard).toHaveLength(2);
    expect(state.finished?.winners.map((entry) => entry.userId)).toEqual(['u2']);
    expect(state.finished?.finishedAt).toBe(iso(60_000));
    expect(state.finished?.totalQuestions).toBeNull();
  });

  it('turns a cancelled snapshot into the closed phase', () => {
    const state = roomReducer(inActiveQuestion(), {
      type: 'ROOM_STATE',
      payload: stateEvent({ status: 'cancelled' }),
      receivedAt: NOW,
    });
    expect(state.phase).toBe('closed');
    expect(state.status).toBe('cancelled');
    expect(state.closed).toEqual({ code: 'ABC123', reason: 'cancelled' });
    expect(state.question).toBeNull();
  });

  it('resets back to a fresh unsynced state for the given code', () => {
    const reset = roomReducer(inActiveQuestion(), { type: 'RESET' });
    expect(reset.synced).toBe(false);
    expect(reset.phase).toBe('lobby');
    expect(reset.question).toBeNull();
    expect(reset.players).toEqual([]);
  });
});

describe('roomReducer — live events', () => {
  it('handles ROOM_UPDATED by re-deriving scores, host flag and offset', () => {
    const updated: RoomUpdatedEvent = {
      code: 'ABC123',
      status: 'lobby',
      quizTitle: 'Space Trivia',
      hostId: 'u2',
      settings: { maxPlayers: 8, interludeSec: 5 },
      players: [
        { ...players[0], score: 0 },
        { ...players[1], score: 0 },
        { ...players[2], score: 0 },
      ],
      startedAt: null,
      finishedAt: null,
      serverNow: iso(),
    };
    const state = run(
      createInitialRoomState('ABC123'),
      { type: 'ROOM_STATE', payload: stateEvent(), receivedAt: NOW },
      { type: 'ROOM_UPDATED', payload: updated, receivedAt: NOW - 250 },
    );
    expect(state.hostId).toBe('u2');
    expect(state.you.isHost).toBe(false);
    expect(state.leaderboard.map((entry) => entry.userId)).toEqual(['u1', 'u3', 'u2']);
    expect(state.clockOffsetMs).toBe(250);
  });

  it('handles GAME_STARTED then QUESTION_START with a clean answering state', () => {
    const started = roomReducer(createInitialRoomState('ABC123'), {
      type: 'GAME_STARTED',
      payload: { code: 'ABC123', quizTitle: 'Space Trivia', totalQuestions: 2, startedAt: iso(), serverNow: iso() },
      receivedAt: NOW,
    });
    expect(started.phase).toBe('interlude');
    expect(started.status).toBe('active');
    expect(started.totalQuestions).toBe(2);
    expect(started.interlude).toEqual({ index: -1, total: 2, endsAtMs: null, isFinal: false });
    expect(started.question).toBeNull();

    const asked = roomReducer(started, {
      type: 'QUESTION_START',
      payload: questionStart(),
      receivedAt: NOW + 1000,
    });
    expect(asked.phase).toBe('question');
    expect(asked.question).toMatchObject({
      id: 'q1',
      index: 0,
      total: 2,
      timeLimitSec: 20,
      points: 1000,
      startedAtMs: NOW + 1000,
      endsAtMs: NOW + 21_000,
    });
    expect(asked.answered).toBe(false);
    expect(asked.you.answeredCurrent).toBe(false);
  });

  it('handles HOST_CHANGED', () => {
    const state = run(
      createInitialRoomState('ABC123'),
      { type: 'ROOM_STATE', payload: stateEvent(), receivedAt: NOW },
      { type: 'HOST_CHANGED', payload: { code: 'ABC123', hostId: 'u1', username: 'Ada' } },
    );
    expect(state.hostId).toBe('u1');
    expect(state.you.isHost).toBe(true);
    const demoted = roomReducer(state, {
      type: 'HOST_CHANGED',
      payload: { code: 'ABC123', hostId: 'u2', username: 'Bea' },
    });
    expect(demoted.you.isHost).toBe(false);
    expect(demoted.hostId).toBe('u2');
  });

  it('marks the answer accepted and ignores ANSWER_COUNT for other questions', () => {
    const state = run(
      inActiveQuestion(),
      { type: 'ANSWER_COUNT', payload: { questionId: 'other', index: 0, answered: 2, total: 3 } },
      { type: 'ANSWER_COUNT', payload: { questionId: 'q1', index: 0, answered: 1, total: 3 } },
      { type: 'ANSWER_ACCEPTED', questionId: 'q1', selectedIndex: 1 },
    );
    expect(state.answerCount?.answered).toBe(1);
    expect(state.answered).toBe(true);
    expect(state.selectedIndex).toBe(1);
    expect(state.you.answeredCurrent).toBe(true);

    // A late click on a different question id must not mutate the current question.
    const stale = roomReducer(state, {
      type: 'ANSWER_ACCEPTED',
      questionId: 'q-old',
      selectedIndex: 0,
    });
    expect(stale.selectedIndex).toBe(1);
  });

  it('recovers ALREADY_ANSWERED keeping the selected option when provided', () => {
    const withIndex = roomReducer(inActiveQuestion(), {
      type: 'ANSWER_ALREADY_RECORDED',
      questionId: 'q1',
      selectedIndex: 2,
    });
    expect(withIndex.answered).toBe(true);
    expect(withIndex.selectedIndex).toBe(2);

    const withoutIndex = roomReducer(inActiveQuestion(), {
      type: 'ANSWER_ALREADY_RECORDED',
      questionId: 'q1',
    });
    expect(withoutIndex.answered).toBe(true);
    expect(withoutIndex.selectedIndex).toBeNull();
  });

  it('handles QUESTION_END: updates scores, stores the reveal and schedules the interlude', () => {
    const end: QuestionEndEvent = {
      index: 0,
      total: 2,
      correctIndex: 1,
      correctOption: 'Saturn',
      players: [
        { userId: 'u2', username: 'Bea', score: 950, answered: true, selectedIndex: 1, isCorrect: true, pointsAwarded: 950, responseTimeMs: 1200 },
        { userId: 'u1', username: 'Ada', score: 400, answered: true, selectedIndex: 0, isCorrect: false, pointsAwarded: 0, responseTimeMs: 2200 },
        { userId: 'u3', username: 'Cy', score: 0, answered: false, selectedIndex: null, isCorrect: false, pointsAwarded: 0, responseTimeMs: null },
      ],
      leaderboard: [
        { rank: 1, userId: 'u2', username: 'Bea', score: 950, connected: true },
        { rank: 2, userId: 'u1', username: 'Ada', score: 400, connected: true },
        { rank: 3, userId: 'u3', username: 'Cy', score: 0, connected: false },
      ],
      serverNow: iso(22_000),
    };
    const state = run(
      inActiveQuestion(),
      { type: 'ANSWER_ACCEPTED', questionId: 'q1', selectedIndex: 0 },
      { type: 'QUESTION_END', payload: end, receivedAt: NOW + 22_050 },
    );
    expect(state.phase).toBe('interlude');
    expect(state.status).toBe('active');
    expect(state.question).toBeNull();
    expect(state.answered).toBe(false);
    expect(state.selectedIndex).toBeNull();
    expect(state.lastResult).toEqual(end);
    expect(state.lastOptions).toEqual(['Earth', 'Saturn', 'Mars', 'Venus']);
    expect(state.interlude).toEqual({
      index: 0,
      total: 2,
      endsAtMs: NOW + 22_000 + 5_000,
      isFinal: false,
    });
    expect(state.leaderboard[0]).toMatchObject({ userId: 'u2', score: 950 });
    expect(state.players.find((player) => player.userId === 'u2')?.score).toBe(950);
    expect(state.you.score).toBe(400);
    expect(state.clockOffsetMs).toBe(-50);
  });

  it('marks the last interlude as final', () => {
    const end: QuestionEndEvent = {
      index: 1,
      total: 2,
      correctIndex: 0,
      correctOption: 'Earth',
      players: [],
      leaderboard: [],
      serverNow: iso(40_000),
    };
    const state = roomReducer(inActiveQuestion(), {
      type: 'QUESTION_END',
      payload: end,
      receivedAt: NOW + 40_000,
    });
    expect(state.interlude?.isFinal).toBe(true);
    expect(state.interlude?.index).toBe(1);
  });

  it('handles GAME_FINISHED with leaderboard, merged scores and winners', () => {
    const finished: GameFinishedEvent = {
      code: 'ABC123',
      quizTitle: 'Space Trivia',
      finishedAt: iso(70_000),
      totalQuestions: 2,
      leaderboard: [
        { rank: 1, userId: 'u2', username: 'Bea', score: 1700, connected: true },
        { rank: 2, userId: 'u1', username: 'Ada', score: 1700, connected: true },
        { rank: 3, userId: 'u3', username: 'Cy', score: 0, connected: false },
      ],
      winners: [
        { rank: 1, userId: 'u2', username: 'Bea', score: 1700, connected: true },
        { rank: 2, userId: 'u1', username: 'Ada', score: 1700, connected: true },
      ],
      serverNow: iso(70_100),
    };
    const state = roomReducer(inActiveQuestion(), {
      type: 'GAME_FINISHED',
      payload: finished,
      receivedAt: NOW + 70_000,
    });
    expect(state.phase).toBe('finished');
    expect(state.status).toBe('finished');
    expect(state.finished).toMatchObject({
      code: 'ABC123',
      quizTitle: 'Space Trivia',
      finishedAt: iso(70_000),
      totalQuestions: 2,
    });
    expect(state.finished?.winners).toHaveLength(2);
    expect(state.players.find((player) => player.userId === 'u2')?.score).toBe(1700);
    expect(state.you.score).toBe(1700);
    expect(state.clockOffsetMs).toBe(100);
    expect(state.question).toBeNull();
    expect(state.interlude).toBeNull();
  });

  it('handles ROOM_CLOSED for any reason', () => {
    const state = roomReducer(inActiveQuestion(), {
      type: 'ROOM_CLOSED',
      payload: { code: 'ABC123', reason: 'host_left' },
    });
    expect(state.phase).toBe('closed');
    expect(state.closed).toEqual({ code: 'ABC123', reason: 'host_left' });
    expect(state.question).toBeNull();
    expect(state.answered).toBe(false);
  });

  it('ignores unknown actions', () => {
    const state = inActiveQuestion();
    expect(roomReducer(state, { type: 'NOPE' } as unknown as RoomAction)).toBe(state);
  });
});

describe('roomReducer — host play, expiry, extend, reopen, and chat', () => {
  it('handles ROOM_TIME_EXPIRED and ROOM_EXTENDED (resetting an interrupted active round to lobby)', () => {
    const active = inActiveQuestion();
    const expired = roomReducer(active, {
      type: 'ROOM_TIME_EXPIRED',
      payload: {
        code: 'ABC123',
        roomExpiresAt: iso(10_000),
        expiredAt: iso(10_000),
        previousStatus: 'active',
        canExtend: true,
        serverNow: iso(10_000),
      },
      receivedAt: NOW + 10_000,
    });
    expect(expired.phase).toBe('expired');
    expect(expired.status).toBe('expired');
    expect(expired.question).toBeNull();
    expect(expired.canExtend).toBe(true);

    const extended = roomReducer(expired, {
      type: 'ROOM_EXTENDED',
      payload: {
        code: 'ABC123',
        roomExpiresAt: iso(1_810_000),
        addedMinutes: 30,
        status: 'lobby',
        previousStatus: 'active',
        restoredFromExpiry: true,
        serverNow: iso(12_000),
      },
      receivedAt: NOW + 12_000,
    });
    expect(extended.persistent).toBe(true);
    expect(extended.phase).toBe('lobby');
    expect(extended.status).toBe('lobby');
    expect(extended.roomExpiresAt).toBe(iso(1_810_000));
    expect(extended.roomExpiredAt).toBeNull();
    expect(extended.players.every((p) => p.score === 0)).toBe(true);
    expect(extended.you.score).toBe(0);
  });

  it('restores expired finished room to finished on ROOM_EXTENDED and resets cleanly on ROOM_REOPENED', () => {
    const finished = roomReducer(createInitialRoomState('ABC123'), {
      type: 'ROOM_STATE',
      payload: stateEvent({
        status: 'finished',
        persistent: true,
        players: players.map((p) => ({ ...p, score: 500 })),
        finishedAt: iso(50_000),
      }),
      receivedAt: NOW + 50_000,
    });
    const expired = roomReducer(finished, {
      type: 'ROOM_TIME_EXPIRED',
      payload: {
        code: 'ABC123',
        roomExpiresAt: iso(60_000),
        expiredAt: iso(60_000),
        previousStatus: 'finished',
        canExtend: true,
        serverNow: iso(60_000),
      },
      receivedAt: NOW + 60_000,
    });
    const extended = roomReducer(expired, {
      type: 'ROOM_EXTENDED',
      payload: {
        code: 'ABC123',
        roomExpiresAt: iso(1_860_000),
        addedMinutes: 30,
        status: 'finished',
        previousStatus: 'finished',
        restoredFromExpiry: true,
        serverNow: iso(61_000),
      },
      receivedAt: NOW + 61_000,
    });
    expect(extended.phase).toBe('finished');
    expect(extended.status).toBe('finished');

    const reopened = roomReducer(extended, {
      type: 'ROOM_REOPENED',
      payload: {
        code: 'ABC123',
        status: 'lobby',
        quizId: 'quiz2',
        quizTitle: 'Round Two',
        serverNow: iso(62_000),
      },
      receivedAt: NOW + 62_000,
    });
    expect(reopened.phase).toBe('lobby');
    expect(reopened.status).toBe('lobby');
    expect(reopened.quizTitle).toBe('Round Two');
    expect(reopened.finished).toBeNull();
    expect(reopened.players.every((p) => p.score === 0)).toBe(true);
  });

  it('tracks isPlaying on ROOM_UPDATED when host toggles play mode', () => {
    const start = roomReducer(createInitialRoomState('ABC123'), {
      type: 'ROOM_STATE',
      payload: stateEvent({ players: [], you: { id: 'u1', username: null, score: 0, isHost: true, isPlaying: false, answeredCurrent: false } }),
      receivedAt: NOW,
    });
    expect(start.you.isPlaying).toBe(false);

    const playing = roomReducer(start, {
      type: 'ROOM_UPDATED',
      payload: {
        code: 'ABC123',
        status: 'lobby',
        quizTitle: 'Space Trivia',
        hostId: 'u1',
        settings: { maxPlayers: 8, interludeSec: 5, hostPlays: true },
        players: [{ userId: 'u1', username: 'Ada', score: 0, connected: true, joinedAt: iso() }],
        startedAt: null,
        finishedAt: null,
        serverNow: iso(1000),
      },
      receivedAt: NOW + 1000,
    });
    expect(playing.you.isPlaying).toBe(true);
    expect(playing.you.username).toBe('Ada');

    const watching = roomReducer(playing, {
      type: 'ROOM_UPDATED',
      payload: {
        code: 'ABC123',
        status: 'lobby',
        quizTitle: 'Space Trivia',
        hostId: 'u1',
        settings: { maxPlayers: 8, interludeSec: 5, hostPlays: false },
        players: [],
        startedAt: null,
        finishedAt: null,
        serverNow: iso(2000),
      },
      receivedAt: NOW + 2000,
    });
    expect(watching.you.isPlaying).toBe(false);
    expect(watching.you.score).toBe(0);
  });

  it('appends live chat messages, prepends history, and deduplicates by id', () => {
    const msg = (id: string, text: string) => ({
      id,
      code: 'ABC123',
      senderId: 'u1',
      username: 'Ada',
      isHost: true,
      text,
      createdAt: iso(),
    });

    const withLive = roomReducer(createInitialRoomState('ABC123'), {
      type: 'CHAT_MESSAGE',
      payload: msg('m3', 'three'),
    });
    const withPage1 = roomReducer(withLive, {
      type: 'CHAT_HISTORY_LOADED',
      items: [msg('m2', 'two'), msg('m3', 'three')],
      hasMore: true,
      nextCursor: 'm2',
      prepend: true,
    });
    expect(withPage1.messages.map((m) => m.id)).toEqual(['m2', 'm3']);
    expect(withPage1.chatLoaded).toBe(true);
    expect(withPage1.chatHasMore).toBe(true);

    const withPage2 = roomReducer(withPage1, {
      type: 'CHAT_HISTORY_LOADED',
      items: [msg('m1', 'one')],
      hasMore: false,
      nextCursor: null,
      prepend: true,
    });
    expect(withPage2.messages.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
    expect(withPage2.chatHasMore).toBe(false);
    expect(withPage2.chatNextCursor).toBeNull();
  });
});
