# Prompt navigation for Pi Pocket

A [Pi Pocket](https://github.com/TannerMidd/pi-pocket) drop-in that jumps between your own messages in a long session.

- Two buttons by the message box step to your previous or next message.
- **Alt+↑** / **Alt+↓** in the message box do the same.
- A third button opens an outline of all your messages. Tap one to jump to it.
- While Pi works in the session, the three buttons step aside to leave room for Steer, Queue, and Stop.

Messages that machines post as user messages (subagent reports, background tasks, schedules, PiP, linked sessions) are skipped.

## What it does and does not do

- It only adds to the app's page: no tools, hooks, routes, commands, or stored data. Its server part listens for the app's `run.started` and `run.ended` events and tells the tabs, so the buttons can step aside.
- It makes no network calls. It reads messages with `pocket.messages` and jumps with `pocket.reveal`, so the server checks each person's access.
- Its browser module loads for everyone who can view a session (`access: "view"`).

Needs Pi Pocket 0.22.0 or newer.

## Install

From the gallery: Menu → **Extensions** → **Discover** → *Prompt nav*.

By hand: copy `prompt-nav.ts` and `prompt-nav.js` into `~/.pi-pocket/extensions/`, then turn on **prompt-nav** in Menu → **Extensions** (a new drop-in starts off). Reload the page.

## License

MIT
