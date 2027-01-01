// Runs every 10 minutes: answer messages, knit any finished night, post the newest row.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { send, unread } from './lib/discord.js';
import { addDays, factsFor, fetchCommits, fetchRepos, localTime } from './lib/facts.js';
import { answerNani, askNani } from './lib/nani.js';
import { describe, judge } from './lib/promises.js';
import { earned, plainRow } from './lib/rules.js';
import { GOLD } from './public/pattern.js';

const FIRST_NIGHTS = 30; // how far back she casts on
const AGENT_NIGHTS = 3; // older missed nights use the plain rules, to spare the free model

async function load(file, user) {
  let state = { user, rows: [], notebook: [] };
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e; // a damaged sweater must not be overwritten
  }
  if (state.user !== user) throw new Error(`This sweater belongs to ${state.user}`);
  return { promises: [], cursor: '0', tries: 0, ...state };
}

async function save(file, state) {
  await writeFile(`${file}.tmp`, JSON.stringify(state, null, 1));
  await rename(`${file}.tmp`, file);
}

async function firstToAnswer(models, job) {
  for (const model of models) {
    try {
      return await job(model);
    } catch (e) {
      console.error(e.message);
    }
  }
}

export async function listen({ user, tz, models, file }) {
  const state = await load(file, user);
  const messages = await unread(state.cursor);
  if (!messages.length) return state;
  const repos = await fetchRepos(user);
  for (const m of messages) {
    const out = await firstToAnswer(models, (model) => answerNani(model, m, { state, repos, tz }));
    if (!out && ++state.tries < 3) { // try this message again next time, then give up on it
      await save(file, state);
      return state;
    }
    if (out?.promise) {
      state.promises = [...state.promises.filter((p) => p.night !== out.promise.night), out.promise];
    }
    if (out?.excuseFor) state.rows.find((r) => r.night === out.excuseFor).promise.excuse = m.text.slice(0, 200);
    state.cursor = m.id;
    state.tries = 0;
    await save(file, state); // before sending, so a failed send cannot make her record anything twice
    const noted = out?.promise ? `\n**Written down for ${out.promise.night}:** ${describe(out.promise)}. You can change it for 30 minutes.` : '';
    await send(out ? out.reply + noted : 'My hearing aid is off, beta. Say that again later.');
  }
  return state;
}

export async function knitMissing({ user, tz, models, file, now = new Date().toISOString() }) {
  const state = await load(file, user);
  const target = addDays(localTime(now, tz).night, -1);
  let night = state.rows.length ? addDays(state.rows.at(-1).night, 1) : addDays(target, 1 - FIRST_NIGHTS);
  if (night > target) return state;
  const [commits, repos] = await Promise.all([fetchCommits(user, addDays(night, -1), tz), fetchRepos(user)]);

  for (; night <= target; night = addDays(night, 1)) {
    const facts = factsFor(night, commits, repos);
    const promised = state.promises.find((p) => p.night === night);
    if (promised) facts.promise = { text: describe(promised), words: promised.words, ...judge(promised, commits) };
    const out = night > addDays(target, -AGENT_NIGHTS)
      && await firstToAnswer(models, (model) => askNani(model, facts, state));
    const row = out ? out.row : plainRow(facts, state.rows);
    if (out) state.notebook.push(...out.newLines);
    if (facts.promise?.verdict === 'kept') Object.assign(row, { yarn_a: 'tinsel red', yarn_b: GOLD[0] });
    state.rows.push({
      night, ...row,
      why: earned(facts)[row.motif],
      promise: facts.promise,
      commits: facts.commits.length,
      late: facts.late.length,
      repos: [...new Set(facts.commits.map((c) => c.repo))],
    });
    state.promises = state.promises.filter((p) => p.night > night);
    await save(file, state);
    console.log(night, row.motif, row.model ?? 'plain rules');
  }
  return state;
}

export async function postNewest({ user, file, page }) {
  const state = await load(file, user);
  const row = state.rows.at(-1);
  if (!row || state.posted === row.night) return;
  const p = row.promise;
  const ask = state.promises.length ? '' : '\nWhat do you promise me for tonight? A time to stop, a repo to work on, or a day off.';
  await send([
    row.note ?? `Tonight's row is ${row.motif}: ${row.why}.`,
    p && `**Promise ${p.verdict}:** ${p.text}. Proof: ${p.proof}.`,
    p?.verdict === 'broken' && 'The clowns are on the sweater. What is your excuse?',
    page && `<${page}>`,
  ].filter(Boolean).join('\n') + ask);
  state.posted = row.night;
  await save(file, state);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { NANI_USER: user, NANI_TZ: tz = 'Asia/Kolkata', LLM_MODELS = '', NANI_PAGE: page, DISCORD_BASE } = process.env;
  if (!/^[a-z\d-]{1,39}$/i.test(user ?? '')) throw new Error('Set NANI_USER to a GitHub username');
  await mkdir('data', { recursive: true });
  const options = { user, tz, page, models: LLM_MODELS.split(',').filter(Boolean), file: 'data/sweater.json' };
  const attempt = (job) => job(options).catch((e) => { console.error(e.message); process.exitCode = 1; }); // Discord being down must not stop the knitting
  if (DISCORD_BASE) await attempt(listen);
  await attempt(knitMissing);
  if (DISCORD_BASE) await attempt(postNewest);
}
