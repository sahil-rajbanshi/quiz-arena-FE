/** Client-side validation that mirrors the backend's strict Zod schemas. */

export type FieldErrors = Record<string, string>;

export const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;
export const ROOM_CODE_PATTERN = /^[A-Za-z0-9]{6}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUsername(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return 'Username is required';
  if (trimmed.length < 3) return 'Username must be at least 3 characters';
  if (trimmed.length > 24) return 'Username must be at most 24 characters';
  if (!USERNAME_PATTERN.test(trimmed)) return 'Use letters, numbers and underscores only';
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return 'Email is required';
  if (trimmed.length > 254) return 'Email must be at most 254 characters';
  if (!EMAIL_PATTERN.test(trimmed)) return 'Enter a valid email address';
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  if (!value) return 'Password is required';
  if (value.length < 8) return 'Password must be at least 8 characters';
  if (value.length > 128) return 'Password must be at most 128 characters';
  return undefined;
}

export function validateRegister(input: {
  username: string;
  email: string;
  password: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const username = validateUsername(input.username);
  const email = validateEmail(input.email);
  const password = validatePassword(input.password);
  if (username) errors.username = username;
  if (email) errors.email = email;
  if (password) errors.password = password;
  return errors;
}

export function validateLogin(input: { email: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  const email = validateEmail(input.email);
  if (email) errors.email = email;
  if (!input.password) errors.password = 'Password is required';
  else if (input.password.length > 128) errors.password = 'Password must be at most 128 characters';
  return errors;
}

export function validateProfileUpdate(input: {
  username: string;
  avatarUrl: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const username = validateUsername(input.username);
  if (username) errors.username = username;
  const avatar = input.avatarUrl.trim();
  if (avatar) {
    if (avatar.length > 500) {
      errors.avatarUrl = 'Avatar URL must be at most 500 characters';
    } else {
      try {
        const parsed = new URL(avatar);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errors.avatarUrl = 'Avatar URL must start with http:// or https://';
        }
      } catch {
        errors.avatarUrl = 'Enter a valid URL';
      }
    }
  }
  return errors;
}

/** Normalize a room code typed by a user (" k7m2qx " -> "K7M2QX"). */
export function normalizeRoomCode(value: string): string {
  return value.trim().toUpperCase();
}

/** Only allow internal redirect targets (blocks //evil.com and absolute URLs). */
export function safeNextPath(value: string | null | undefined, fallback = '/'): string {
  if (!value) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
