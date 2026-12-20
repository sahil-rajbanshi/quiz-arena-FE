import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Hash } from 'lucide-react';
import { normalizeRoomCode, ROOM_CODE_PATTERN } from '../../lib/validation';

interface JoinCodeFormProps {
  className?: string;
  compact?: boolean;
}

/** Room code entry that routes to /join/:code (case-insensitive). */
export function JoinCodeForm({ className = '', compact = false }: JoinCodeFormProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const inputId = useId();
  const errorId = `${inputId}-error`;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeRoomCode(code);
    if (!ROOM_CODE_PATTERN.test(normalized)) {
      setError('Room codes are exactly 6 letters or numbers.');
      return;
    }
    setError(null);
    navigate(`/join/${normalized}`);
  };

  return (
    <form className={`join-code ${compact ? 'join-code--compact' : ''} ${className}`.trim()} onSubmit={handleSubmit} noValidate>
      <label htmlFor={inputId} className="join-code__label">
        <Hash size={14} aria-hidden="true" />
        Have a room code?
      </label>
      <div className="join-code__row">
        <input
          id={inputId}
          className={`input join-code__input${error ? ' has-error' : ''}`}
          placeholder="K7M2QX"
          value={code}
          onChange={(event) => {
            setCode(
              event.target.value
                .replace(/[^A-Za-z0-9]/g, '')
                .toUpperCase()
                .slice(0, 6),
            );
            if (error) setError(null);
          }}
          maxLength={6}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
        />
        <button type="submit" className="btn btn-accent">
          Join game
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      {error ? (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      ) : (
        !compact && (
          <p className="hint">Enter the 6-character code from your host, or open their invite link.</p>
        )
      )}
    </form>
  );
}
