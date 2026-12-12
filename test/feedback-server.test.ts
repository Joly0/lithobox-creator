import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHandler, createLimiter, issueFor, parseFeedback } from '../server/feedback/server';

const ORIGIN = 'https://lithobox.app';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const png = { type: 'image/png', data: PNG.toString('base64') };
const form = { kind: 'bug', message: 'The lid does not fit.', email: '', version: 'v', shape: 'box', browser: 'b', language: 'en' };

describe('feedback form checks', () => {
  it('accepts the form and rejects what the page would not send', () => {
    expect(parseFeedback(form)?.kind).toBe('bug');
    for (const bad of [null, 'text', { ...form, kind: 'other' }, { ...form, message: 'hi' }, { ...form, message: 'x'.repeat(5001) }, { ...form, email: 'nope' }]) {
      expect(parseFeedback(bad)).toBeNull();
    }
  });

  it('keeps a message from breaking out of its code block', () => {
    const { body } = issueFor(parseFeedback({ ...form, message: 'look ```\n@someone ![x](http://a.example/y)' })!);
    expect(body.startsWith('````text\n')).toBe(true);
    expect(body).toContain('\n````\n');
  });

  it('squeezes the title onto one short line', () => {
    const { title, labels } = issueFor(parseFeedback({ ...form, kind: 'idea', message: `first\nsecond ${'y'.repeat(100)}` })!);
    expect(title.startsWith('Idea: first second')).toBe(true);
    expect(title.length).toBeLessThanOrEqual(76);
    expect(labels).toEqual(['enhancement']);
  });

  it('takes a rating of one to five stars and shows them in the title', () => {
    const rating = { ...form, kind: 'rating', stars: 2 };
    const { title, labels } = issueFor(parseFeedback(rating)!);
    expect(title.startsWith('Rating ★★☆☆☆: The lid')).toBe(true);
    expect(labels).toEqual(['rating']);
    for (const stars of [0, 6, 2.5, '3', undefined]) expect(parseFeedback({ ...rating, stars })).toBeNull();
    expect(parseFeedback({ ...form, stars: 4 })?.stars).toBe(0);
  });

  it('takes up to three small real pictures and nothing else', () => {
    expect(parseFeedback({ ...form, screenshots: [png, png, png] })?.screenshots).toEqual([{ ext: 'png', data: png.data }, { ext: 'png', data: png.data }, { ext: 'png', data: png.data }]);
    const big = { type: 'image/png', data: Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]).toString('base64') };
    for (const screenshots of [[png, png, png, png], 'x', [null], [{ ...png, type: 'image/gif' }], [{ ...png, type: 'constructor' }], [{ ...png, type: 'image/jpeg' }], [{ ...png, data: 'no base64!' }], [big]]) {
      expect(parseFeedback({ ...form, screenshots })).toBeNull();
    }
  });
});

describe('rate limit', () => {
  it('limits each address per hour and everyone per day, then resets', () => {
    let time = 0;
    const allowed = createLimiter(2, 3, () => time);
    expect([allowed('a'), allowed('a'), allowed('a')]).toEqual([true, true, false]);
    expect([allowed('b'), allowed('c')]).toEqual([true, false]);
    time = 3_600_000;
    expect(allowed('a')).toBe(false); // the day cap still holds
    time = 86_400_000;
    expect(allowed('a')).toBe(true);
  });
});

describe('feedback endpoint', () => {
  let server: Server;
  afterEach(() => {
    vi.restoreAllMocks();
    server.close();
  });

  async function start(github: (url: string, init: RequestInit) => Promise<Response>, now = Date.now, limit = 2) {
    const calls: { url: string; init: RequestInit }[] = [];
    server = createServer(
      createHandler({
        token: 'secret',
        repo: 'me/inbox',
        origin: ORIGIN,
        clientIpHeader: 'x-real-ip',
        now,
        perIpPerHour: limit,
        perDay: Math.max(10, limit),
        fetch: ((url: string, init: RequestInit) => {
          calls.push({ url, init });
          return github(url, init);
        }) as typeof fetch,
      }),
    );
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    const post = (body: unknown, origin = ORIGIN, signal?: AbortSignal) =>
      fetch(url, { signal, method: 'POST', headers: { Origin: origin, 'X-Real-IP': '1.2.3.4' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    return { calls, url, post };
  }

  it('files a good message with the token', async () => {
    const { calls, post } = await start(async () => new Response('{}', { status: 201 }));
    const res = await post(form);
    expect(res.status).toBe(201);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(calls[0].url).toBe('https://api.github.com/repos/me/inbox/issues');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer secret');
  });

  it('puts screenshots in the repository and shows them in the issue', async () => {
    const page = 'https://github.com/me/inbox/blob/main/feedback-images/a.png';
    const { calls, post } = await start(async (url) => new Response(url.includes('/contents/') ? JSON.stringify({ content: { html_url: page } }) : '{}', { status: 201 }));
    expect((await post({ ...form, screenshots: [png] })).status).toBe(201);
    expect(calls[0].url).toMatch(/^https:\/\/api\.github\.com\/repos\/me\/inbox\/contents\/feedback-images\/\d{4}-\d\d-\d\d-[\w-]+\.png$/);
    expect(calls[0].init.method).toBe('PUT');
    expect(JSON.parse(calls[0].init.body as string).content).toBe(png.data);
    expect(JSON.parse(calls[1].init.body as string).body).toContain(`[![Screenshot 1](${page}?raw=true)](${page})`);
  });

  const report = { ...form, requestId: '23b0318c-1650-4533-8636-9709388d568c', screenshots: [png, png, png] };
  const page = 'https://github.com/me/inbox/blob/main/feedback-images/';
  const uploaded = (url: string) => Response.json({ content: { html_url: page + url.split('/').pop() } }, { status: 201 });

  it('finishes three slow uploads, joins a retry after browser disconnect and replays without spending quota', async () => {
    let time = 0;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => (release = resolve));
    let started!: () => void;
    const posting = new Promise<void>((resolve) => (started = resolve));
    const { post, calls } = await start(async (url, init) => {
      expect(init.signal).toBeInstanceOf(AbortSignal);
      time += 9_000;
      if (init.method === 'PUT') return uploaded(url);
      started();
      await pending;
      return new Response('broken JSON', { status: 201 });
    }, () => time, 1);
    const browser = new AbortController();
    const first = post(report, ORIGIN, browser.signal);
    await posting;
    browser.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    const retry = post({ ...report, retry: true });
    // Another draft is blocked even while the original is running.
    expect((await post({ ...report, message: 'A new message' })).status).toBe(429);
    release();
    expect((await retry).ok).toBe(true);
    expect((await post({ ...report, language: 'de', shape: 'lamp' })).status).toBe(200);
    expect(time).toBe(36_000);
    expect(calls.map((c) => c.init.method)).toEqual(['PUT', 'PUT', 'PUT', 'POST']);
  });

  it('shares a failed attempt across concurrent submissions, then retries once with the same uploads', async () => {
    let count = 0;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => (release = resolve));
    let arrivals = 0;
    const { post, calls } = await start(async (url, init) => {
      if (init.method === 'PUT') return uploaded(url);
      await pending;
      return new Response('', { status: ++count === 1 ? 403 : 201 });
    });
    server.on('request', (req) => req.on('end', () => {
      if (++arrivals === 3) setImmediate(release);
    }));
    const first = await Promise.all([post(report), post(report), post(report)]);
    expect(first.map((r) => r.status)).toEqual([502, 502, 502]);
    const second = await Promise.all([post(report), post(report)]);
    expect(second.every((r) => r.ok)).toBe(true);
    expect(calls.map((c) => c.init.method)).toEqual(['PUT', 'PUT', 'PUT', 'POST', 'POST']);
  });

  it('resumes a partial upload, keeping the order and the path of the failed image', async () => {
    let count = 0;
    const { post, calls } = await start(async (url, init) => {
      if (++count === 2) return new Response('', { status: 401 });
      return init.method === 'PUT' ? uploaded(url) : new Response('', { status: 201 });
    });
    expect(await (await post(report)).json()).toEqual({ ok: false, uncertain: false });
    expect((await post(report)).status).toBe(201);
    expect(calls.map((c) => c.init.method)).toEqual(['PUT', 'PUT', 'PUT', 'PUT', 'POST']);
    expect(calls[1].url).toBe(calls[2].url);
    expect(new Set(calls.slice(0, 4).map((c) => c.url)).size).toBe(3);
    const body = JSON.parse(String(calls[4].init.body)).body;
    for (const i of [0, 2, 3]) expect(body).toContain(calls[i].url.split('/').pop());
  });

  it.each([true, false])('checks the Git blob after a lost PUT response (matching file %s)', async (match) => {
    let count = 0;
    const { post, calls } = await start(async (url, init) => {
      if (++count === 1) throw new Error('lost PUT');
      if (init.method === 'PUT') return new Response('', { status: 422 });
      if (init.method === 'POST') return new Response('', { status: 201 });
      const sha = createHash('sha1').update(`blob ${PNG.length}\0`).update(PNG).digest('hex');
      return Response.json({ sha: match ? sha : 'different', html_url: page + url.split('/').pop() });
    });
    const single = { ...report, screenshots: [png] };
    expect((await post(single)).status).toBe(502);
    expect((await post(single)).status).toBe(match ? 201 : 502);
    expect(calls.slice(0, 3).map((c) => c.url)).toEqual(Array(3).fill(calls[0].url));
    expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(match ? 1 : 0);
  });

  it('finds an issue after a lost GitHub reply, even after expiry, without leaking private data', async () => {
    let time = 0;
    let issue: { body: string };
    const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error')];
    const { post, calls } = await start(async (url, init) => {
      if (init.method === 'PUT') return uploaded(url);
      if (init.method === 'GET') return Response.json([issue]);
      issue = JSON.parse(String(init.body));
      throw new Error(form.message);
    }, () => time, 4);
    const first = await post(report);
    expect(first.status).toBe(502);
    expect(await first.json()).toEqual({ ok: false, uncertain: true });
    const retry = { ...report, retry: true };
    expect((await post(retry)).status).toBe(200);
    time += 3_600_001;
    const replay = await post(retry);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ ok: true });
    expect(calls.map((c) => c.init.method)).toEqual(['PUT', 'PUT', 'PUT', 'POST', 'GET', 'GET']);
    expect(calls[4].url).toContain('state=all');
    const logged = JSON.stringify(logs.map((log) => log.mock.calls));
    for (const value of [report.requestId, form.message, png.data, 'secret', page, '1.2.3.4']) expect(logged).not.toContain(value);
    expect(JSON.stringify(calls)).not.toContain(report.requestId);
  });

  it('can send after an interrupted first upload even with empty issues and an older full page', async () => {
    let time = 3_600_000;
    const { post, calls } = await start(async (url, init) => {
      if (init.method === 'POST') return new Response('', { status: 201 });
      if (new URL(url).searchParams.get('page') === '1') return Response.json(Array(100).fill({ body: null }));
      return Response.json([{ pull_request: {} }, { body: 'Other report' }], { headers: { Link: '<earlier>; rel="prev"' } });
    }, () => time);
    const retry = { ...form, requestId: report.requestId, retry: true, ageMs: 60_000 };
    expect(await (await post(retry)).json()).toEqual({ ok: false, uncertain: true });
    time += 60_000;
    expect((await post(retry)).status).toBe(201);
    expect(calls.map(c => c.init.method)).toEqual(['GET', 'GET', 'GET', 'GET', 'POST']);
    expect(new URL(calls[0].url).searchParams.get('since')).toBe(new Date(3_240_000).toISOString());
  });

  it('finds a matching issue on the next page without posting again', async () => {
    let issue: { body: string };
    const { post, calls } = await start(async (url, init) => {
      if (init.method === 'POST') {
        issue = JSON.parse(String(init.body));
        throw new Error('lost reply');
      }
      if (new URL(url).searchParams.get('page') === '2') return Response.json([issue]);
      return Response.json(Array(100).fill({ body: 'Other report' }));
    });
    const first = { ...form, requestId: report.requestId };
    expect((await post(first)).status).toBe(502);
    expect((await post({ ...first, retry: true })).status).toBe(200);
    expect(calls.map(c => c.init.method)).toEqual(['POST', 'GET', 'GET']);
  });

  it('remains uncertain when three pages cannot establish that the issue is absent', async () => {
    let time = 0;
    const { post, calls } = await start(async () => Response.json(Array(100).fill({ body: null })), () => time);
    const retry = { ...form, requestId: report.requestId, retry: true };
    await post(retry);
    time += 60_000;
    expect(await (await post(retry)).json()).toEqual({ ok: false, uncertain: true });
    expect(calls).toHaveLength(6);
    expect(calls.every(c => c.init.method === 'GET')).toBe(true);
  });

  it('never reposts on failed, malformed or incomplete checks, or during the settling period', async () => {
    let time = 0;
    const checks = [
      new Response('', { status: 503 }),
      new Response('bad json'),
      Response.json([{}]),
      Response.json([], { headers: { Link: '<more>; rel="next"' } }),
      Response.json([]),
      Response.json([]),
    ];
    let posts = 0;
    const { post, calls } = await start(async (url, init) => {
      if (init.method === 'GET') return checks.shift()!;
      if (init.method === 'PUT') return uploaded(url);
      return new Response('', { status: ++posts === 1 ? 504 : 201 });
    }, () => time, 8);
    for (let i = 0; i < 6; i++) {
      expect(await (await post(report)).json()).toEqual({ ok: false, uncertain: true });
      expect(posts).toBe(1);
    }
    time += 60_000;
    expect((await post(report)).status).toBe(201);
    expect(posts).toBe(2);
    expect(calls.filter((c) => c.init.method === 'PUT')).toHaveLength(3);
    expect(calls.at(-2)?.init.method).toBe('GET');
  });

  it('bounds the whole attempt even across screenshot conflict checks', async () => {
    let time = 0;
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const { post, calls } = await start(async (url, init) => {
      time += 9_000;
      if (init.method === 'PUT') return new Response('', { status: 409 });
      const sha = createHash('sha1').update(`blob ${PNG.length}\0`).update(PNG).digest('hex');
      return Response.json({ sha, html_url: page + url.split('/').pop() });
    }, () => time);
    expect(await (await post(report)).json()).toEqual({ ok: false, uncertain: false });
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([10_000, 10_000, 10_000, 10_000, 10_000, 5_000]);
    expect(calls.some((c) => c.init.method === 'POST')).toBe(false);
  });

  it('rejects new work at capacity without displacing an uncertain delivery, then frees expired entries', async () => {
    let time = 0;
    const { post, calls } = await start(async (_url, init) => {
      if (init.method === 'GET') return new Response('', { status: 503 });
      return new Response('', { status: 201 });
    }, () => time, 300);
    const retry = { ...report, retry: true };
    expect((await post(retry)).status).toBe(502);
    for (let i = 1; i < 256; i++) {
      expect((await post({ ...form, requestId: report.requestId, message: `Message ${i}` })).status).toBe(201);
    }
    expect((await post(form)).status).toBe(429);
    expect((await post(retry)).status).toBe(502);
    expect(calls.at(-1)?.init.method).toBe('GET');
    time += 3_600_001;
    expect((await post(form)).status).toBe(201);
  });

  it('validates IDs, distinguishes edits and new ratings, and charges actual attempts', async () => {
    const { post, calls } = await start(async () => new Response('', { status: 201 }), Date.now, 3);
    const rating = { ...form, requestId: report.requestId, kind: 'rating', stars: 2 };
    for (const requestId of ['../foo', 1, null, 'x'.repeat(1000)]) expect((await post({ ...rating, requestId })).status).toBe(400);
    expect((await post(rating)).status).toBe(201);
    expect((await post(rating)).status).toBe(200);
    expect((await post({ ...rating, stars: 4 })).status).toBe(201);
    expect((await post({ ...rating, message: 'Different text' })).status).toBe(201);
    expect((await post({ ...rating, email: 'new@example.com' })).status).toBe(429);
    expect(calls).toHaveLength(3);
  });

  it('answers the browser check before a post', async () => {
    const { url } = await start(async () => new Response());
    const res = await fetch(url, { method: 'OPTIONS', headers: { Origin: ORIGIN } });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-headers')).toBe('Content-Type');
  });

  it('files nothing for other sites, bad bodies, bots or too much', async () => {
    const { calls, post } = await start(async () => new Response('{}', { status: 201 }));
    expect((await post(form, 'https://evil.example')).status).toBe(403);
    expect((await post('not json')).status).toBe(400);
    expect((await post('null')).status).toBe(400);
    expect((await post({ ...form, message: 'hi' })).status).toBe(400);
    // refused before it is all read, so the sender may see the connection drop instead of the 413
    const huge = await post({ ...form, padding: 'x'.repeat(5_000_000) }).then((r) => r.status, (e) => e.cause?.code);
    expect([413, 'ECONNRESET', 'EPIPE']).toContain(huge);
    expect((await post({ ...form, website: 'http://spam.example' })).status).toBe(200);
    expect(calls).toHaveLength(0);
    expect((await post(form)).status).toBe(201);
    expect((await post(form)).status).toBe(201);
    expect((await post(form)).status).toBe(429);
    expect(calls).toHaveLength(2);
  });

  it('reports a failure so the page keeps the text', async () => {
    const refused = await start(async () => new Response('{}', { status: 401 }));
    expect((await refused.post(form)).status).toBe(502);
    server.close();
    const down = await start(async () => {
      throw new Error('offline');
    });
    expect((await down.post(form)).status).toBe(502);
  });
});

// no sockets here: a stand-in request hands the handler exactly the chunks a test chooses
describe('feedback request body', () => {
  // the text part plus three screenshots as base64, as in the server
  const LIMIT = 16 * 1024 + 3 * Math.ceil((1024 * 1024 * 4) / 3);
  const message = 'Déjà vu: ñ, ü, €, 漢字, 😀 and 👨‍👩‍👧 fit';

  async function handle(chunks: Iterable<Buffer> | AsyncIterable<Buffer> | Readable) {
    const filed: string[] = [];
    const handler = createHandler({
      token: 'secret',
      repo: 'me/inbox',
      origin: ORIGIN,
      clientIpHeader: 'x-real-ip',
      perIpPerHour: 1,
      perDay: 1,
      fetch: (async (_url: string, init: RequestInit) => {
        filed.push(JSON.parse(init.body as string).body);
        return new Response('{}', { status: 201 });
      }) as typeof fetch,
    });
    const source = chunks instanceof Readable ? chunks : Readable.from(chunks);
    const req = Object.assign(source, { method: 'POST', headers: { origin: ORIGIN } });
    const headers: Record<string, string> = {};
    let status = 0;
    const res = {
      setHeader: (name: string, value: string) => (headers[name] = value),
      writeHead: (code: number) => (status = code),
      end: () => {},
    };
    await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
    return { status, headers, filed };
  }

  /** A good form that is exactly `bytes` long, mostly characters of more than one byte. */
  function sized(bytes: number, filler: string): Buffer {
    const room = bytes - Buffer.byteLength(JSON.stringify({ ...form, message, padding: '' }));
    const width = Buffer.byteLength(filler);
    const padding = filler.repeat(Math.floor(room / width)) + 'x'.repeat(room % width);
    const body = Buffer.from(JSON.stringify({ ...form, message, padding }));
    expect(body.length).toBe(bytes);
    return body;
  }

  /** Network-sized pieces, so the large bodies cross many boundaries. */
  function pieces(body: Buffer, size = 65_537): Buffer[] {
    return Array.from({ length: Math.ceil(body.length / size) }, (_, i) => body.subarray(i * size, (i + 1) * size));
  }

  it('keeps accented characters and emoji whole wherever the body is split', async () => {
    const body = Buffer.from(JSON.stringify({ ...form, message }));
    const splits = Array.from({ length: body.length - 1 }, (_, i) => [body.subarray(0, i + 1), body.subarray(i + 1)]);
    for (const chunks of [...splits, pieces(body, 1)]) {
      const { status, filed } = await handle(chunks);
      expect(status).toBe(201);
      expect(filed).toHaveLength(1);
      expect(filed[0]).toContain(`\n${message}\n`);
    }
  });

  it.each(['x', 'é', '€', '😀'])('takes a body of exactly the byte limit and not one more, filled with %s', async (filler) => {
    expect((await handle(pieces(sized(LIMIT, filler)))).status).toBe(201);
    const over = await handle(pieces(sized(LIMIT + 1, filler)));
    expect(over.status).toBe(413);
    expect(over.headers.Connection).toBe('close');
    expect(over.filed).toHaveLength(0);
  });

  it('stops reading once the limit is passed', async () => {
    // the chunk that passes the limit, plus the little the stream reads ahead
    const most = Math.floor(LIMIT / (64 * 1024)) + 3;
    let read = 0;
    // far longer than the limit, but it ends: a server that reads on fails here instead of running out of memory
    const tooLong = (function* () {
      while (read < most + 4) {
        read++;
        yield Buffer.alloc(64 * 1024, 'x');
      }
    })();
    const source = Readable.from(tooLong, { highWaterMark: 1 });
    expect((await handle(source)).status).toBe(413);
    expect(read).toBeLessThanOrEqual(most);
    expect(source.destroyed).toBe(true);
  });

  it('files nothing when the read is interrupted', async () => {
    const whole = Buffer.from(JSON.stringify({ ...form, message }));
    const inEmoji = whole.indexOf('😀') + 2;
    // cut off before anything, inside a character, and after what already reads as a complete form
    for (const sent of [[], [whole.subarray(0, inEmoji)], [whole]]) {
      const failing = (async function* () {
        yield* sent;
        throw Object.assign(new Error('aborted'), { code: 'ECONNRESET' });
      })();
      const { status, filed } = await handle(failing);
      expect(status).toBe(413);
      expect(filed).toHaveLength(0);
    }
    // the connection closing without an error
    const closed = new Readable({ read() {} });
    closed.push(whole);
    setImmediate(() => closed.destroy());
    const { status, filed } = await handle(closed);
    expect(status).toBe(413);
    expect(filed).toHaveLength(0);
  });
});
