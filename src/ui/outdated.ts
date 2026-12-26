// A page kept from before an update (a tab the browser reopens) asks for files the site has
// since replaced, so the preview cannot start. Loading the page again brings the new version;
// settings and photos are restored as on any visit.
const KEY = 'reloadedFor';
let checking: Promise<boolean> | undefined;

/** Reload if the site has a newer version than this page. Only for failures while the page starts. */
export function reloadIfOutdated(): Promise<boolean> {
  return (checking ??= check());
}

async function check(): Promise<boolean> {
  try {
    const mine = document.querySelector('script[type="module"][src]')?.getAttribute('src');
    const res = await fetch(location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    const latest = res.ok && /<script type="module"[^>]* src="([^"]+)"/.exec(await res.text())?.[1];
    // once per version, so a reload that still brings the old page cannot repeat forever
    if (!mine || !latest || latest === mine || sessionStorage.getItem(KEY) === latest) return false;
    sessionStorage.setItem(KEY, latest);
    location.reload();
    return true;
  } catch {
    return false; // offline or no storage: the page explains the failure as before
  }
}
