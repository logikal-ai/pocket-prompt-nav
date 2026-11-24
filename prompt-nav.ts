/**
 * Prompt navigation: buttons, keys, and an outline that jump between your own messages in a long session.
 * It only adds to the app: no tools, routes, or stored data. It reads messages with `pocket.messages` and jumps with
 * `pocket.reveal`, so the server checks each person's access. While Pi works in a session, its buttons step aside for
 * Steer, Queue, and Stop.
 */
import type { Host, Web } from "./_pocket.d.ts";

export default function createPromptNav(host: Host, web: Web) {
    // Everyone who sees every session can use it; `pocket.messages` still checks access per session.
    web.client("prompt-nav.js", { access: "view" });

    // Tell the tabs when Pi starts or stops working in a session, so the buttons can make room. A subagent's run is not
    // the session's own: the session's row does not change for it. `conversationId` in the data sends each event only
    // to the people who see that session.
    if (typeof host.on !== "function") {
        return;
    }

    web.onDispose(
        host.on("run.started", ({ conversationId, session }) => {
            if (conversationId === session) {
                web.send("run", { conversationId, busy: true });
            }
        }),
    );
    web.onDispose(
        host.on("run.ended", ({ conversationId, session }) => {
            if (conversationId === session) {
                web.send("run", { conversationId, busy: false });
            }
        }),
    );
}
