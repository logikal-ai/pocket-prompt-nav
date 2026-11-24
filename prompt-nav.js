// Prompt navigation's browser module. Two buttons by the message box step to your previous or next message, a third
// opens an outline of all your messages, and Alt+↑ / Alt+↓ in the message box step too. The jumps use
// `pocket.reveal`, which loads earlier history first when the transcript does not have it yet.
//
// The app tells modules nothing about where the transcript is scrolled. So "previous" counts from the message the
// module last jumped to, not from what is on screen. The outline button's badge shows that place ("3/12").
//
// While Pi works in the open session, the app puts Steer, Queue, and Stop in the same row. The three buttons then go,
// to leave them room, and come back when the run ends. The server module sends `run` events for this. A tab that opens
// while Pi already works does not know it yet, so it shows the buttons until the next event. The keys and the outline
// in the menu and the launcher stay all the time.

export const pocketApi = 1;

const UP = "M6 15l6-6 6 6";
const DOWN = "M6 9l6 6 6-6";
const LIST = "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01";

/** Stop reading after this many messages: 50 pages of 200. */
const MAX_MESSAGES = 10000;

/**
 * Messages that machines put in the transcript as user messages: subagent reports, background tasks, schedules,
 * PiP, linked sessions, webhooks, and watches. They are not what a person typed, so the module skips them.
 */
const MACHINE = /^\s*\[(subagent |background\]|scheduled\]|report\]|via )/i;

/** Whether a person typed this message. */
function typed(message) {
    return !MACHINE.test(message.text);
}

export default function setup(pocket) {
    const { html, useEffect, useMemo, useState, Loader } = pocket;

    // The place in the open session: the id of the message last jumped to, or null for "below the newest".
    let conversation = pocket.conversationId();
    let cursor = null;
    // The newest message when the module last looked. A new one resets the place to the bottom.
    let newest = null;
    let busy = false;
    // The outline button while it shows, and its badge, kept while the buttons are away.
    let outline = null;
    let badge = null;

    /** All of the people's messages in the open session, oldest first, or null when another session opened. */
    async function readAll(signal) {
        const asked = pocket.conversationId();

        if (asked === null) {
            return null;
        }

        for (let attempt = 0; attempt < 2; attempt++) {
            const pages = [];
            let before = null;
            let count = 0;

            try {
                do {
                    const page = await pocket.messages({ before, limit: 200, signal });

                    if (page.conversationId !== asked || pocket.conversationId() !== asked) {
                        return null;
                    }

                    pages.unshift(page.messages);
                    count += page.messages.length;
                    before = page.before;
                } while (before !== null && count < MAX_MESSAGES);

                return pages.flat().filter(typed);
            } catch (failure) {
                // A stale cursor (a compaction while reading): read again from the newest, once.
                if (failure?.status === 409 && attempt === 0) {
                    continue;
                }

                throw failure;
            }
        }

        return null;
    }

    /** Fit the place to a fresh list: drop it when the message is gone or a new one came. */
    function settle(list) {
        const last = list.at(-1)?.id ?? null;

        if (newest !== null && last !== newest) {
            cursor = null;
        }

        newest = last;

        const index = cursor === null ? -1 : list.findIndex((message) => message.id === cursor);

        if (index === -1) {
            cursor = null;
        }

        return index;
    }

    function showPlace(index, total) {
        badge = index >= 0 && total > 0 ? `${index + 1}/${total}` : null;
        outline?.update({ badge });
    }

    async function jump(message, index, total) {
        const shown = await pocket.reveal(message.id);

        if (shown) {
            cursor = message.id;
            showPlace(index, total);
        }

        return shown;
    }

    /** Step one message back (-1) or forward (+1) from the place. */
    async function step(direction) {
        if (busy) {
            return;
        }

        if (pocket.conversationId() === null) {
            pocket.notify("info", "Open a session first.");

            return;
        }

        busy = true;

        try {
            const list = await readAll();

            if (list === null) {
                return;
            }

            if (list.length === 0) {
                pocket.notify("info", "This session has no messages from people yet.");

                return;
            }

            const index = settle(list);
            let target;

            if (direction < 0) {
                target = index === -1 ? list.length - 1 : index - 1;

                if (target < 0) {
                    pocket.notify("info", "This is the first message.");

                    return;
                }
            } else {
                if (index === -1) {
                    pocket.notify("info", "No newer message. Use ↑ to go back.");

                    return;
                }

                target = index + 1;

                if (target >= list.length) {
                    pocket.notify("info", "This is the newest message.");

                    return;
                }
            }

            // A message the transcript cannot show (one of a forked or compacted part): try the next one along.
            for (
                let tries = 0;
                target >= 0 && target < list.length && tries < 5;
                tries++, target += direction
            ) {
                if (await jump(list[target], target, list.length)) {
                    return;
                }

                if (pocket.conversationId() !== conversation) {
                    return;
                }
            }

            pocket.notify("warning", "Could not show that message.");
        } catch (failure) {
            pocket.notify("error", `Could not read the messages: ${failure?.message ?? failure}`);
        } finally {
            busy = false;
        }
    }

    function when(at) {
        if (at === null) {
            return "";
        }

        const date = new Date(at);
        const today = new Date().toDateString() === date.toDateString();

        return today
            ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : date.toLocaleString([], {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
              });
    }

    /** The outline: every message from people, oldest first, with a filter. A tap jumps to one. */
    function Outline({ close }) {
        const [list, setList] = useState(null);
        const [error, setError] = useState(null);
        const [filter, setFilter] = useState("");

        useEffect(() => {
            const stop = new AbortController();

            readAll(stop.signal).then(
                (messages) => {
                    if (messages === null) {
                        close();

                        return;
                    }

                    settle(messages);
                    setList(messages);
                },
                (failure) => {
                    if (!stop.signal.aborted) {
                        setError(failure?.message ?? String(failure));
                    }
                },
            );

            return () => stop.abort();
        }, []);

        // The newest messages at the bottom, as in the transcript: start there.
        const listRef = pocket.useRef(null);

        pocket.useLayoutEffect(() => {
            const element = listRef.current;

            if (element && filter === "") {
                const current = element.querySelector("[data-current]");

                if (current) {
                    current.scrollIntoView({ block: "center" });
                } else {
                    element.scrollTop = element.scrollHeight;
                }
            }
        }, [list]);

        const shown = useMemo(() => {
            if (!list) {
                return [];
            }

            const words = filter.trim().toLowerCase();
            const all = list.map((message, index) => ({ message, index }));

            return words === ""
                ? all
                : all.filter(({ message }) => message.text.toLowerCase().includes(words));
        }, [list, filter]);

        if (error) {
            return html`<div class="error-box">${error}</div>`;
        }

        if (list === null) {
            return html`<${Loader} label="Reading your messages" />`;
        }

        if (list.length === 0) {
            return html`<p class="muted">This session has no messages from people yet.</p>`;
        }

        const pick = async (message, index) => {
            const shown = await jump(message, index, list.length);

            if (!shown) {
                pocket.notify("warning", "Could not show that message.");
            }
        };

        return html`<div style="display:flex;flex-direction:column;gap:8px;min-height:0">
            <input
                type="search"
                placeholder="Filter ${list.length} messages"
                value=${filter}
                onInput=${(event) => setFilter(event.currentTarget.value)}
                style="width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);font:inherit"
            />
            <div
                ref=${listRef}
                style="display:flex;flex-direction:column;gap:2px;max-height:65vh;overflow-y:auto"
            >
                ${
                    shown.length === 0
                        ? html`<p class="muted small">No message has these words.</p>`
                        : shown.map(
                              ({ message, index }) =>
                                  html`<button
                                      key=${message.id}
                                      data-current=${message.id === cursor ? "" : undefined}
                                      onClick=${() => void pick(message, index)}
                                      style="display:flex;flex:none;gap:10px;align-items:flex-start;text-align:left;width:100%;height:auto;padding:10px 8px;border:0;border-radius:8px;background:${
                                          message.id === cursor ? "var(--card)" : "transparent"
                                      };color:var(--text);font:inherit;cursor:pointer;min-height:44px"
                                  >
                                      <span
                                          class="muted small mono"
                                          style="flex:none;min-width:2.5em;text-align:right"
                                          >${index + 1}</span
                                      >
                                      <span
                                          style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"
                                      >
                                          <span
                                              style="display:-webkit-box;line-height:1.35;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word"
                                              >${message.text.trim() || "(attachment)"}</span
                                          >
                                          <span class="muted small" style="display:block"
                                              >${[message.by?.name, when(message.at)].filter(Boolean).join(" · ")}</span
                                          >
                                      </span>
                                  </button>`,
                          )
                }
            </div>
        </div>`;
    }

    pocket.sheet({ id: "outline", title: "Your messages", component: Outline });

    // By the message box, so they show on a phone too (the top bar drops module buttons there). They go while Pi works
    // in the open session: see the comment at the top.
    let buttons = [];
    // Sessions where Pi works now, as the `run` events since this tab loaded tell.
    const working = new Set();

    function showButtons() {
        const hide = working.has(pocket.conversationId());

        if (hide && buttons.length > 0) {
            for (const button of buttons) {
                button.remove();
            }

            buttons = [];
            outline = null;
        } else if (!hide && buttons.length === 0) {
            outline = null;
            buttons = [
                pocket.composerButton({
                    id: "prev",
                    title: "Previous message (Alt+↑)",
                    iconPath: UP,
                    run: () => step(-1),
                }),
                pocket.composerButton({
                    id: "next",
                    title: "Next message (Alt+↓)",
                    iconPath: DOWN,
                    run: () => step(1),
                }),
                pocket.composerButton({
                    id: "outline",
                    title: "All your messages",
                    iconPath: LIST,
                    sheet: "outline",
                    badge,
                }),
            ];
            outline = buttons[2];
        }
    }

    showButtons();

    pocket.on("run", (data) => {
        if (typeof data?.conversationId !== "number") {
            return;
        }

        if (data.busy) {
            working.add(data.conversationId);
        } else {
            working.delete(data.conversationId);
        }

        showButtons();
    });

    // A tab in the background, such as a phone's, can lose events: the app does not keep them. So when the tab shows
    // again, forget what it knew, and show the buttons until the next event. Shown is how the module was before.
    function onVisible() {
        if (document.visibilityState === "visible" && working.size > 0) {
            working.clear();
            showButtons();
        }
    }

    document.addEventListener("visibilitychange", onVisible);
    pocket.onDispose(() => document.removeEventListener("visibilitychange", onVisible));

    pocket.composerKey({
        id: "prev",
        keys: "Alt+ArrowUp",
        label: "Jump to the previous message from people",
        run: (box) => (box.where === "session" ? void step(-1) : false),
    });
    pocket.composerKey({
        id: "next",
        keys: "Alt+ArrowDown",
        label: "Jump to the next message from people",
        run: (box) => (box.where === "session" ? void step(1) : false),
    });

    pocket.launcher({
        id: "outline",
        label: "Your messages in this session",
        detail: "outline: jump to one",
        iconPath: LIST,
        keywords: ["prompts", "outline", "jump", "previous"],
        sheet: "outline",
    });
    pocket.menu({ id: "outline", label: "Your messages", group: "session", sheet: "outline" });

    pocket.onConversation((id) => {
        if (id !== conversation) {
            conversation = id;
            cursor = null;
            newest = null;
            showPlace(-1, 0);
            showButtons();
        }
    });
}
