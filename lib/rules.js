import { MOTIFS, ORNAMENTS, YARNS } from '../public/pattern.js';

// Which motifs the facts have earned. Nani chooses among these; she cannot knit an owl for an early night.
export function earned(f) {
  if (f.promise) { // a judged promise decides the row
    const { verdict, proof, text } = f.promise;
    return verdict === 'kept' ? { crowns: `promise kept: ${text}` } : { clowns: `promise broken: ${text}, but there was ${proof}` };
  }
  const out = {};
  const n = f.commits.length;
  if (f.neglected.length) out.holes = `${f.neglected[0].name} reached 30 days without a single push`;
  if (f.late.length) out.owls = `${f.late.length} commit(s) after midnight, the latest at ${f.late.at(-1)}`;
  if (n >= 10) out.reindeer = `${n} commits in one day, pulling like a reindeer`;
  if (f.fixes) out.bugs = `${f.fixes} commit(s) about fixing something`;
  if (n === 0) out.sleep = 'no public commits, a day of rest';
  if (n > 0 && !f.late.length) out.chai = `${n} commit(s), all at a decent hour`;
  if (n > 0) out.elephants = `${n} commit(s) to remember`;
  if (n > 0 && f.night.slice(5) >= '12-15') out.trees = 'commits in the holidays';
  return out;
}

export function problems(p, f, last) {
  const ok = earned(f);
  const bad = [];
  if (!Object.hasOwn(MOTIFS, p.motif)) bad.push(`motif must be one of: ${Object.keys(ok).join(', ')}`);
  else if (!ok[p.motif]) bad.push(`"${p.motif}" was not earned tonight. Earned: ${Object.keys(ok).join(', ')}`);
  for (const k of ['yarn_a', 'yarn_b']) if (!Object.hasOwn(YARNS, p[k])) bad.push(`${k} must be one of: ${Object.keys(YARNS).join(', ')}`);
  if (last && p.motif === last.motif && Object.keys(ok).length > 1) bad.push(`You knitted ${last.motif} last night. Pick another earned motif.`);
  if (last && p.yarn_a === last.yarn_a && p.yarn_b === last.yarn_b) bad.push('Same yarns as last night. Change them.');
  if (p.yarn_a === p.yarn_b) bad.push('yarn_a and yarn_b must differ');
  if (!ORNAMENTS.includes(p.ornament)) bad.push(`ornament must be one of: ${ORNAMENTS.join(', ')}`);
  return bad;
}

// Used for catching up on old nights, and when no model answers.
export function plainRow(f, rows) {
  const ok = Object.keys(earned(f));
  const last = (m) => rows.findLastIndex((r) => r.motif === m);
  const motif = ok.sort((a, b) => last(a) - last(b))[0];
  const yarns = Object.keys(YARNS);
  const i = rows.length;
  return { motif, yarn_a: yarns[(i * 3) % 10], yarn_b: yarns[(i * 3 + 4) % 10], ornament: ORNAMENTS[i % 5] };
}
