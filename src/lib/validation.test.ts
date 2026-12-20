import { describe, expect, it } from 'vitest';
import {
  EMAIL_PATTERN,
  ROOM_CODE_PATTERN,
  USERNAME_PATTERN,
  hasErrors,
  normalizeRoomCode,
  safeNextPath,
  validateEmail,
  validateLogin,
  validatePassword,
  validateProfileUpdate,
  validateRegister,
  validateUsername,
} from './validation';

describe('validateUsername', () => {
  it('accepts 3–24 letters, numbers and underscores', () => {
    expect(validateUsername('abc')).toBeUndefined();
    expect(validateUsername('Quiz_Master_24')).toBeUndefined();
    expect(validateUsername('  padded  ')).toBeUndefined();
    expect(USERNAME_PATTERN.test('Ada_99')).toBe(true);
  });

  it('rejects missing, short, long and invalid usernames', () => {
    expect(validateUsername('')).toMatch(/required/i);
    expect(validateUsername('   ')).toMatch(/required/i);
    expect(validateUsername('ab')).toMatch(/at least 3/);
    expect(validateUsername('a'.repeat(25))).toMatch(/at most 24/);
    expect(validateUsername('bad name')).toMatch(/letters, numbers and underscores/);
    expect(validateUsername('emoji😀')).toMatch(/letters, numbers and underscores/);
  });
});

describe('validateEmail and validatePassword', () => {
  it('validates emails', () => {
    expect(validateEmail('host@example.com')).toBeUndefined();
    expect(validateEmail('')).toMatch(/required/i);
    expect(validateEmail('nope')).toMatch(/valid email/i);
    expect(validateEmail('a@b')).toMatch(/valid email/i);
    expect(EMAIL_PATTERN.test('a@b.co')).toBe(true);
  });

  it('validates passwords', () => {
    expect(validatePassword('password1')).toBeUndefined();
    expect(validatePassword('')).toMatch(/required/i);
    expect(validatePassword('short')).toMatch(/at least 8/);
    expect(validatePassword('x'.repeat(129))).toMatch(/at most 128/);
  });
});

describe('validateRegister and validateLogin', () => {
  it('collects all register errors at once', () => {
    const errors = validateRegister({ username: 'a', email: 'bad', password: '123' });
    expect(Object.keys(errors).sort()).toEqual(['email', 'password', 'username']);
    expect(hasErrors(errors)).toBe(true);
    expect(validateRegister({ username: 'player_1', email: 'p@example.com', password: 'secret12' })).toEqual({});
  });

  it('requires only a present password on login (no length minimum)', () => {
    expect(validateLogin({ email: 'p@example.com', password: 'x' })).toEqual({});
    const errors = validateLogin({ email: 'bad', password: '' });
    expect(errors.email).toBeDefined();
    expect(errors.password).toMatch(/required/i);
    expect(hasErrors(errors)).toBe(true);
    expect(hasErrors({})).toBe(false);
  });
});

describe('validateProfileUpdate', () => {
  it('allows empty avatar URL (clears the avatar)', () => {
    expect(validateProfileUpdate({ username: 'valid_name', avatarUrl: '' })).toEqual({});
    expect(validateProfileUpdate({ username: 'valid_name', avatarUrl: '   ' })).toEqual({});
  });

  it('accepts http and https URLs', () => {
    expect(
      validateProfileUpdate({ username: 'valid_name', avatarUrl: 'https://example.com/a.png' }),
    ).toEqual({});
    expect(
      validateProfileUpdate({ username: 'valid_name', avatarUrl: 'http://example.com/a.png' }),
    ).toEqual({});
  });

  it('rejects other schemes, invalid URLs and overly long URLs', () => {
    expect(
      validateProfileUpdate({ username: 'valid_name', avatarUrl: 'ftp://example.com/a.png' })
        .avatarUrl,
    ).toMatch(/http/);
    expect(
      validateProfileUpdate({ username: 'valid_name', avatarUrl: 'javascript:alert(1)' }).avatarUrl,
    ).toMatch(/http/);
    expect(
      validateProfileUpdate({ username: 'valid_name', avatarUrl: 'not a url' }).avatarUrl,
    ).toMatch(/valid URL/);
    expect(
      validateProfileUpdate({
        username: 'valid_name',
        avatarUrl: `https://example.com/${'a'.repeat(500)}.png`,
      }).avatarUrl,
    ).toMatch(/at most 500/);
  });
});

describe('room codes and redirects', () => {
  it('normalizes room codes and matches the backend pattern', () => {
    expect(normalizeRoomCode(' k7m2qx ')).toBe('K7M2QX');
    expect(ROOM_CODE_PATTERN.test(normalizeRoomCode('k7m2qx'))).toBe(true);
    expect(ROOM_CODE_PATTERN.test('ABC12')).toBe(false);
    expect(ROOM_CODE_PATTERN.test('ABC12!')).toBe(false);
  });

  it('only permits internal redirect paths', () => {
    expect(safeNextPath('/rooms/ABC123?x=1')).toBe('/rooms/ABC123?x=1');
    expect(safeNextPath('/quizzes')).toBe('/quizzes');
    expect(safeNextPath('https://evil.example', '/fallback')).toBe('/fallback');
    expect(safeNextPath('//evil.example', '/fallback')).toBe('/fallback');
    expect(safeNextPath('/\\evil.example', '/fallback')).toBe('/fallback');
    expect(safeNextPath('rooms/ABC', '/fallback')).toBe('/fallback');
    expect(safeNextPath(null)).toBe('/');
    expect(safeNextPath(undefined, '/login')).toBe('/login');
  });
});
