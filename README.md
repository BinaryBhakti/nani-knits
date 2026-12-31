# Nani Knits

**A grandma agent that lives on a Fly.io Sprite. Every night she reads what you did on GitHub and knits one more row of a hideous sweater.**

She never stops, so the sweater only gets longer. She also pins a note to the row, because she has opinions about your 3 AM commits.

![The hem of the sweater, with reindeer, bugs and googly eyes, and Nani's note beside it](docs/page.png)

## How she works

1. At 6:05 each morning a Sprite automation wakes her.
2. She looks at the night's commits through the **GitHub connector**, opens one that interests her, and reads her notebook.
3. She picks a pattern, two clashing yarns and an ornament, writes in her notebook, and pins a note. The model is called through the **OpenRouter connector**.
4. The Sprite goes back to sleep. The sweater and notebook stay on its disk.

She chooses, but she cannot make things up. Code checks every row and sends it back if it is wrong:

| Pattern | Only allowed when |
|---|---|
| Owls | You committed between midnight and 6 AM |
| Holes | A repo reached 30 days without a push |
| Reindeer | 10 or more commits in a day |
| Bugs | A commit message mentions a fix |
| Zs | No public commits |
| Trees | Commits from 15 to 31 December |
| Chai | Commits, none after midnight |
| Elephants | Any commits at all |

A note with a number she never saw is sent back too, as is repeating last night's yarns.

## Why a Sprite

She needs a disk that remembers, a clock that wakes her, and no reason to run in between. Neither API key is on the Sprite: the connectors add them outside it.

## Privacy

The page is public, so she uses only public repos that you own. Private work and other people's repos are filtered out in code, even if the connector can see them, and a test checks it. Emails are never stored.

## Run it on your computer

Node 22 or newer. There is nothing to install.

```sh
cp .env.example .env     # set NANI_USER; LLM_BASE can be any OpenAI-compatible server, such as Ollama
npm run knit             # casts on with the last 30 nights
npm start                # http://localhost:8080
npm test
```

The first 27 nights follow plain rules, and she knits the last 3 herself. If no model answers, she falls back to the plain rules and the page says so.

## Limits

- GitHub's search can take a while to list new commits. A commit indexed after 6:05 is missed.
- The number check catches invented numbers, not every wrong sentence.
- Free models are rate limited, so some nights may have no note.

MIT licence. Built during Fly.io Hack-mas, on 1 January 2027, with Claude Code.
