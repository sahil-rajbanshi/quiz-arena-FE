import { useState, type FormEvent } from 'react';
import { Clock3, Plus } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { formatDuration } from '../../lib/format';

const EXTEND_PRESETS = [
  { minutes: 15, label: '+15 min' },
  { minutes: 30, label: '+30 min' },
  { minutes: 60, label: '+1 hour' },
  { minutes: 180, label: '+3 hours' },
];

interface RoomTimeChipProps {
  persistent: boolean;
  roomExpiresAt: string | null;
  clockOffsetMs: number;
  canExtend: boolean;
  onExtendClick: () => void;
}

export function RoomTimeChip({
  persistent,
  roomExpiresAt,
  clockOffsetMs,
  canExtend,
  onExtendClick,
}: RoomTimeChipProps) {
  const targetMs = roomExpiresAt ? Date.parse(roomExpiresAt) : null;
  const remainingMs = useCountdown(targetMs, clockOffsetMs);

  if (!persistent && !roomExpiresAt) return null;

  const expired = targetMs !== null && remainingMs <= 0;
  const low = targetMs !== null && !expired && remainingMs <= 5 * 60 * 1000;
  const label = targetMs === null ? 'No time limit' : expired ? 'Time up' : formatDuration(remainingMs / 1000);

  return (
    <span className={`room__time-chip${expired ? ' is-expired' : low ? ' is-low' : ''}`}>
      <Clock3 size={13} aria-hidden="true" />
      <span>{label}</span>
      {canExtend && (
        <button
          type="button"
          className="btn btn-ghost btn-sm room__time-extend"
          onClick={onExtendClick}
          aria-label="Add room time"
        >
          <Plus size={13} aria-hidden="true" />
          Time
        </button>
      )}
    </span>
  );
}

interface ExtendRoomModalProps {
  open: boolean;
  expired: boolean;
  onClose: () => void;
  onExtend: (addMinutes: number) => Promise<string | null>;
}

export function ExtendRoomModal({ open, expired, onClose, onExtend }: ExtendRoomModalProps) {
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (addMinutes: number) => {
    if (busy) return;
    if (!Number.isInteger(addMinutes) || addMinutes < 1 || addMinutes > 10080) {
      setError('Enter a whole number of minutes between 1 and 10,080 (7 days).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const failure = await onExtend(addMinutes);
      if (failure) {
        setError(failure);
      } else {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(minutes);
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      dismissible={!busy}
      title={expired ? 'Extend room time to reopen' : 'Increase room time limit'}
      description={
        expired
          ? 'Time is added starting from now so players can keep using this room.'
          : 'Extra time is added on top of the current room deadline.'
      }
      size="sm"
    >
      <form className="form" onSubmit={handleFormSubmit} noValidate>
        {error && <Alert tone="error" title={error} />}

        <div className="chip-row">
          {EXTEND_PRESETS.map((preset) => (
            <button
              key={preset.minutes}
              type="button"
              className="chip"
              onClick={() => void submit(preset.minutes)}
              disabled={busy}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="field">
          <label className="label" htmlFor="extend-room-minutes">
            Custom minutes
          </label>
          <input
            id="extend-room-minutes"
            className="input"
            type="number"
            min={1}
            max={10080}
            step={1}
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
            disabled={busy}
          />
          <p className="hint">Between 1 and 10,080 minutes (7 days).</p>
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner size={16} /> : <Plus size={16} aria-hidden="true" />}
            {busy ? 'Updating…' : `Add ${Number.isFinite(minutes) ? minutes : 0} min`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
