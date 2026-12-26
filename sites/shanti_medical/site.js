// Mounts the shop's assistant inside its page. index.html loads it with:
//   <script type="module" src="site.js"></script>
// Adapted from the agentify-website template (vendor/agentify-website/templates/site.js).
import shop from "./shop.json" with { type: "json" };

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * The shop has no irreversible action of its own: a hold is confirmed in the shop's own
 * form. So DIALOGS is empty and any confirmation goes to the runtime's dialog.
 */
export class AssistantMount {
  /** The first chat message once the visitor has a key. */
  static GREETING = `Ask me what ${shop.name} has in stock. I check the live shelf, and I can hold an item for you to pick up.`;

  /** Line icons for the welcome screen's example buttons. */
  static ICONS = {
    pill: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/></svg>',
    drop: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
    file: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    scooter: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7M15 5h2l2 9M15 9h-4l-2 5"/></svg>',
    part: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 4V2M12 22v-2M4 12H2M22 12h-2"/></svg>',
    clock: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  };

  /**
   * The welcome screen's examples: icon, label and the request it sends. A null request
   * opens the prescription upload instead.
   */
  static EXAMPLES = shop.kind === "pharmacy"
    ? [
      ["pill", "Paracetamol syrup", "Do you have children's paracetamol syrup in stock?"],
      ["drop", "ORS sachets", "Do you have ORS sachets in stock?"],
      ["file", "Upload prescription", null],
      ["clock", "Opening hours", "What are your opening hours today?"],
    ]
    : [
      ["scooter", "Clutch cable", "Do you have a clutch cable for a Vayu Zip 125, 2020 model?"],
      ["part", "Air filter", "Do you have an air filter for a Vayu Zip 125, 2020 model?"],
      ["part", "Spark plug", "Do you have a spark plug for a Vayu Zip 125, 2020 model?"],
      ["clock", "Opening hours", "What are your opening hours today?"],
    ];

  /** This page's own confirmation dialogs, by irreversible action. None. */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const { App } = await import("./js/app.js");
      await App.ready;
      App.showHeld = AssistantMount.heldCard;
      AssistantMount.placeHolds(App.holds);
      App.list?.connect(() => AssistantMount.engine);
      // The welcome screen, or its setup card, says what the status line would.
      status.textContent = "";
      status.hidden = true;
      AssistantMount.placeScan();
      AssistantMount.plainHeader();
      AssistantMount.addWelcome();
      if (!AssistantMount.needsKey()) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) {
          first.textContent = AssistantMount.GREETING;
        }
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. Refresh the page to try again.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * :return: True while the chat has no AI provider to answer with.
   */
  static needsKey() {
    const engine = AssistantMount.engine;
    return !engine || (!engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo"));
  }

  /**
   * On a pharmacy's page, put the prescription upload beside the chat's text box, and its
   * panel just above it.
   */
  static placeScan() {
    const bar = document.querySelector("#agent-app .ns-inputbar");
    const scan = document.querySelector(".scan");
    const button = document.querySelector("#scan-open");
    if (!bar || !scan || !button) {
      return;
    }
    bar.insertBefore(button, bar.querySelector("#ns-send"));
    bar.before(scan);
  }

  /**
   * Put My holds behind a button in the chat's header, with the number of holds on it.
   *
   * :param holds: The page's MyHolds.
   */
  static placeHolds(holds) {
    const header = document.querySelector("#agent-app .ns-header");
    const section = document.querySelector("#my-holds");
    if (!header || !section) {
      return;
    }
    const button = document.createElement("button");
    button.id = "holds-open";
    button.type = "button";
    button.className = "ns-holds-open";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "my-holds");
    header.append(button);
    header.after(section);
    button.addEventListener("click", () => {
      section.hidden = !section.hidden;
      button.setAttribute("aria-expanded", String(!section.hidden));
    });
    holds.onCount = (count) => {
      button.textContent = `My holds (${count})`;
    };
    holds.draw();
  }

  /**
   * Show a new hold in the chat: its code, big, with when to pick it up.
   *
   * :param result: {code, until, pickup, summary} from the hold form.
   * :param saved: True when the code is also kept in My holds.
   */
  static heldCard(result, saved) {
    const msgs = document.querySelector("#ns-msgs");
    if (!msgs) {
      return;
    }
    const line = (className, text) => {
      const node = document.createElement("p");
      node.className = className;
      node.textContent = text;
      return node;
    };
    const card = document.createElement("div");
    card.className = "ns-held";
    card.setAttribute("role", "status");
    const row = document.createElement("div");
    row.className = "ns-held-code";
    const code = document.createElement("strong");
    code.textContent = result.code;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy";
    copy.setAttribute("aria-label", `Copy hold code ${result.code}`);
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(result.code);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Copy failed";
      }
    });
    row.append(code, copy);
    card.append(
      line("ns-held-title", `Held at ${shop.name}`),
      row,
      line("", result.summary),
      line("ns-held-small", `${shop.address} · Show this code at the counter.${result.note ? ` ${result.note}` : ""}`),
      line("ns-held-small", saved ? "Saved in My holds." : "Not saved on this device: write the code down."),
    );
    msgs.append(card);
    msgs.scrollTop = msgs.scrollHeight;
  }

  /**
   * Name the runtime's controls in a visitor's words, for screen readers.
   */
  static plainHeader() {
    document.querySelector("#ns-devtoggle")?.setAttribute("aria-label", "Developer view: the agents' technical trace");
    document.querySelector("#ns-msgs")?.setAttribute("aria-live", "polite");
    document.querySelector("#ns-msgs")?.setAttribute("aria-label", "Conversation");
    document.querySelector("#ns-input")?.setAttribute("aria-label", `Ask ${shop.name}`);
  }

  /**
   * Show the welcome screen in the empty chat: what to ask, and buttons that ask it.
   * With no AI provider yet, show how to connect one instead.
   */
  static addWelcome() {
    const msgs = document.querySelector("#ns-msgs");
    if (!msgs) {
      return;
    }
    if (AssistantMount.needsKey()) {
      AssistantMount.addSetup(msgs);
      return;
    }
    const box = document.createElement("div");
    box.className = "ns-welcome";
    const title = document.createElement("h2");
    title.textContent = `Ask ${shop.name}`;
    const text = document.createElement("p");
    text.textContent = "I check the live shelf and can hold an item for you. If we're out, I can ask our partner shop, after you agree.";
    const chips = document.createElement("div");
    chips.className = "ns-welcome-chips";
    for (const [icon, label, request] of AssistantMount.EXAMPLES) {
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = AssistantMount.ICONS[icon];
      button.append(label);
      button.addEventListener("click", () => (request ? AssistantMount.ask(request) : document.querySelector("#scan-open")?.click()));
      chips.append(button);
    }
    box.append(title, text, chips);
    msgs.prepend(box);
  }

  /**
   * The welcome screen before an AI provider is connected.
   *
   * :param msgs: The chat's message list.
   */
  static addSetup(msgs) {
    const settings = document.querySelector("#agent-app details.ns-settings");
    const connect = [...(settings?.querySelectorAll("button") ?? [])].find((button) => /openrouter/i.test(button.textContent));
    if (settings) {
      settings.open = false;
    }
    const box = document.createElement("div");
    box.className = "ns-welcome ns-setup";
    const title = document.createElement("h2");
    title.textContent = "Connect an AI to start";
    const text = document.createElement("p");
    text.textContent = `${shop.name}'s assistant uses an AI model. Your key stays in this browser.`;
    const main = document.createElement("button");
    main.type = "button";
    main.className = "ns-setup-main";
    main.textContent = "Connect with OpenRouter (free)";
    main.addEventListener("click", () => (connect ? connect.click() : AssistantMount.openSettings(settings)));
    const more = document.createElement("button");
    more.type = "button";
    more.className = "ns-setup-more";
    more.textContent = "Other options";
    more.addEventListener("click", () => AssistantMount.openSettings(settings));
    box.append(title, text, main, more);
    msgs.prepend(box);
  }

  /**
   * Open the AI model settings under the chat.
   *
   * :param settings: The settings element.
   */
  static openSettings(settings) {
    if (settings) {
      settings.open = true;
      settings.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  /**
   * Send a request to the chat as if the visitor typed it.
   *
   * :param text: The request.
   * :return: True when it was sent, false when the chat cannot take it yet.
   */
  static ask(text) {
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    const busy = document.querySelector('.ns-inputbar[data-turn-active="true"]');
    if (!input || !send || send.disabled || busy || AssistantMount.needsKey()) {
      return false;
    }
    input.value = text;
    send.click();
    return true;
  }

  /**
   * Every confirmation goes to the runtime's dialog, which names the origin that runs it.
   *
   * :param items: The actions waiting for confirmation.
   * :return: True when the visitor confirms.
   */
  static async review(items) {
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, before contacting a partner shop.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows.
   * :return: The card's answer: "allow", "always" or "decline".
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card for screen readers, and focus its title unless the
   * visitor is typing in the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Put focus back in the chat input when it fell to the page body.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the mount.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
