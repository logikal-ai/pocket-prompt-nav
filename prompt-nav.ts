/**
 * Prompt navigation: buttons, keys, and an outline that jump between your own messages in a long session.
 * It only adds to the app: no tools, routes, or stored data. It reads messages with `pocket.messages` and jumps with
 * `pocket.reveal`, so the server checks each person's access.
 */
import type { Host, Web } from "./_pocket.d.ts";

export default function createPromptNav(_host: Host, web: Web) {
    // Everyone who sees every session can use it; `pocket.messages` still checks access per session.
    web.client("prompt-nav.js", { access: "view" });
}
