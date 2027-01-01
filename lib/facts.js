// What really happened, from public GitHub data only.
const DAY = 864e5;
const base = () => process.env.GITHUB_BASE || 'https://api.github.com';

export async function github(path) {
  const res = await fetch(base() + path, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'nani-knits' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path.split('?')[0]}`);
  return res.json();
}

export const addDays = (date, n) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

// A "night" runs from 6 AM to 6 AM, so work at 3 AM belongs to the evening before.
export function localTime(iso, tz) {
  const fmt = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'short' }).format(t);
  const t = Date.parse(iso);
  return { time: fmt(t).slice(11), night: fmt(t - DAY / 4).slice(0, 10) };
}

export async function fetchCommits(user, since, tz) {
  const q = encodeURIComponent(`author:${user} user:${user} is:public author-date:>=${since}`);
  const all = [];
  for (let page = 1; page <= 10; page++) { // shortcut: GitHub search stops at 1,000 results, split the dates if anyone commits more in a month
    const { items } = await github(`/search/commits?q=${q}&sort=author-date&order=desc&per_page=100&page=${page}`);
    all.push(...items);
    if (items.length < 100) break;
  }
  // The connector may see private work, or other people's repos. Neither may reach a public sweater.
  const own = `${user}/`.toLowerCase();
  return all.filter((c) => c.repository.private === false && c.repository.full_name.toLowerCase().startsWith(own)).map((c) => ({
    repo: c.repository.full_name,
    sha: c.sha,
    at: new Date(c.commit.author.date).toISOString(),
    message: c.commit.message.split('\n')[0].slice(0, 120),
    ...localTime(c.commit.author.date, tz),
  }));
}

export async function fetchRepos(user) {
  const repos = await github(`/users/${user}/repos?type=owner&per_page=100`);
  return repos.filter((r) => r.private === false && !r.fork && !r.archived)
    .map((r) => ({ name: r.full_name, pushed: r.pushed_at.slice(0, 10) }));
}

export function factsFor(night, commits, repos) {
  const mine = commits.filter((c) => c.night === night).sort((a, b) => a.sha < b.sha ? -1 : 1);
  return {
    night,
    commits: mine,
    late: mine.filter((c) => c.time < '06:00').map((c) => c.time).sort(),
    fixes: mine.filter((c) => /\b(fix|fixes|fixed|bug|revert|oops)\b/i.test(c.message)).length,
    neglected: repos.filter((r) => addDays(r.pushed, 30) === night),
  };
}
