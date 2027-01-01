// One channel, one grandchild. Messages from anyone else are ignored.
async function call(path, body) {
  const res = await fetch(`${process.env.DISCORD_BASE}/channels/${process.env.DISCORD_CHANNEL}/messages${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', 'user-agent': 'DiscordBot (https://github.com/BinaryBhakti/nani-knits, 1.0)' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Discord ${res.status}`);
  return res.json();
}

export async function unread(cursor) {
  const all = await call(`?limit=50&after=${cursor}`);
  return all.filter((m) => m.author.id === process.env.DISCORD_OWNER && m.content.trim())
    .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1))
    .map((m) => ({ id: m.id, at: new Date(m.timestamp).toISOString(), text: m.content.slice(0, 500) }));
}

export const send = (text) => call('', {
  content: `<@${process.env.DISCORD_OWNER}> ${text}`.slice(0, 2000),
  allowed_mentions: { users: [process.env.DISCORD_OWNER] }, // she can never ping a whole server
});
