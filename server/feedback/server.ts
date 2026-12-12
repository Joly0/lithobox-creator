// Takes a message from the page's feedback form and files it as an issue in a private repository.
// It exists so the GitHub token stays off the page. Node standard library only, no build step.
import { createHash, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type RequestListener, type ServerResponse } from 'node:http';

const MAX_IMAGES = 3;
const MAX_IMAGE = 1024 * 1024;
// the text, plus each screenshot as base64 (4 characters for every 3 bytes)
const MAX_BODY = 16 * 1024 + MAX_IMAGES * Math.ceil((MAX_IMAGE * 4) / 3);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface Config {
  token: string;
  repo: string;
  origin: string;
  clientIpHeader: string;
  perIpPerHour: number;
  perDay: number;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface Feedback {
  kind: 'bug' | 'idea' | 'rating';
  /** 1 to 5 for a rating, 0 otherwise */
  stars: number;
  message: string;
  email: string;
  version: string;
  shape: string;
  browser: string;
  language: string;
  screenshots: Screenshot[];
}

/** A checked picture, still in base64, which is what GitHub takes. */
export interface Screenshot {
  ext: string;
  data: string;
}

/** One line of at most `max` characters; anything that is not text becomes empty. */
function oneLine(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** The checked form, or null when it is not one the page would send. */
export function parseFeedback(input: unknown): Feedback | null {
  if (typeof input !== 'object' || input === null) return null;
  const f = input as Record<string, unknown>;
  if (f.kind !== 'bug' && f.kind !== 'idea' && f.kind !== 'rating') return null;
  const stars = f.kind === 'rating' ? f.stars : 0;
  if (f.kind === 'rating' && !(Number.isInteger(stars) && (stars as number) >= 1 && (stars as number) <= 5)) return null;
  const message = typeof f.message === 'string' ? f.message.trim() : '';
  if (message.length < 5 || message.length > 5000) return null;
  const email = typeof f.email === 'string' ? f.email.trim() : '';
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return null;
  const screenshots = parseScreenshots(f.screenshots);
  if (!screenshots) return null;
  return {
    kind: f.kind,
    stars: stars as number,
    message,
    email,
    version: oneLine(f.version, 100),
    shape: oneLine(f.shape, 100),
    browser: oneLine(f.browser, 300),
    language: oneLine(f.language, 20),
    screenshots,
  };
}

/** A code block no text can break out of, so visitors' words can't ping people or load images. */
function fenced(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}text\n${text}\n${fence}`;
}

const TITLES = { bug: 'Bug', idea: 'Idea', rating: 'Rating ' };
const LABELS = { bug: 'bug', idea: 'enhancement', rating: 'rating' };

// the first bytes each format starts with, so only real pictures reach the repository
const IMAGE_TYPES = new Map<unknown, { ext: string; magic: (b: Buffer) => boolean }>([
  ['image/png', { ext: 'png', magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) }],
  ['image/jpeg', { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff }],
  ['image/webp', { ext: 'webp', magic: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' }],
]);

/** The checked screenshots, or null when one is not a small PNG, JPEG or WebP. */
function parseScreenshots(input: unknown): Screenshot[] | null {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > MAX_IMAGES) return null;
  const shots: Screenshot[] = [];
  for (const item of input) {
    const type = IMAGE_TYPES.get((item as { type?: unknown } | null)?.type);
    const data = (item as { data?: unknown } | null)?.data;
    if (!type || typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
    const bytes = Buffer.from(data, 'base64');
    if (bytes.length > MAX_IMAGE || !type.magic(bytes)) return null;
    shots.push({ ext: type.ext, data: bytes.toString('base64') });
  }
  return shots;
}

/** `shots` are the screenshots' pages in the repository, shown in the issue and linked. */
export function issueFor(f: Feedback, shots: string[] = []): { title: string; body: string; labels: string[] } {
  const details = [
    `Reply to: ${f.email || '(no email given)'}`,
    `Version: ${f.version}`,
    `Shape: ${f.shape}`,
    `Browser: ${f.browser}`,
    `Language: ${f.language}`,
  ].join('\n');
  return {
    title: `${TITLES[f.kind]}${'★'.repeat(f.stars)}${'☆'.repeat(f.stars ? 5 - f.stars : 0)}: ${oneLine(f.message, 70)}`,
    body: [fenced(f.message), ...shots.map((url, i) => `[![Screenshot ${i + 1}](${url}?raw=true)](${url})`), fenced(details)].join('\n\n'),
    labels: [LABELS[f.kind]],
  };
}

/** Counts in memory, so a restart forgets them. The day cap also bounds how many IPs are remembered. */
export function createLimiter(perIpPerHour: number, perDay: number, now: () => number) {
  const perIp = new Map<string, number>();
  let hourStart = now();
  let dayStart = now();
  let today = 0;
  return (ip: string): boolean => {
    const time = now();
    if (time - hourStart >= HOUR) {
      perIp.clear();
      hourStart = time;
    }
    if (time - dayStart >= DAY) {
      today = 0;
      dayStart = time;
    }
    const count = perIp.get(ip) ?? 0;
    if (count >= perIpPerHour || today >= perDay) return false;
    perIp.set(ip, count + 1);
    today++;
    return true;
  };
}

/** The whole body as text, or null when it is longer than MAX_BODY bytes. */
async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  // decoded in one piece: a character split between two chunks would not survive otherwise
  return Buffer.concat(chunks).toString('utf8');
}

const MAX_DELIVERIES = 256;
const ATTEMPT_MS = 50_000;
const SETTLE_MS = 30_000;

type Result = 'created' | 'delivered' | 'failed' | 'uncertain';
interface Delivery {
  id: string;
  shots: string[];
  checkIssue: boolean;
  // Older clients may have no estimate for the first attempt after a restart.
  started?: number;
  checkAfter: number;
  expires: number;
  delivered?: boolean;
  running?: Promise<Result>;
  waiting: number;
}

type Github = (method: string, path: string, body?: unknown) => Promise<Response>;

/** Only trust a complete list for a negative result. Include closed issues and skip pull requests. */
async function findIssue(github: Github, marker: string, started?: number): Promise<boolean> {
  const since = started === undefined ? '' : `&since=${new Date(started - 300_000).toISOString()}`;
  for (let page = 1; page <= 3; page++) {
    const response = await github('GET', `issues?state=all&sort=created&direction=desc&per_page=100&page=${page}${since}`);
    if (response.status !== 200) throw new Error('Issue lookup failed');
    const issues = await response.json();
    if (!Array.isArray(issues)) throw new Error('Invalid issue list');
    for (const issue of issues) {
      // GitHub returns null for an issue filed without a description.
      if (issue?.pull_request || issue?.body === null) continue;
      if (typeof issue?.body !== 'string') throw new Error('Invalid issue');
      if (issue.body.startsWith(marker)) return true;
    }
    if (issues.length < 100) {
      if (/rel="next"/i.test(response.headers.get('link') ?? '')) throw new Error('Incomplete issue page');
      return false;
    }
  }
  throw new Error('Incomplete issue list');
}

/** PUT without a sha can only create. After a lost response, verify the existing file before using it. */
async function upload(github: Github, path: string, shot: Screenshot): Promise<string> {
  const put = await github('PUT', path, { message: 'Add a feedback screenshot', content: shot.data });
  let url: unknown;
  if (put.ok) {
    url = (await put.json())?.content?.html_url;
  } else if (put.status === 409 || put.status === 422) {
    const existing = await github('GET', path);
    if (!existing.ok) throw new Error('Screenshot lookup failed');
    const file = await existing.json();
    const bytes = Buffer.from(shot.data, 'base64');
    const sha = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    if (file?.sha !== sha) throw new Error('Screenshot mismatch');
    url = file.html_url;
  }
  if (typeof url !== 'string' || url.length > 2048 || !url.startsWith('https://github.com/')) throw new Error('Screenshot upload failed');
  return url;
}

async function deliver(config: Config, feedback: Feedback, delivery: Delivery): Promise<Result> {
  const now = config.now ?? Date.now;
  const deadline = now() + ATTEMPT_MS;
  const github: Github = async (method, path, body) => {
    const remaining = deadline - now();
    if (remaining <= 0) throw new Error('Feedback deadline reached');
    const response = await (config.fetch ?? fetch)(`https://api.github.com/repos/${config.repo}/${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'lithobox-feedback',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(Math.min(10_000, remaining)),
    });
    // Issue creation only needs the status. Release unused bodies even on errors.
    if (!response.ok || method === 'POST') void response.body?.cancel().catch(() => {});
    if (!response.ok) console.error(`feedback: GitHub answered ${response.status}`);
    return response;
  };

  const marker = `<!-- lithobox-feedback:${delivery.id} -->`;
  try {
    if (delivery.checkIssue) {
      if (await findIssue(github, marker, delivery.started)) return 'delivered';
      // A timed-out POST may still be finishing. Check again on a later manual retry.
      if (now() < delivery.checkAfter) return 'uncertain';
      delivery.checkIssue = false;
    }
    delivery.started ??= now();
    while (delivery.shots.length < feedback.screenshots.length) {
      const index = delivery.shots.length;
      const shot = feedback.screenshots[index];
      const name = `${delivery.id}-${index}.${shot.ext}`;
      delivery.shots.push(await upload(github, `contents/feedback-images/${name}`, shot));
    }
    const issue = issueFor(feedback, delivery.shots);
    issue.body = `${marker}\n\n${issue.body}`;
    if (now() >= deadline) return 'failed';
    delivery.checkIssue = true;
    delivery.checkAfter = 0;
    const response = await github('POST', 'issues', issue);
    // A successful status is enough, even when the response body was lost.
    if (response.status === 201 || response.status === 200) {
      console.log(`feedback: ${feedback.kind}, ${delivery.shots.length} screenshot(s) -> issue created`);
      return 'created';
    }
    if (response.status >= 400 && response.status < 500 && response.status !== 408) delivery.checkIssue = false;
  } catch {
    // Never log upstream bodies, request IDs, private links or visitor data.
    console.error('feedback: GitHub request failed');
  }
  if (!delivery.checkIssue) return 'failed';
  delivery.checkAfter ||= now() + SETTLE_MS;
  return 'uncertain';
}

export function createHandler(config: Config): RequestListener {
  const now = config.now ?? Date.now;
  const allowed = createLimiter(config.perIpPerHour, config.perDay, now);
  const deliveries = new Map<string, Delivery>();
  const reply = (res: ServerResponse, status: number, uncertain?: boolean) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: status < 300, uncertain }));
  };
  return async (req, res) => {
    res.setHeader('Vary', 'Origin');
    if (req.headers.origin !== config.origin) return reply(res, 403);
    res.setHeader('Access-Control-Allow-Origin', config.origin);
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'POST');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.writeHead(204);
      return void res.end();
    }
    if (req.method !== 'POST') return reply(res, 405);

    const body = await readBody(req).catch(() => null);
    if (body === null) {
      // the rest of the body is never read, so this connection can't carry another request
      res.setHeader('Connection', 'close');
      return reply(res, 413);
    }
    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch {
      return reply(res, 400);
    }
    // only a bot fills the hidden field; telling it "ok" keeps it from trying something else
    if ((input as { website?: unknown } | null)?.website) return reply(res, 200);
    const feedback = parseFeedback(input);
    if (!feedback) return reply(res, 400);

    // shortcut: a caller reaching this server without the proxy can fake the header, so the day cap is the real limit
    const ip = String(req.headers[config.clientIpHeader] ?? 'unknown');
    const { requestId, retry, ageMs } = input as { requestId?: unknown; retry?: unknown; ageMs?: unknown };
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId))) {
      return reply(res, 400);
    }
    // A mobile visitor can change networks or switch shapes while retrying. Bind the random
    // ID to the actual draft. Older pages have no ID, so only join unfinished work by IP.
    const { kind, stars, message, email, screenshots } = feedback;
    const key = createHash('sha256')
      .update(JSON.stringify([requestId, requestId ? null : ip, kind, stars, message, email, screenshots]))
      .digest('hex');
    const time = now();
    for (const [k, d] of deliveries) if (!d.running && d.expires <= time) deliveries.delete(k);
    let delivery = deliveries.get(key);
    if (delivery?.delivered) return reply(res, 200);
    if (delivery?.running && delivery.waiting >= 8) return reply(res, 429, true);
    if (!delivery?.running) {
      // Only a new round of upstream work spends quota. Never evict active or uncertain work.
      if ((!delivery && deliveries.size >= MAX_DELIVERIES) || !allowed(ip)) {
        console.warn('feedback: rate limit reached');
        return reply(res, 429, delivery?.checkIssue || retry === true);
      }
      if (!delivery) {
        const coldRetry = !!requestId && retry === true;
        // Elapsed time keeps the lookup independent of the visitor's time zone
        // and clock offset. Without a usable age, check the unfiltered list.
        const knownAge = typeof ageMs === 'number' && Number.isSafeInteger(ageMs) && ageMs >= 0 && ageMs <= time;
        delivery = {
          id: requestId ? key : `${new Date(time).toISOString().slice(0, 10)}-${randomUUID()}`,
          shots: [],
          waiting: 0,
          checkIssue: coldRetry,
          started: coldRetry && knownAge ? time - ageMs : undefined,
          checkAfter: coldRetry ? time + SETTLE_MS : 0,
          expires: time + HOUR,
        };
        deliveries.set(key, delivery);
      }
      delivery.running = deliver(config, feedback, delivery);
    }
    delivery.waiting++;
    const result = await delivery.running;
    delivery.waiting--;
    delivery.running = undefined;
    delivery.expires = now() + HOUR;
    delivery.delivered = result === 'created' || result === 'delivered';
    if (!requestId && delivery.delivered) deliveries.delete(key);
    if (!delivery.delivered) return reply(res, 502, result === 'uncertain');
    reply(res, result === 'created' ? 201 : 200);
  };
}

if (process.argv[1] === import.meta.filename) {
  const { GITHUB_TOKEN, FEEDBACK_REPO, ALLOWED_ORIGIN, CLIENT_IP_HEADER, PER_IP_PER_HOUR, PER_DAY, PORT } = process.env;
  if (!GITHUB_TOKEN || !FEEDBACK_REPO) throw new Error('GITHUB_TOKEN and FEEDBACK_REPO are required');
  const config: Config = {
    token: GITHUB_TOKEN,
    repo: FEEDBACK_REPO,
    origin: ALLOWED_ORIGIN ?? 'https://lithobox.app',
    clientIpHeader: (CLIENT_IP_HEADER ?? 'cf-connecting-ip').toLowerCase(),
    perIpPerHour: Number(PER_IP_PER_HOUR ?? 5),
    perDay: Number(PER_DAY ?? 50),
  };
  const server = createServer(createHandler(config));
  // long enough for three screenshots over a slow phone connection
  server.requestTimeout = 60_000;
  const port = Number(PORT ?? 8080);
  server.listen(port, () => {
    console.log(`feedback: listening on port ${port}, Node ${process.version}`);
    console.log(`feedback: issues go to ${config.repo}, accepted from ${config.origin}`);
    console.log(`feedback: limits ${config.perIpPerHour} per visitor per hour, ${config.perDay} per day, visitor IP from ${config.clientIpHeader}`);
  });
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
}
