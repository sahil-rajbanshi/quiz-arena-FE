/** Base URL of the Quiz Arena backend (REST + Socket.io share one origin). */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000').replace(
  /\/+$/,
  '',
);

export const API_V1 = `${API_BASE_URL}/api/v1`;
