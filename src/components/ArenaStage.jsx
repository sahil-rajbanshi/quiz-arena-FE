import React, { Suspense, useState } from 'react';
import { TrophyArt } from './Artwork';

const TrophyScene = React.lazy(() => import('./TrophyScene'));

class SceneBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function ArenaStage() {
  const [ready, setReady] = useState(false);
  return (
    <div className={'arena-stage' + (ready ? ' arena-stage-ready' : '')} aria-hidden="true">
      <div className="arena-stage-fallback">
        <TrophyArt />
      </div>
      <SceneBoundary>
        <Suspense fallback={null}>
          <TrophyScene onReady={setReady} />
        </Suspense>
      </SceneBoundary>
    </div>
  );
}
