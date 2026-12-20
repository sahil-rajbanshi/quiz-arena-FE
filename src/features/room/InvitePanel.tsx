import { useCallback, useEffect, useState } from 'react';
import { Clock, ExternalLink, Link2, RefreshCw } from 'lucide-react';
import { roomsApi } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { describeError } from '../../lib/errors';
import { formatDateTime, formatRelative } from '../../lib/format';
import type { HostInvite } from '../../types/api';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { CopyButton } from '../../components/ui/CopyButton';
import { Spinner } from '../../components/ui/Spinner';

interface InvitePanelProps {
  code: string;
}

/**
 * Host-only lobby panel: shows the current invite link, copies it, and lets the
 * host rotate it (which immediately invalidates the previous link). The token
 * is only ever fetched here over authenticated REST, never from room events.
 */
export function InvitePanel({ code }: InvitePanelProps) {
  const toast = useToast();
  const [invite, setInvite] = useState<HostInvite | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    roomsApi
      .getInvite(code)
      .then(({ invite: data }) => {
        if (cancelled) return;
        setInvite(data);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code, reloadKey]);

  // Re-evaluate the displayed expiry while the panel stays open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const regenerate = useCallback(async () => {
    setRegenerating(true);
    try {
      const { invite: renewed } = await roomsApi.renewInvite(code);
      setInvite({
        link: renewed.link,
        expiresAt: renewed.expiresAt,
        expired: false,
        joinable: true,
        status: 'lobby',
      });
      setNow(Date.now());
      setConfirmOpen(false);
      toast.success('New invite link generated. The old link no longer works.');
    } catch (error) {
      setConfirmOpen(false);
      toast.error(describeError(error));
    } finally {
      setRegenerating(false);
    }
  }, [code, toast]);

  const expired = invite ? invite.expired || Date.parse(invite.expiresAt) <= now : false;

  return (
    <section className="card invite-panel" aria-labelledby="invite-panel-title">
      <div className="invite-panel__head">
        <div>
          <h2 className="invite-panel__title" id="invite-panel-title">
            <Link2 size={18} aria-hidden="true" />
            Invite players
          </h2>
          <p className="invite-panel__sub">
            Share this link. Anyone signed in who opens it joins this lobby automatically.
          </p>
        </div>
        {invite && (
          <Badge tone={expired ? 'warning' : 'success'}>{expired ? 'Link expired' : 'Link active'}</Badge>
        )}
      </div>

      {loading ? (
        <div className="invite-panel__loading">
          <Spinner size={18} />
          <span>Loading invite link…</span>
        </div>
      ) : loadError ? (
        <Alert
          tone="error"
          title="Could not load the invite link"
          action={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              Try again
            </button>
          }
        >
          {describeError(loadError)}
        </Alert>
      ) : invite ? (
        <>
          <div className="invite-panel__link-row">
            <input
              className="input invite-panel__link"
              readOnly
              value={invite.link}
              onFocus={(event) => event.currentTarget.select()}
              aria-label="Invite link"
              spellCheck={false}
            />
            <CopyButton
              text={invite.link}
              label="Copy link"
              copiedLabel="Copied!"
              className="btn btn-primary"
              toastMessage="Invite link copied to clipboard."
            />
          </div>

          <div className="invite-panel__meta">
            <span className={`invite-panel__expiry${expired ? ' is-expired' : ''}`}>
              <Clock size={14} aria-hidden="true" />
              {expired
                ? 'This link has expired — generate a new one.'
                : `Expires ${formatDateTime(invite.expiresAt)} (${formatRelative(invite.expiresAt, now)})`}
            </span>
            <div className="invite-panel__actions">
              <a
                className="btn btn-ghost btn-sm"
                href={invite.link}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={15} aria-hidden="true" />
                Preview link
              </a>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmOpen(true)}
                disabled={regenerating || loading}
              >
                {regenerating ? <Spinner size={15} /> : <RefreshCw size={15} aria-hidden="true" />}
                {regenerating ? 'Generating…' : 'Generate new link'}
              </button>
            </div>
          </div>
          <p className="hint">
            A new link invalidates the current one immediately. Players who already joined keep
            their seats.
          </p>
        </>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title="Generate a new invite link?"
        confirmLabel="Generate new link"
        busy={regenerating}
        onConfirm={() => void regenerate()}
        onCancel={() => setConfirmOpen(false)}
      >
        The current link will stop working right away. Anyone who hasn&apos;t joined yet will need
        the new link.
      </ConfirmDialog>
    </section>
  );
}
