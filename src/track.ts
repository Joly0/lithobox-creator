// Usage counts and problem reports for the self-hosted Umami. Its script (index.html) defines
// window.umami; when it is blocked or off this domain (dev), the calls do nothing.
interface Umami {
  track(event: string, data: object): void;
  captureException(error: unknown, options: { tags: Record<string, string>; fingerprint: string[] }): void;
}

function send(call: (umami: Umami) => void): void {
  const run = () => {
    const { umami } = window as { umami?: Umami };
    if (umami) call(umami);
  };
  // the script loads deferred: what happens while the page starts waits for it
  if ((window as { umami?: Umami }).umami || document.readyState === 'complete') run();
  else addEventListener('load', run, { once: true });
}

export function track(event: string, data: Record<string, string>): void {
  send((umami) => umami.track(event, data));
}

const reported = new Set<string>();

/**
 * Something that got in a person's way. Counted once per visit for the same data, so dragging
 * a slider doesn't repeat it. An `error` adds its message, and also goes to Umami's error list:
 * never pass one that can hold a file name or anything typed.
 */
export function trackProblem(event: string, data: Record<string, string>, error?: unknown): void {
  const err = error === undefined || error instanceof Error ? error : new Error(String(error));
  if (err) data = { ...data, error: err.message };
  const key = JSON.stringify([event, data]);
  if (reported.has(key)) return;
  reported.add(key);
  track(event, data);
  if (err) send((umami) => umami.captureException(err, { tags: { event, ...data }, fingerprint: [event, err.message] }));
}
