// Mounts the NearShelf assistant inside the page. index.html loads it with:
//   <script type="module" src="site.js"></script>
// Adapted from the agentify-website template (vendor/agentify-website/templates/site.js).
import { App } from "./js/app.js";
import { ShopClock } from "./js/shop-clock.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. NearShelf has no irreversible action of its own: a hold is
 * confirmed in the shop's own window, so DIALOGS is empty and every confirmation goes to
 * the runtime's dialog, which names the shop's origin.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Tell me what you need, like a medicine or a vehicle part. I'll ask nearby shops that are open, compare their answers and help you hold it for pickup.";

  /**
   * This page's own confirmation dialogs, by irreversible action. NearShelf has none.
   */
  static DIALOGS = {};

  /** The shops asked in this turn, by trace span: {line, category}. */
  static checks = new Map();

  /**
   * How long a request just sent counts as starting. The chat checks its model before the
   * turn begins, and a second click in that time would start a second turn.
   */
  static SEND_GRACE_MS = 4000;

  /**
   * Until when (epoch ms) the last request sent from the page counts as starting.
   */
  static sentUntil = 0;

  /**
   * Boot the runtime, report the result in the status line, and let the page's search
   * form hand requests to the chat.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  /**
   * Put the prescription upload beside the chat's text box, and open its panel just above it.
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
    AssistantMount.placeHolds();
    AssistantMount.placeDetails();
    AssistantMount.plainHeader();
    AssistantMount.addWelcome();
  }

  /**
   * Line icons, drawn in the text color, for the welcome examples.
   */
  static ICONS = {
    pill: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/></svg>',
    drop: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
    file: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    scooter: '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7M15 5h2l2 9M15 9h-4l-2 5"/></svg>',
  };

  /**
   * Put Your details (your spot, demo time, vehicle, list) behind the place chip in the chat
   * header: the agent reads them, so they belong one tap from the chat.
   */
  static placeDetails() {
    const header = document.querySelector("#agent-app .ns-header");
    const section = document.querySelector("#details");
    const spot = document.querySelector("#spot-select");
    if (!header || !section) {
      return;
    }
    const chip = document.createElement("button");
    chip.id = "details-open";
    chip.type = "button";
    chip.className = "ns-place-chip";
    chip.setAttribute("aria-expanded", "false");
    chip.setAttribute("aria-controls", "details-pop");
    const pop = document.createElement("div");
    pop.id = "details-pop";
    pop.className = "ns-holds-pop";
    pop.hidden = true;
    pop.append(section);
    // The place chip and its popover live on the banner, above the chat.
    const slot = document.querySelector("#banner-place");
    if (slot) {
      slot.append(chip, pop);
    } else {
      header.querySelector(".ns-title")?.after(chip);
      (document.querySelector("#holds-pop") ?? header).after(pop);
    }
    chip.addEventListener("click", () => {
      pop.hidden = !pop.hidden;
      chip.setAttribute("aria-expanded", String(!pop.hidden));
    });
    // It floats over the chat, so a click outside it or Escape closes it.
    const close = () => {
      pop.hidden = true;
      chip.setAttribute("aria-expanded", "false");
    };
    document.addEventListener("click", (event) => {
      if (!pop.hidden && !pop.contains(event.target) && !chip.contains(event.target)) {
        close();
      }
    });
    pop.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        close();
        chip.focus();
      }
    });
    const label = () => {
      const name = spot?.selectedOptions?.[0]?.textContent?.trim();
      chip.innerHTML = '<svg class="ns-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
      chip.append(name ? `${name.split(",")[0]} ▾` : "Your place ▾");
      chip.setAttribute("aria-label", `Your details${name ? `: ${name}` : ""}`);
    };
    label();
    spot?.addEventListener("change", label);
    if (spot) {
      new MutationObserver(label).observe(spot, { childList: true });
    }
    document.querySelector('.topnav a[href="#details"]')?.addEventListener("click", (event) => {
      event.preventDefault();
      pop.hidden = false;
      chip.setAttribute("aria-expanded", "true");
      chip.focus();
    });
  }

  /**
   * Shopper words in the chat header: name the controls the CSS turns into icons, and label
   * the chat and its buttons for screen readers.
   */
  static plainHeader() {
    const dev = document.querySelector("#ns-devtoggle");
    dev?.setAttribute("aria-label", "Developer view: the agents' technical trace");
    document.querySelector("#ns-msgs")?.setAttribute("aria-live", "polite");
    document.querySelector("#ns-msgs")?.setAttribute("aria-label", "Conversation");
    document.querySelector("#ns-input")?.setAttribute("aria-label", "Ask for a medicine or part");
    document.querySelector("#ns-send")?.setAttribute("aria-label", "Send");
  }

  /**
   * Put My holds behind a "My holds (N)" button in the chat header, so hold codes stay one
   * tap away after a new chat or a reload.
   */
  static placeHolds() {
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
    button.setAttribute("aria-controls", "holds-pop");
    const pop = document.createElement("div");
    pop.id = "holds-pop";
    pop.className = "ns-holds-pop";
    pop.hidden = true;
    pop.append(section);
    header.append(button);
    header.after(pop);
    button.addEventListener("click", () => {
      pop.hidden = !pop.hidden;
      button.setAttribute("aria-expanded", String(!pop.hidden));
    });
    const count = () => {
      button.textContent = `My holds (${document.querySelectorAll("#holds > li").length})`;
    };
    count();
    new MutationObserver(count).observe(document.querySelector("#holds"), { childList: true });
  }

  /**
   * Show a hold the shop confirmed as a card: the code to show at the counter, where and by
   * when to pick it up.
   *
   * :param place: The directory's place.
   * :param result: The shop's request_hold result.
   * :param line: App.page.heardHold's line, which says whether the code was saved.
   */
  static heldCard(place, result, line) {
    const box = document.querySelector("#ns-msgs");
    if (!box) {
      return;
    }
    document.querySelector("#hold-offers")?.remove();
    const card = document.createElement("div");
    card.className = "ns-held";
    card.setAttribute("role", "status");
    const title = document.createElement("p");
    title.className = "ns-held-title";
    title.textContent = `Held at ${place.name}`;
    const row = document.createElement("div");
    row.className = "ns-held-code";
    const code = document.createElement("strong");
    code.textContent = String(result.code ?? "");
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy";
    copy.setAttribute("aria-label", `Copy hold code ${code.textContent}`);
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Copy failed";
      }
    });
    row.append(code, copy);
    const when = document.createElement("p");
    const by = result.pickup || result.until;
    when.textContent = by ? `Pick up by ${by}` : "Pick up soon";
    const where = document.createElement("p");
    where.className = "ns-held-small";
    where.textContent = [place.address, "Show this code at the counter."].filter(Boolean).join(" · ");
    const saved = document.createElement("p");
    saved.className = "ns-held-small";
    saved.textContent = line.includes("Saved in My holds") ? "Saved in My holds." : "Not saved on this device: write the code down.";
    card.append(title, row, when, where, saved);
    box.append(card);
    box.scrollTop = box.scrollHeight;
  }

  /**
   * True when pharmacies answered the visitor's medicines and none could give any.
   *
   * :return: Whether to show the no-stock card.
   */
  static noStock() {
    const checks = [...(AssistantMount.checks?.values() ?? [])];
    return checks.length > 0 && checks.every((check) => check.category === "pharmacy" && check.done)
      && App.page.needs.length > 0 && !App.page.supplies.some((supply) => supply.canGive > 0);
  }

  /**
   * Say plainly that no shop had it, with what to do next.
   */
  static noStockCard() {
    const box = document.querySelector("#ns-msgs");
    if (!box) {
      return;
    }
    const card = document.createElement("div");
    card.className = "ns-nostock";
    card.setAttribute("role", "status");
    const names = App.page.needs.map((need) => need.name).join(", ");
    const shops = AssistantMount.checks.size;
    const text = document.createElement("p");
    text.textContent = `No shop we checked has ${names} right now. Checked ${shops} ${shops === 1 ? "shop" : "shops"}.`;
    const actions = document.createElement("div");
    actions.className = "ns-nostock-actions";
    const wider = document.createElement("button");
    wider.type = "button";
    wider.textContent = "Include closed shops";
    wider.addEventListener("click", () => AssistantMount.ask(`${App.page.said.at(-1) ?? names} Include closed shops.`));
    const other = document.createElement("button");
    other.type = "button";
    other.textContent = "Try another item";
    other.addEventListener("click", () => document.querySelector("#ns-input")?.focus());
    actions.append(wider, other);
    card.append(text, actions);
    box.append(card);
    box.scrollTop = box.scrollHeight;
  }

  /**
   * Show a start screen in the empty chat: one question and example requests. It hides
   * itself once the visitor sends something.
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
    box.innerHTML = "<h2>What do you need today?</h2><p>I ask nearby shops for you, one at a time. Only the item and amount are sent.</p><div class=\"ns-welcome-chips\"></div>";
    const examples = [
      ["pill", "Paracetamol syrup", "Medicine: children's paracetamol syrup. I need 1 bottle."],
      ["drop", "ORS sachets", "Medicine: ORS sachets. I need 4 sachets."],
      ["file", "Upload prescription", null],
      ["scooter", "Scooter clutch cable", "Vehicle part: clutch cable for my scooter."],
    ];
    for (const [icon, label, text] of examples) {
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = AssistantMount.ICONS[icon];
      button.append(label);
      button.addEventListener("click", () => (text ? AssistantMount.ask(text) : document.querySelector("#scan-open")?.click()));
      box.querySelector(".ns-welcome-chips").append(button);
    }
    msgs.prepend(box);
  }

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.placeScan();
      ShopClock.check = (ref, text) => App.page.checkRequest(AssistantMount.placeAt(new URL(ref).host), text);
      ShopClock.items = (ref) => (AssistantMount.placeAt(new URL(ref).host)?.category === "pharmacy" ? App.page.needs.length : 1);
      ShopClock.complete = (ref, action, args) => App.page.completeStock(AssistantMount.placeAt(new URL(ref).host), action, args);
      ShopClock.heard = (ref, action, args, result) => {
        const place = AssistantMount.placeAt(new URL(ref).host);
        App.page.heardStock(place, action, args, result);
        const held = App.page.heardHold(place, action, result);
        if (held) {
          AssistantMount.heldCard(place, result, held);
        }
      };
      ShopClock.answered = (ref, text) => App.page.withSupply(AssistantMount.placeAt(new URL(ref).host), text);
      ShopClock.install(booted.engine);
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      booted.trace.addEventListener("event", (event) => AssistantMount.showChecking(event.detail));
      App.page.onAsk = AssistantMount.ask;
      App.page.engine = () => AssistantMount.engine;
      App.page.scan.showSetup();
      const needsKey = AssistantMount.needsKey();
      status.textContent = needsKey
        ? "The assistant needs an AI provider. Add one in AI model settings below, then ask in the chat."
        : "Assistant connected.";
      status.hidden = !needsKey || Boolean(document.querySelector(".ns-setup"));
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * True when the chat cannot answer yet, because no AI provider key is set. This is the
   * same test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :return: Whether a key is still needed.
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
    text.textContent = "NearShelf uses an AI model to ask shops for you. Your key stays in this browser.";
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
   * Open the runtime's AI model settings and bring them into view.
   *
   * :param settings: The settings element, or null.
   */
  static openSettings(settings) {
    if (settings) {
      settings.open = true;
      settings.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  /**
   * True until an AI model key is set.
   *
   * :return: Whether a key is still needed.
   */
  static needsKey() {
    const engine = AssistantMount.engine;
    return !engine || (!engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo"));
  }

  /**
   * Send a request to the chat as if the visitor typed it.
   *
   * :param text: The request from the page's search form.
   * :return: True when it was sent, false when the chat cannot take it yet.
   */
  static ask(text) {
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!input || !send || send.disabled || AssistantMount.needsKey()) {
      return false;
    }
    // One request at a time. While a turn runs, the chat takes new text as guidance for it,
    // and a request sent moments ago is still starting: either way this one would mix in.
    if (AssistantMount.turnActive() || Date.now() < AssistantMount.sentUntil) {
      return "busy";
    }
    AssistantMount.sentUntil = Date.now() + AssistantMount.SEND_GRACE_MS;
    input.value = text;
    send.click();
    document.querySelector("#assistant").scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  }

  /**
   * True while the chat is running a turn, as the runtime marks its input bar.
   *
   * :return: Whether a turn is running.
   */
  static turnActive() {
    return document.querySelector('.ns-inputbar[data-turn-active="true"]') !== null;
  }

  /**
   * Replace the runtime's general first chat message with GREETING.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. NearShelf has no dialog of its
   * own, so every confirmation, such as a shop's own action, gets the runtime's dialog,
   * which names the origin that will run it.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   */
  static async review(items) {
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Find the Neem Chowk place whose agent network is on a host.
   *
   * :param host: A host, such as "localhost:8081".
   * :return: The directory's place, or undefined.
   */
  static placeAt(host) {
    return App.page.directory.places.find((place) => place.agent && new URL(place.agent.network).host === host);
  }

  /**
   * Show which shop is being asked, in the chat, as it happens. This only reports: whether
   * the shop has the item is in the assistant's answer.
   *
   * :param event: A runtime trace event.
   */
  static showChecking(event) {
    if (event.kind === "run" && event.phase === "end") {
      // After the runtime has drawn the answer.
      setTimeout(() => AssistantMount.afterAnswer(), 600);
    }
    if (event.kind === "run" && event.phase === "start") {
      AssistantMount.checks = new Map();
      AssistantMount.progress = null;
      if (event.input) {
        App.page.noteSaid(event.input);
        App.page.heldNow = 0;
        App.page.needs = [];
        App.page.supplies = [];
      }
    }
    const place = event.kind === "remote_call" ? AssistantMount.placeAt(event.peerOrigin) : null;
    const box = document.querySelector("#ns-msgs");
    if (!place || !box) {
      return;
    }
    // One live checklist per request: a row per shop, asking, then its answer.
    if (event.phase === "start") {
      if (!AssistantMount.progress) {
        const list = document.createElement("ul");
        list.className = "ns-msg bot ns-checking ns-progress";
        list.setAttribute("role", "status");
        list.setAttribute("aria-live", "polite");
        list.setAttribute("aria-label", "Shops asked");
        AssistantMount.progress = list;
        box.append(list);
      }
      const line = document.createElement("li");
      line.className = "asking";
      line.textContent = `Asking ${place.name}…`;
      AssistantMount.checks.set(event.id, { line, category: place.category, done: false });
      AssistantMount.progress.append(line);
      box.append(AssistantMount.progress);
      box.scrollTop = box.scrollHeight;
    } else if (event.phase === "end") {
      const check = AssistantMount.checks.get(event.id);
      if (check) {
        check.done = true;
        check.line.className = event.status === "error" ? "failed" : "checked";
        check.line.textContent = AssistantMount.checkResult(event, place);
      }
    }
  }

  /**
   * Add a line to the chat from the page itself, not from the AI.
   *
   * :param text: The line, or null for none.
   */
  static note(text) {
    const box = document.querySelector("#ns-msgs");
    if (!text || !box) {
      return;
    }
    const line = document.createElement("div");
    line.className = "ns-msg bot ns-checking";
    line.setAttribute("role", "status");
    line.textContent = text;
    box.append(line);
    box.scrollTop = box.scrollHeight;
  }

  /**
   * After an answer, warn when a hold did not happen, and offer the holds as buttons: after
   * stock answers, or when the visitor or the assistant talks about holding.
   */
  static afterAnswer() {
    AssistantMount.note(App.page.holdMissing());
    if (AssistantMount.noStock()) {
      AssistantMount.noStockCard();
      return;
    }
    const fresh = App.page.supplies.length > 0;
    const last = [...document.querySelectorAll("#ns-msgs .ns-msg.bot:not(.ns-checking)")].at(-1)?.textContent ?? "";
    const talk = /\b(hold|reserve|phone)\b/i.test(`${App.page.said.at(-1) ?? ""} ${last}`);
    if (App.page.heldNow === 0 && (fresh || talk)) {
      AssistantMount.showHolds(App.page.holdOffers());
    }
  }

  /**
   * Show hold buttons in the chat. Each opens the shop's own form, without the AI model.
   *
   * :param offers: App.page.holdOffers().
   */
  static showHolds(offers) {
    const box = document.querySelector("#ns-msgs");
    if (!box || !offers.length) {
      return;
    }
    document.querySelector("#hold-offers")?.remove();
    const line = document.createElement("div");
    line.id = "hold-offers";
    line.className = "ns-holds";
    // One card per shop: its name, distance and hours, what it can hold, and a Hold button.
    for (const offer of offers) {
      const card = document.createElement("div");
      card.className = "ns-shop-card";
      const head = document.createElement("div");
      head.className = "ns-shop-head";
      const name = document.createElement("strong");
      name.textContent = offer.shop;
      const where = document.createElement("span");
      where.textContent = offer.where ?? "";
      head.append(name, where);
      const items = document.createElement("p");
      items.textContent = offer.lines.map((entry) => entry.text).join(" + ");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Hold";
      button.setAttribute("aria-label", offer.label);
      button.addEventListener("click", () => AssistantMount.hold(offer, button));
      card.append(head, items, button);
      line.append(card);
    }
    const text = document.createElement("p");
    text.className = "ns-holds-note";
    text.textContent = "The shop's own window asks your name, phone and pickup time. Don't type them in this chat.";
    line.append(text);
    box.append(line);
    box.scrollTop = box.scrollHeight;
  }

  /**
   * Hold one offer with the shop's own tool. The chat then asks to open the shop's window.
   *
   * :param offer: One of the offers.
   * :param button: Its button.
   */
  static async hold(offer, button) {
    const entry = [...AssistantMount.engine.actions.entries.values()]
      .find((candidate) => candidate.name === "request_hold" && AssistantMount.placeAt(new URL(candidate.base).host)?.id === offer.shopId);
    if (!entry) {
      AssistantMount.note(`${offer.shop} is not connected now. Ask for the item again first.`);
      return;
    }
    button.disabled = true;
    const [first, ...more] = offer.lines.map(({ itemId, qty }) => ({ itemId, qty }));
    const [receipt] = await AssistantMount.engine.actions.execute(
      [{ entry, args: { ...first, ...(more.length ? { more } : {}) } }], async () => true, `hold-${Date.now()}`);
    document.querySelector("#ns-status")?.classList.remove("busy");
    const status = document.querySelector("#ns-status-text");
    if (status) {
      status.textContent = "Ready.";
    }
    if (receipt.status === "succeeded" && receipt.result?.ok) {
      AssistantMount.note(App.page.heardHold(App.page.place(offer.shopId), "request_hold", receipt.result));
      App.page.offers = App.page.offers.filter((other) => other !== offer);
      button.textContent = `Held: ${receipt.result.code}`;
      return;
    }
    button.disabled = false;
    AssistantMount.note(receipt.status === "succeeded"
      ? `Not held: ${receipt.result?.reason ?? "the shop refused."}`
      : `Not confirmed: ${receipt.error} If you pressed Hold it there, check with the shop.`);
  }

  /**
   * Say how asking a shop ended.
   *
   * :param event: The call's last trace event.
   * :param place: The shop.
   * :return: The chat line.
   */
  static checkResult(event, place) {
    if (event.status !== "error") {
      const given = App.page.supplies
        .filter((supply) => supply.shopId === place.id)
        .map((supply) => `${supply.canGive} of ${supply.need} ${supply.unit}`);
      return given.length ? `Checked ${place.name}: ${given.join(", ")}.` : `Checked ${place.name}.`;
    }
    return String(event.error || "").includes(ShopClock.TOO_SLOW)
      ? `${place.name} took too long to answer.`
      : `Could not check ${place.name}.`;
  }

  /**
   * Decide whether to contact another site. Asking NearShelf is the visitor's OK to ask the
   * shops in its directory, so those get no card. Anything else asks the visitor with the
   * runtime's consent card: focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the shop's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline".
   */
  static async consent(info) {
    if (info.kind === "network" && AssistantMount.placeAt(info.peerOrigin)) {
      return "allow";
    }
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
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
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body.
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
