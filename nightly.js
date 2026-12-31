// Runs every morning at 6:05 and knits every finished night that is missing.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { addDays, factsFor, fetchCommits, fetchRepos, localTime } from './lib/facts.js';
import { earned, plainRow } from './lib/rules.js';
import { askNani } from './lib/nani.js';

const FIRST_NIGHTS = 30; // how far back she casts on
const AGENT_NIGHTS = 3; // older missed nights use the plain rules, to spare the free model

export async function knitMissing({ user, tz, models, file, now = new Date().toISOString() }) {
  let state = { user, rows: [], notebook: [] };
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e; // a damaged sweater must not be overwritten
  }
  if (state.user !== user) throw new Error(`This sweater belongs to ${state.user}`);

  const target = addDays(localTime(now, tz).night, -1);
  let night = state.rows.length ? addDays(state.rows.at(-1).night, 1) : addDays(target, 1 - FIRST_NIGHTS);
  if (night > target) return state;
  const [commits, repos] = await Promise.all([fetchCommits(user, addDays(night, -1), tz), fetchRepos(user)]);

  for (; night <= target; night = addDays(night, 1)) {
    const facts = factsFor(night, commits, repos);
    let row;
    if (night > addDays(target, -AGENT_NIGHTS)) {
      for (const model of models) {
        try {
          const out = await askNani(model, facts, state);
          row = out.row;
          state.notebook.push(...out.newLines);
          break;
        } catch (e) {
          console.error(night, e.message);
        }
      }
    }
    row ??= plainRow(facts, state.rows);
    state.rows.push({
      night, ...row,
      why: earned(facts)[row.motif],
      commits: facts.commits.length,
      late: facts.late.length,
      repos: [...new Set(facts.commits.map((c) => c.repo))],
    });
    await writeFile(`${file}.tmp`, JSON.stringify(state, null, 1));
    await rename(`${file}.tmp`, file);
    console.log(night, row.motif, row.model ?? 'plain rules');
  }
  return state;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { NANI_USER: user, NANI_TZ: tz = 'Asia/Kolkata', LLM_MODELS = '' } = process.env;
  if (!/^[a-z\d-]{1,39}$/i.test(user ?? '')) throw new Error('Set NANI_USER to a GitHub username');
  await mkdir('data', { recursive: true });
  await knitMissing({ user, tz, models: LLM_MODELS.split(',').filter(Boolean), file: 'data/sweater.json' });
}
