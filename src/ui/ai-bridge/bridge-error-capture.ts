import { performanceReport } from '../../core/performance-diagnostics';

/** Only the current game's browser errors while explicitly connected. No console scraping. */
export function createBridgeErrorCapture() {
  const events: { time: number; message: string; source?: string }[] = [];
  let active = false;
  function record(message: string, source?: string): void {
    events.push({
      time: Date.now(),
      message: message.slice(0, 1000),
      ...(source ? { source: source.slice(0, 400) } : {}),
    });
    if (events.length > 100) events.shift();
  }
  const onError = (event: ErrorEvent) =>
    record(event.message || 'Resource or script error', event.filename);
  const onRejection = (event: PromiseRejectionEvent) =>
    record(event.reason instanceof Error ? event.reason.message : String(event.reason));
  return {
    start() {
      if (active) return;
      events.length = 0;
      active = true;
      window.addEventListener('error', onError);
      window.addEventListener('unhandledrejection', onRejection);
    },
    stop() {
      if (!active) return;
      active = false;
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      events.length = 0;
    },
    read() {
      return { browserErrors: [...events], performance: performanceReport() };
    },
  };
}
