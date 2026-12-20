import type { LeaderboardEntry } from '../../types/api';
import { Avatar } from '../../components/ui/Avatar';
import { formatNumber } from '../../lib/format';

interface LeaderboardListProps {
  entries: LeaderboardEntry[];
  highlightId?: string | null;
  /** Only show the first N entries (keep it short for side panels). */
  max?: number;
  dense?: boolean;
  /** Show an "offline" tag for disconnected players (only meaningful mid-game). */
  showPresence?: boolean;
  emptyLabel?: string;
}

/** Score-ordered leaderboard rows (rank, avatar, name, score). */
export function LeaderboardList({
  entries,
  highlightId,
  max,
  dense = false,
  showPresence = true,
  emptyLabel = 'No players yet.',
}: LeaderboardListProps) {
  const shown = typeof max === 'number' ? entries.slice(0, max) : entries;

  if (shown.length === 0) {
    return <p className="leaderboard__empty">{emptyLabel}</p>;
  }

  return (
    <ol className={`leaderboard${dense ? ' leaderboard--dense' : ''}`}>
      {shown.map((entry) => {
        const isMe = entry.userId === highlightId;
        const rankClass = entry.rank <= 3 ? ` leaderboard__rank--${entry.rank}` : '';
        return (
          <li
            key={entry.userId}
            className={`leaderboard__row${isMe ? ' is-me' : ''}${entry.rank === 1 ? ' is-first' : ''}`}
          >
            <span className={`leaderboard__rank${rankClass}`}>{entry.rank}</span>
            <Avatar username={entry.username} seed={entry.userId} size={dense ? 28 : 34} />
            <span className="leaderboard__name">
              <span className="leaderboard__username">{entry.username}</span>
              {isMe && <span className="leaderboard__you">You</span>}
            </span>
            {showPresence && !entry.connected && (
              <span className="leaderboard__offline" title="Disconnected">
                offline
              </span>
            )}
            <strong className="leaderboard__score">{formatNumber(entry.score)}</strong>
          </li>
        );
      })}
    </ol>
  );
}
