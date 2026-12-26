// The visitor's holds at this shop, kept in this browser only: the code to show at the
// counter, what is held and when to pick it up. Never a name or a phone number.
import { el } from "./render.js";

// A hold ends at the shop's closing time, so a day later its code is of no use.
const KEEP_MS = 24 * 60 * 60 * 1000;
const MOST_HOLDS = 20;

/** The My holds list. */
export class MyHolds {
  /**
   * :param options: {document, shopId, storage (may be null), clock}.
   */
  constructor({ document, shopId, storage, clock = () => new Date() }) {
    this.doc = document;
    this.key = `shop-holds:${shopId}`;
    this.storage = storage;
    this.clock = clock;
    this.holds = this.read();
    // Called with the number of holds whenever the list is drawn.
    this.onCount = () => {};
  }

  /**
   * :return: The saved holds from the last day, newest first. None when they cannot be read.
   */
  read() {
    try {
      const saved = JSON.parse(this.storage?.getItem(this.key) ?? "[]");
      const now = this.clock().getTime();
      return (Array.isArray(saved) ? saved : []).filter((hold) => typeof hold?.code === "string" && now - hold.savedAt < KEEP_MS);
    } catch {
      return [];
    }
  }

  /**
   * :return: True when the holds were saved in this browser.
   */
  save() {
    try {
      if (!this.storage) {
        return false;
      }
      this.storage.setItem(this.key, JSON.stringify(this.holds));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Keep a hold the shop took. The same code again replaces the earlier entry.
   *
   * :param result: {code, until, pickup, summary} from the hold form.
   * :return: True when it was saved in this browser.
   */
  add({ code, until, pickup, summary }) {
    const hold = { code, until, pickup: pickup || until, summary, savedAt: this.clock().getTime() };
    this.holds = [hold, ...this.holds.filter((entry) => entry.code !== code)].slice(0, MOST_HOLDS);
    const saved = this.save();
    this.draw();
    return saved;
  }

  /**
   * Take a hold off this list. The shop keeps the hold itself.
   *
   * :param code: The hold's code.
   */
  remove(code) {
    this.holds = this.holds.filter((entry) => entry.code !== code);
    this.save();
    this.draw();
  }

  /**
   * Draw the list.
   */
  draw() {
    const list = this.doc.getElementById("holds");
    this.doc.getElementById("holds-empty").hidden = this.holds.length > 0;
    list.replaceChildren(...this.holds.map((hold) => {
      const item = el(this.doc, "li", "");
      const remove = el(this.doc, "button", "link-button", "Remove");
      remove.setAttribute("type", "button");
      remove.setAttribute("aria-label", `Remove ${hold.code} from this list`);
      remove.addEventListener("click", () => this.remove(hold.code));
      item.append(el(this.doc, "strong", "holds-code", hold.code), remove, el(this.doc, "span", "", hold.summary), el(this.doc, "span", "small muted", `Pick up by ${hold.pickup}`));
      return item;
    }));
    this.onCount(this.holds.length);
  }
}
