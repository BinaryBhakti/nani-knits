import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { factsFor, localTime } from '../lib/facts.js';
import { earned, problems } from '../lib/rules.js';
import { judge, newPromise } from '../lib/promises.js';
import { knitMissing, listen, postNewest } from '../wake.js';
import { MOTIFS } from '../public/pattern.js';

const commit = (date, message, priv = false, repo = 'a/open') => ({ sha: `${message}00000000000`.replace(/\W/g, ''), repository: { full_name: repo, private: priv }, commit: { message, author: { date, email: 'secret@example.com' } } });
const COMMITS = [
  commit('2026-12-31T03:12:00+05:30', 'fix the tap'),
  commit('2026-12-30T21:00:00Z', 'topsecret', true, 'a/hidden'),
  commit('2026-12-30T21:30:00Z', 'clientwork', false, 'someone/else'),
];
let server, asked, script, dir, inbox = [], sent = [];
const say = (name, args = {}) => ({ role: 'assistant', tool_calls: [{ id: name, function: { name, arguments: JSON.stringify(args) } }] });
const good = { motif: 'owls', yarn_a: 'hot pink', yarn_b: 'radioactive lime', ornament: 'bells', note: 'Fixing the tap at 03:12, beta? Sleep.' };

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nani-'));
  server = createServer(async (req, res) => {
    let body = '';
    for await (const x of req) body += x;
    const send = (o, code = 200) => res.writeHead(code).end(JSON.stringify(o));
    if (req.url.startsWith('/search')) return send({ items: COMMITS });
    if (req.url.startsWith('/users')) return send([{ full_name: 'a/old', private: false, fork: false, archived: false, pushed_at: '2026-11-20T00:00:00Z' }]);
    if (req.url.startsWith('/channels/c/messages')) {
      if (req.method === 'POST') { sent.push(JSON.parse(body)); return send({}); }
      const after = BigInt(new URL(req.url, 'http://x').searchParams.get('after'));
      return send(inbox.filter((m) => BigInt(m.id) > after).reverse());
    }
    asked.push(JSON.parse(body));
    const next = script.shift();
    return next ? send({ choices: [{ message: next }] }) : send({}, 429);
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  Object.assign(process.env, { DISCORD_CHANNEL: 'c', DISCORD_OWNER: 'me' });
  process.env.DISCORD_BASE = process.env.GITHUB_BASE = process.env.LLM_BASE = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const now = '2026-12-31T06:05:00+05:30'; // the night of 30 Dec has just ended
const run = (name, models = ['m']) => knitMissing({ user: 'a', tz: 'Asia/Kolkata', models, file: join(dir, name), now });

test('3 AM belongs to the night before', () => {
  assert.deepEqual(localTime('2026-12-31T03:12:00+05:30', 'Asia/Kolkata'), { time: '03:12', night: '2026-12-30' });
  assert.equal(localTime('2026-12-31T06:00:00+05:30', 'Asia/Kolkata').night, '2026-12-31');
});

test('motifs must be earned, and a hole comes only on day 30', () => {
  const old = [{ name: 'a/old', pushed: '2026-11-29' }];
  assert.ok(earned(factsFor('2026-12-29', [], old)).holes);
  const quiet = factsFor('2026-12-30', [], old);
  assert.deepEqual(Object.keys(earned(quiet)), ['sleep']);
  assert.match(problems({ ...good }, quiet)[0], /not earned/);
  const late = factsFor('2026-12-30', [{ night: '2026-12-30', time: '03:12', message: 'x', repo: 'a/open', sha: 'x' }], []);
  assert.deepEqual(problems(good, late), []);
  assert.equal(problems(good, late, good).length, 2); // same motif and yarns as last night
  assert.match(problems({ ...good, motif: 'constructor' }, quiet)[0], /must be one of/);
});

test('every motif is 7 rows of equal width', () => {
  for (const m of Object.values(MOTIFS)) assert.deepEqual([m.length, new Set(m.map((r) => r.length)).size], [7, 1]);
});

test('the agent is corrected, remembers, and never sees private work', async () => {
  asked = [];
  script = [
    say('sleep'), {}, // first two agent nights: wrong tool, then no tool, then the model runs dry
  ];
  await run('dry.json');
  asked = [];
  // start from a sweater that is only missing the last night
  const s = JSON.parse(await readFile(join(dir, 'dry.json'), 'utf8'));
  s.rows.pop();
  await writeFile(join(dir, 'one.json'), JSON.stringify(s));
  script = [
    say('knit', good), say('look_at_night'), say('write_notebook', { line: 'Fixes taps at night.' }),
    say('knit', { ...good, note: 'You did 47 commits!' }), say('knit', good),
  ];
  const state = await run('one.json');
  const row = state.rows.at(-1);
  assert.equal(row.note, good.note);
  assert.deepEqual(row.steps, ['knit (sent back)', 'look_at_night', 'write_notebook', 'knit (sent back)', 'knit']);
  assert.equal(state.notebook[0].line, 'Fixes taps at night.');
  const everything = JSON.stringify(asked) + JSON.stringify(state);
  assert.doesNotMatch(everything, /topsecret|hidden|secret@|clientwork|someone\/else/);
});

test('no model still means a full sweater, and a second run adds nothing', async () => {
  asked = []; script = [];
  const first = await run('plain.json', []);
  assert.equal(first.rows.length, 30);
  assert.equal(first.rows.at(-1).night, '2026-12-30');
  assert.equal(first.rows.filter((r) => r.motif === 'holes').length, 1);
  assert.deepEqual(await run('plain.json', []), JSON.parse(await readFile(join(dir, 'plain.json'), 'utf8')));
});

test('a damaged sweater is never overwritten', async () => {
  await writeFile(join(dir, 'bad.json'), '{oops');
  await assert.rejects(run('bad.json'));
  assert.equal(await readFile(join(dir, 'bad.json'), 'utf8'), '{oops');
});

const at = '2026-12-30T16:00:00.000Z'; // 21:30 in India
const c = (time, iso, repo = 'a/open') => ({ night: '2026-12-30', time, at: iso, repo });

test('code judges promises, including across midnight', () => {
  const p = { night: '2026-12-30', kind: 'stop_by', by: '00:00', at };
  assert.equal(judge(p, [c('23:59', '2026-12-30T18:29:00.000Z')]).verdict, 'kept');
  assert.equal(judge(p, [c('00:00', '2026-12-30T18:30:00.000Z')]).verdict, 'broken');
  assert.equal(judge({ ...p, by: '22:00' }, [c('03:12', '2026-12-30T21:42:00.000Z')]).verdict, 'broken');
  assert.equal(judge({ ...p, kind: 'day_off' }, [c('10:00', '2026-12-30T04:30:00.000Z')]).verdict, 'kept'); // before the promise
  const work = { ...p, kind: 'work_on', repo: 'a/open' };
  assert.equal(judge(work, [c('22:00', '2026-12-30T16:30:00.000Z', 'a/other')]).verdict, 'broken');
  assert.equal(judge(work, [c('22:00', '2026-12-30T16:30:00.000Z')]).verdict, 'kept');
});

test('a promise cannot be swapped after 30 minutes or invented for another repo', () => {
  const ctx = (when, promises = []) => ({ at: when, words: 'w', tz: 'Asia/Kolkata', repos: [{ name: 'a/open' }], state: { rows: [], promises } });
  const ask = { kind: 'stop_by', by: '00:00', when: 'tonight' };
  const first = newPromise(ask, ctx(at)).promise;
  assert.equal(first.night, '2026-12-30');
  assert.ok(newPromise(ask, ctx('2026-12-30T16:29:00.000Z', [first])).promise);
  assert.match(newPromise(ask, ctx('2026-12-30T16:31:00.000Z', [first])).error, /Already promised/);
  assert.match(newPromise({ kind: 'work_on', repo: 'nope', when: 'tonight' }, ctx(at)).error, /must be one of/);
});

test('promise, broken, clowns, excuse: the whole story over Discord', async () => {
  const file = join(dir, 'story.json');
  const opts = { user: 'a', tz: 'Asia/Kolkata', models: ['m'], file };
  const s = JSON.parse(await readFile(join(dir, 'dry.json'), 'utf8'));
  s.rows.pop();
  await writeFile(file, JSON.stringify(s));
  sent = []; asked = [];
  inbox = [
    { id: '9', author: { id: 'stranger' }, content: 'I promise nothing', timestamp: at },
    { id: '10', author: { id: 'me' }, content: 'in bed by midnight', timestamp: at },
  ];
  script = [say('accept_promise', { kind: 'stop_by', by: 'midnight', when: 'tonight', reply: 'x' }), say('accept_promise', { kind: 'stop_by', by: '00:00', when: 'tonight', reply: 'We will see.' })];
  await listen(opts);
  assert.match(sent[0].content, /We will see\.[^]*no commits after 00:00/);
  assert.deepEqual(sent[0].allowed_mentions, { users: ['me'] });
  assert.doesNotMatch(JSON.stringify(asked), /promise nothing/);

  script = [say('look_at_night'), say('knit', good), say('knit', { ...good, motif: 'clowns', note: '03:12, beta.' })];
  const row = (await knitMissing({ ...opts, now })).rows.at(-1);
  assert.deepEqual([row.motif, row.promise.verdict, row.promise.words], ['clowns', 'broken', 'in bed by midnight']);
  await postNewest(opts);
  await postNewest(opts);
  assert.equal(sent.length, 2); // posted once
  assert.match(sent[1].content, /Promise broken[^]*excuse/);

  inbox.push({ id: '11', author: { id: 'me' }, content: 'the tap was leaking', timestamp: now });
  script = []; // the model is down: the message waits
  await listen(opts);
  assert.equal(sent.length, 2);
  script = [say('pin_excuse', { reply: 'Of course it was.' })];
  const end = await listen(opts);
  assert.equal(end.rows.at(-1).promise.excuse, 'the tap was leaking');
});
