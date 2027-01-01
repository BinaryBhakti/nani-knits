// Promises GitHub can prove. Code decides the verdict; the model never does.
import { addDays, localTime } from './facts.js';

const sinceSix = (hm) => { const [h, m] = hm.split(':').map(Number); return (h * 60 + m + 1080) % 1440; }; // the night starts at 6 AM

export const describe = (p) => ({
  stop_by: `no commits after ${p.by}`,
  work_on: `some work on ${p.repo}`,
  day_off: 'no commits at all',
})[p.kind];

export function newPromise({ kind, by, repo, when }, { at, words, tz, repos, state }) {
  if (!['stop_by', 'work_on', 'day_off'].includes(kind)) return { error: 'kind must be stop_by, work_on or day_off.' };
  if (!['tonight', 'tomorrow'].includes(when)) return { error: 'when must be tonight or tomorrow.' };
  if (kind === 'stop_by' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(by ?? '')) return { error: 'by must be a 24-hour time such as 00:00.' };
  const match = repos.find((r) => [r.name, r.name.split('/')[1]].some((n) => n.toLowerCase() === String(repo).toLowerCase()));
  if (kind === 'work_on' && !match) return { error: `repo must be one of: ${repos.map((r) => r.name.split('/')[1]).join(', ')}` };
  const today = localTime(at, tz).night;
  const night = when === 'tonight' ? today : addDays(today, 1);
  if (state.rows.some((r) => r.night === night)) return { error: 'That night is already knitted.' };
  const old = state.promises.find((p) => p.night === night);
  if (old && Date.parse(at) - Date.parse(old.at) > 30 * 60_000) return { error: `Already promised ${describe(old)}. It can only be changed within 30 minutes.` };
  return { promise: { night, kind, ...(kind === 'stop_by' && { by }), ...(kind === 'work_on' && { repo: match.name }), words, at } };
}

export function judge(p, commits) {
  const after = commits.filter((c) => c.night === p.night && c.at > p.at).sort((a, b) => a.at < b.at ? -1 : 1);
  const say = (c) => `${c.time} in ${c.repo}`;
  if (p.kind === 'work_on') {
    const hit = after.find((c) => c.repo === p.repo);
    return { verdict: hit ? 'kept' : 'broken', proof: hit ? `a commit at ${say(hit)}` : `no commits in ${p.repo} after the promise` };
  }
  const bad = after.filter((c) => p.kind === 'day_off' || sinceSix(c.time) >= sinceSix(p.by)).at(-1);
  return { verdict: bad ? 'broken' : 'kept', proof: bad ? `a commit at ${say(bad)}` : 'no public commits that break it' };
}
