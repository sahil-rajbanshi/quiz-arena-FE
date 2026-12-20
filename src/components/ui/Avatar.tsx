import { useEffect, useState } from 'react';
import { avatarTone, initials } from '../../lib/format';

interface AvatarProps {
  username?: string | null;
  avatarUrl?: string | null;
  seed?: string;
  size?: number;
  className?: string;
}

/** Avatar image with graceful fallback to a deterministic gradient + initials. */
export function Avatar({ username, avatarUrl, seed, size = 40, className = '' }: AvatarProps) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [avatarUrl]);

  const showImage = Boolean(avatarUrl) && !broken;
  const tone = avatarTone(seed ?? username ?? '?');
  const style = { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.38)) };

  if (showImage) {
    return (
      <img
        src={avatarUrl ?? undefined}
        alt=""
        className={`avatar avatar--image ${className}`.trim()}
        style={style}
        onError={() => setBroken(true)}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <span
      className={`avatar avatar--tone-${tone} ${className}`.trim()}
      style={style}
      aria-hidden="true"
    >
      {initials(username)}
    </span>
  );
}
