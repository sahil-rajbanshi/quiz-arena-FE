import {
  Activity,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  RefreshCw,
  Server,
  Timer,
  Users,
  WifiOff,
} from 'lucide-react';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { Spinner } from '../components/ui/Spinner';
import { useHealth } from '../hooks/useHealth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { API_BASE_URL } from '../lib/config';
import { describeError } from '../lib/errors';
import { formatDuration, formatNumber, formatTime } from '../lib/format';

export function StatusPage() {
  useDocumentTitle('System status');
  const { health, error, loading, refresh } = useHealth(5_000);

  const degraded = health?.status !== undefined && health.status !== 'ok';
  const statusMessage = error
    ? describeError(error)
    : health
      ? `Database ${health.db === 'connected' ? 'is connected and answering queries' : `reports “${health.db}”`}.${
          health.dbPingMs !== undefined ? ` Last ping ${health.dbPingMs} ms.` : ''
        }`
      : 'Contacting the health endpoint…';

  return (
    <div className="page container status-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Live service health</p>
          <h1 className="page-title">System status</h1>
          <p className="page-subtitle">
            Live metrics straight from the Quiz Arena API. This page refreshes every 5 seconds.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={refresh}
          disabled={loading}
        >
          {loading ? <Spinner size={16} /> : <RefreshCw size={16} aria-hidden="true" />}
          Refresh now
        </button>
      </header>

      <section
        className={`status-hero card ${
          error ? 'status-hero--down' : degraded ? 'status-hero--degraded' : 'status-hero--ok'
        }`}
        aria-live="polite"
      >
        <div className="status-hero__glow" aria-hidden="true" />
        <div className="status-hero__icon" aria-hidden="true">
          {error ? <WifiOff size={30} /> : degraded ? <Activity size={30} /> : <CheckCircle2 size={30} />}
        </div>
        <div className="status-hero__copy">
          <p className="eyebrow">Quiz Arena API · {API_BASE_URL}</p>
          <h2>
            {error
              ? 'The API is unreachable'
              : !health
                ? 'Checking service health…'
                : degraded
                  ? 'Some services are degraded'
                  : 'All systems operational'}
          </h2>
          <p>{statusMessage}</p>
        </div>
        <Badge tone={error ? 'danger' : degraded ? 'warning' : health ? 'success' : 'neutral'}>
          {error ? 'Offline' : degraded ? 'Degraded' : health ? 'Operational' : 'Checking'}
        </Badge>
      </section>

      {Boolean(error) && !health && (
        <Alert
          tone="error"
          title="Can’t reach the API right now"
          action={
            <button type="button" className="btn btn-secondary btn-sm" onClick={refresh}>
              Try again
            </button>
          }
        >
          Make sure the backend is running and that <code>{API_BASE_URL}</code> is allowed by its CORS
          settings. This page retries automatically every few seconds.
        </Alert>
      )}

      {health && (
        <>
          <dl className="stat-grid stat-grid--four status-stats">
            <div className="stat-card card">
              <span className="stat-card__icon stat-card__icon--success" aria-hidden="true">
                <Database size={19} />
              </span>
              <dt>Database</dt>
              <dd className="stat-card__text">
                {health.db === 'connected' ? 'Connected' : health.db}
                {health.dbPingMs !== undefined && (
                  <small>{health.dbPingMs} ms ping</small>
                )}
              </dd>
            </div>
            <div className="stat-card card">
              <span className="stat-card__icon stat-card__icon--primary" aria-hidden="true">
                <Clock size={19} />
              </span>
              <dt>Uptime</dt>
              <dd className="stat-card__text">
                {formatDuration(health.uptime)}
                <small>since last restart</small>
              </dd>
            </div>
            <div className="stat-card card">
              <span className="stat-card__icon stat-card__icon--info" aria-hidden="true">
                <Users size={19} />
              </span>
              <dt>Socket connections</dt>
              <dd>{health.connections !== undefined ? formatNumber(health.connections) : '—'}</dd>
            </div>
            <div className="stat-card card">
              <span className="stat-card__icon stat-card__icon--accent" aria-hidden="true">
                <Timer size={19} />
              </span>
              <dt>Active games</dt>
              <dd>{health.activeGames !== undefined ? formatNumber(health.activeGames) : '—'}</dd>
            </div>
          </dl>

          <div className="status-grid">
            <section className="card status-panel" aria-labelledby="status-runtime-title">
              <header className="card-head">
                <h2 id="status-runtime-title">
                  <Cpu size={18} aria-hidden="true" />
                  Runtime health
                </h2>
                <Badge tone={health.status === 'ok' ? 'success' : 'warning'}>{health.status}</Badge>
              </header>

              <div className="meter-list">
                <div className="meter">
                  <div className="meter__head">
                    <span>
                      <Gauge size={15} aria-hidden="true" /> Event loop lag (current)
                    </span>
                    <strong>
                      {health.eventLoopLagMs ? `${formatNumber(Math.round(health.eventLoopLagMs.currentMs))} ms` : '—'}
                    </strong>
                  </div>
                  <div className="meter__bar" aria-hidden="true">
                    <span
                      style={{
                        width: `${Math.min(100, Math.max(2, (health.eventLoopLagMs?.currentMs ?? 0) * 2))}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="meter">
                  <div className="meter__head">
                    <span>
                      <Activity size={15} aria-hidden="true" /> Event loop lag (peak)
                    </span>
                    <strong>
                      {health.eventLoopLagMs ? `${formatNumber(Math.round(health.eventLoopLagMs.maxMs))} ms` : '—'}
                    </strong>
                  </div>
                  <div className="meter__bar meter__bar--accent" aria-hidden="true">
                    <span
                      style={{
                        width: `${Math.min(100, Math.max(2, (health.eventLoopLagMs?.maxMs ?? 0) * 2))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <p className="hint status-panel__hint">
                Low event-loop lag means timers and live rooms stay in sync for every player.
              </p>
            </section>

            <section className="card status-panel" aria-labelledby="status-memory-title">
              <header className="card-head">
                <h2 id="status-memory-title">
                  <HardDrive size={18} aria-hidden="true" />
                  Memory
                </h2>
                <Badge tone="neutral">Node.js process</Badge>
              </header>

              {health.memoryMb ? (
                <div className="meter-list">
                  <div className="meter">
                    <div className="meter__head">
                      <span>Resident set size</span>
                      <strong>{formatNumber(Math.round(health.memoryMb.rss))} MB</strong>
                    </div>
                    <div className="meter__bar meter__bar--success" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.min(100, Math.max(2, (health.memoryMb.rss / 512) * 100))}%`,
                        }}
                      />
                    </div>
                    <p className="meter__foot">of a 512 MB reference footprint</p>
                  </div>
                  <div className="meter">
                    <div className="meter__head">
                      <span>Heap used</span>
                      <strong>{formatNumber(Math.round(health.memoryMb.heapUsed))} MB</strong>
                    </div>
                    <div className="meter__bar meter__bar--accent" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.min(100, Math.max(2, (health.memoryMb.heapUsed / 512) * 100))}%`,
                        }}
                      />
                    </div>
                    <p className="meter__foot">V8 heap currently in use</p>
                  </div>
                </div>
              ) : (
                <p className="hint">This backend build doesn’t report memory figures.</p>
              )}
            </section>

            <section className="card status-panel status-panel--wide" aria-labelledby="status-api-title">
              <header className="card-head">
                <h2 id="status-api-title">
                  <Server size={18} aria-hidden="true" />
                  Connection details
                </h2>
              </header>
              <dl className="status-kv">
                <div>
                  <dt>REST API base URL</dt>
                  <dd>
                    <code>{API_BASE_URL}</code>
                  </dd>
                </div>
                <div>
                  <dt>Health endpoint</dt>
                  <dd>
                    <code>GET /health</code>
                  </dd>
                </div>
                <div>
                  <dt>Realtime transport</dt>
                  <dd>
                    <code>Socket.io · websocket</code>
                  </dd>
                </div>
                <div>
                  <dt>Frontend origin</dt>
                  <dd>
                    <code>{window.location.origin}</code>
                  </dd>
                </div>
                <div>
                  <dt>Last status reading</dt>
                  <dd>{formatTime(Date.now())}</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
