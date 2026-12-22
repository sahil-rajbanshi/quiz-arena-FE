import { Check, X } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { formatNumber, formatResponseTime, optionLetter } from '../../lib/format';

export interface ResultCardEntry {
  userId: string;
  username: string;
  isMe: boolean;
  selectedIndex: number | null;
  selectedText?: string | null;
  isCorrect: boolean;
  answered: boolean;
  pointsAwarded: number;
  responseTimeMs: number | null;
}

interface ResultCardsProps {
  entries: ResultCardEntry[];
  emptyLabel: string;
  label?: string;
}

/**
 * Stacked, phone-friendly replacement for the reveal / all-answers tables.
 * Shown below 640px via CSS; the table stays for wider screens.
 */
export function ResultCards({ entries, emptyLabel, label = 'Per-player results' }: ResultCardsProps) {
  if (entries.length === 0) {
    return <p className="result-cards__empty">{emptyLabel}</p>;
  }

  return (
    <ul className="result-cards" aria-label={label}>
      {entries.map((entry) => {
        const hasPick = entry.selectedIndex !== null;
        const tone = entry.isCorrect ? 'correct' : entry.answered ? 'wrong' : 'missed';
        return (
          <li
            key={entry.userId}
            className={`result-card result-card--${tone}${entry.isMe ? ' is-me' : ''}`}
          >
            <div className="result-card__head">
              <span className="result-card__player">
                <Avatar username={entry.username} seed={entry.userId} size={30} />
                <span className="result-card__name">{entry.username}</span>
                {entry.isMe && <Badge tone="primary">You</Badge>}
              </span>
              {entry.isCorrect ? (
                <Badge tone="success" icon={<Check size={13} aria-hidden="true" />}>
                  Correct
                </Badge>
              ) : entry.answered ? (
                <Badge tone="danger" icon={<X size={13} aria-hidden="true" />}>
                  Wrong
                </Badge>
              ) : (
                <Badge tone="neutral">No answer</Badge>
              )}
            </div>

            <div className="result-card__body">
              <div className="result-card__pick">
                <span className="result-card__label">Pick</span>
                {hasPick ? (
                  <span className="result-card__pick-value">
                    <span
                      className={`pick-pill${
                        entry.isCorrect ? ' pick-pill--correct' : ' pick-pill--wrong'
                      }`}
                    >
                      {optionLetter(entry.selectedIndex as number)}
                    </span>
                    {entry.selectedText && (
                      <span className="result-card__pick-text">{entry.selectedText}</span>
                    )}
                  </span>
                ) : (
                  <span className="result-card__pick-value muted">—</span>
                )}
              </div>
              <div className="result-card__stats">
                <div>
                  <span className="result-card__label">Points</span>
                  <strong>{entry.isCorrect ? `+${formatNumber(entry.pointsAwarded)}` : '0'}</strong>
                </div>
                <div>
                  <span className="result-card__label">Time</span>
                  <strong className="result-card__time">
                    {formatResponseTime(entry.responseTimeMs)}
                  </strong>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
