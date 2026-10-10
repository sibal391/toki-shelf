import { TokiApp } from './core/app';

TokiApp.init().catch((err) => {
  console.error('[TokiMarker] Initialization error:', err);
});
