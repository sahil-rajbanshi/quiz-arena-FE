import type {
  AllAnswers,
  AuthResponse,
  ChatHistoryResponse,
  CreatedRoom,
  CreateRoomInput,
  ExtendRoomResponse,
  GameHistoryItem,
  GameResults,
  HealthResponse,
  HostInvite,
  LoginInput,
  ListQuizzesQuery,
  MyReview,
  Paginated,
  PrivateUser,
  PublicUser,
  Quiz,
  QuizInput,
  QuizSummary,
  QuizUpdateInput,
  RegisterInput,
  RenewedInvite,
  RoomPreview,
  TokenResponse,
  UpdateMeInput,
} from '../types/api';
import { API_BASE_URL } from '../lib/config';
import { apiRequest } from '../lib/http';

const enc = encodeURIComponent;

export const authApi = {
  register: (input: RegisterInput) =>
    apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: input, auth: 'none' }),

  login: (input: LoginInput) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: input, auth: 'none' }),

  refresh: (refreshToken: string) =>
    apiRequest<TokenResponse>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
      auth: 'none',
    }),

  logout: (refreshToken: string) =>
    apiRequest<void>('/auth/logout', { method: 'POST', body: { refreshToken }, auth: 'none' }),
};

export const usersApi = {
  me: () => apiRequest<{ user: PrivateUser }>('/users/me', { auth: 'required' }),

  updateMe: (input: UpdateMeInput) =>
    apiRequest<{ user: PrivateUser }>('/users/me', { method: 'PATCH', body: input, auth: 'required' }),

  getPublic: (id: string, signal?: AbortSignal) =>
    apiRequest<{ user: PublicUser }>(`/users/${enc(id)}`, { auth: 'none', signal }),

  myGames: (query: { page?: number; limit?: number } = {}, signal?: AbortSignal) =>
    apiRequest<Paginated<GameHistoryItem>>('/users/me/games', {
      query,
      auth: 'required',
      signal,
    }),
};

export const quizzesApi = {
  list: (query: ListQuizzesQuery = {}, signal?: AbortSignal) =>
    apiRequest<Paginated<QuizSummary>>('/quizzes', { query: { ...query }, signal }),

  mine: (query: { page?: number; limit?: number } = {}, signal?: AbortSignal) =>
    apiRequest<Paginated<Quiz>>('/quizzes/mine', {
      query: { ...query },
      auth: 'required',
      signal,
    }),

  get: (id: string, signal?: AbortSignal) =>
    apiRequest<{ quiz: Quiz }>(`/quizzes/${enc(id)}`, { auth: 'optional', signal }),

  create: (input: QuizInput) =>
    apiRequest<{ quiz: Quiz }>('/quizzes', { method: 'POST', body: input, auth: 'required' }),

  update: (id: string, input: QuizUpdateInput) =>
    apiRequest<{ quiz: Quiz }>(`/quizzes/${enc(id)}`, {
      method: 'PATCH',
      body: input,
      auth: 'required',
    }),

  remove: (id: string) =>
    apiRequest<void>(`/quizzes/${enc(id)}`, { method: 'DELETE', auth: 'required' }),
};

export const roomsApi = {
  create: (input: CreateRoomInput) =>
    apiRequest<CreatedRoom>('/rooms', { method: 'POST', body: input, auth: 'required' }),

  preview: (code: string, token?: string, signal?: AbortSignal) =>
    apiRequest<{ room: RoomPreview }>(`/rooms/${enc(code)}`, {
      query: { t: token },
      auth: 'none',
      signal,
    }),

  getInvite: (code: string, signal?: AbortSignal) =>
    apiRequest<{ invite: HostInvite }>(`/rooms/${enc(code)}/invite`, {
      auth: 'required',
      signal,
    }),

  renewInvite: (code: string) =>
    apiRequest<{ invite: RenewedInvite }>(`/rooms/${enc(code)}/invite`, {
      method: 'POST',
      auth: 'required',
    }),

  cancel: (code: string) =>
    apiRequest<void>(`/rooms/${enc(code)}`, { method: 'DELETE', auth: 'required' }),

  extend: (code: string, addMinutes: number) =>
    apiRequest<ExtendRoomResponse>(`/rooms/${enc(code)}/extend`, {
      method: 'POST',
      body: { addMinutes },
      auth: 'required',
    }),

  reopen: (code: string, quizId?: string) =>
    apiRequest<{ room: import('../types/socket').RoomUpdatedEvent }>(`/rooms/${enc(code)}/reopen`, {
      method: 'POST',
      body: quizId ? { quizId } : {},
      auth: 'required',
    }),

  messages: (code: string, query: { limit?: number; before?: string } = {}, signal?: AbortSignal) =>
    apiRequest<ChatHistoryResponse>(`/rooms/${enc(code)}/messages`, {
      query,
      auth: 'required',
      signal,
    }),

  results: (code: string, signal?: AbortSignal) =>
    apiRequest<{ results: GameResults }>(`/rooms/${enc(code)}/results`, {
      auth: 'required',
      signal,
    }),

  myAnswers: (code: string, signal?: AbortSignal) =>
    apiRequest<{ review: MyReview }>(`/rooms/${enc(code)}/answers/me`, {
      auth: 'required',
      signal,
    }),

  allAnswers: (code: string, signal?: AbortSignal) =>
    apiRequest<{ answers: AllAnswers }>(`/rooms/${enc(code)}/answers`, {
      auth: 'required',
      signal,
    }),
};

export const healthApi = {
  get: (signal?: AbortSignal) =>
    apiRequest<HealthResponse>(`${API_BASE_URL}/health`, { auth: 'none', signal }),
};
