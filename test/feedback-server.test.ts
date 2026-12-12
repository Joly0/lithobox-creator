import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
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
  afterEach(() => server.close());

  async function start(github: (url: string) => Promise<Response>) {
    const calls: { url: string; init: RequestInit }[] = [];
    server = createServer(
      createHandler({
        token: 'secret',
        repo: 'me/inbox',
        origin: ORIGIN,
        clientIpHeader: 'x-real-ip',
        perIpPerHour: 2,
        perDay: 10,
        fetch: ((url: string, init: RequestInit) => {
          calls.push({ url, init });
          return github(url);
        }) as typeof fetch,
      }),
    );
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    const post = (body: unknown, origin = ORIGIN) =>
      fetch(url, { method: 'POST', headers: { Origin: origin, 'X-Real-IP': '1.2.3.4' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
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
