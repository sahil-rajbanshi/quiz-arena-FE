import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Rocket } from 'lucide-react';
import { roomsApi } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { describeDetails, describeError } from '../../lib/errors';
import type { CreatedRoom } from '../../types/api';
import { Alert } from '../ui/Alert';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/Spinner';

interface CreateRoomModalProps {
  quiz: { id: string; title: string } | null;
  onClose: () => void;
  onCreated?: (created: CreatedRoom) => void;
}

const TTL_OPTIONS = [
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 60, label: '1 hour' },
  { value: 180, label: '3 hours' },
  { value: 360, label: '6 hours' },
  { value: 1440, label: '24 hours' },
];

const INTERLUDE_OPTIONS = [0, 3, 5, 10, 15, 30];

export function CreateRoomModal({ quiz, onClose, onCreated }: CreateRoomModalProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const [maxPlayers, setMaxPlayers] = useState(20);
  const [inviteTtlMin, setInviteTtlMin] = useState(30);
  const [interludeSec, setInterludeSec] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);

  // Reset the form whenever a different quiz is opened.
  useEffect(() => {
    if (!quiz) return;
    setMaxPlayers(20);
    setInviteTtlMin(30);
    setInterludeSec(5);
    setError(null);
    setDetails([]);
    setSubmitting(false);
  }, [quiz]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!quiz || submitting) return;
    setError(null);
    setDetails([]);

    if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 100) {
      setError('Max players must be a whole number between 1 and 100.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await roomsApi.create({
        quizId: quiz.id,
        maxPlayers,
        inviteTtlMin,
        interludeSec,
      });
      toast.success(`Room ${created.room.code} is open! Share the invite link to gather players.`);
      onClose();
      if (onCreated) onCreated(created);
      else navigate(`/rooms/${created.room.code}`, { state: { createdRoom: created } });
    } catch (err) {
      setError(describeError(err));
      setDetails(describeDetails(err));
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(quiz)}
      onClose={submitting ? () => undefined : onClose}
      dismissible={!submitting}
      title="Host a live room"
      description={
        quiz ? (
          <>
            Quiz: <strong>{quiz.title}</strong>
          </>
        ) : undefined
      }
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        {error && <Alert tone="error" title={error} details={details} />}

        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="room-max-players">
              Max players
            </label>
            <input
              id="room-max-players"
              className="input"
              type="number"
              min={1}
              max={100}
              step={1}
              value={maxPlayers}
              onChange={(event) => setMaxPlayers(Number(event.target.value))}
              disabled={submitting}
              required
            />
            <p className="hint">Between 1 and 100.</p>
          </div>

          <div className="field">
            <label className="label" htmlFor="room-interlude">
              Pause between questions
            </label>
            <select
              id="room-interlude"
              className="select"
              value={interludeSec}
              onChange={(event) => setInterludeSec(Number(event.target.value))}
              disabled={submitting}
            >
              {INTERLUDE_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? 'No pause (instant)' : `${value} seconds`}
                </option>
              ))}
            </select>
            <p className="hint">Time to show the answer and scores.</p>
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="room-ttl">
            Invite link expires after
          </label>
          <select
            id="room-ttl"
            className="select"
            value={inviteTtlMin}
            onChange={(event) => setInviteTtlMin(Number(event.target.value))}
            disabled={submitting}
          >
            {TTL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="hint">
            After it expires you can generate a new link from the lobby. Players who already joined
            keep their spot.
          </p>
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? <Spinner size={16} /> : <Rocket size={16} aria-hidden="true" />}
            {submitting ? 'Opening room…' : 'Create room'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
