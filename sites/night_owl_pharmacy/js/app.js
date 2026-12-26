// The shop page's script. index.html loads it as a module, and site-actions.js imports it
// by this same URL, so the page and the agent share one page object, App.page.
import catalog from "../catalog.json" with { type: "json" };
import shop from "../shop.json" with { type: "json" };
import { shopApi } from "./api-client.js";
import { MyHolds } from "./my-holds.js";
import { ShopPage } from "./shop-page.js";

/**
 * Starts the page once and holds its page object.
 */
export class App {
  /** The only clock the page reads. Tests replace it. */
  static clock = () => new Date();

  /** The page object, created when this module loads. */
  static page = null;

  /** The medicine list, on pharmacy pages only. */
  static list = null;

  /** The visitor's holds, kept in this browser. */
  static holds = null;

  /** Shows a new hold's code in the chat. site.js sets it. */
  static showHeld = () => {};

  /** Settles when the medicine list, if any, is ready. */
  static ready = Promise.resolve();

  /**
   * Create the page object and draw the page.
   *
   * :return: The page object.
   */
  static start() {
    App.page = new ShopPage({ document: globalThis.document, shop, catalog, api: shopApi, clock: () => App.clock() });
    App.page.mount();
    App.holds = new MyHolds({ document: globalThis.document, shopId: shop.id, storage: App.storage(), clock: () => App.clock() });
    App.holds.draw();
    App.page.onHeld = (result) => {
      const saved = App.holds.add(result);
      App.showHeld(result, saved);
      // The code is shown in the chat, so go there from the other pages.
      if (typeof window !== "undefined") {
        window.location.hash = "#chat";
      }
    };
    if (shop.kind === "pharmacy") {
      App.ready = App.startList().catch((error) => console.error("The medicine list could not load", error));
    }
    if (typeof window !== "undefined") {
      setInterval(() => App.page.tick(), 30000);
    }
    return App.page;
  }

  /**
   * :return: The browser's storage, or null when it is blocked.
   */
  static storage() {
    try {
      return globalThis.window?.localStorage ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Load and draw a pharmacy's medicine list.
   */
  static async startList() {
    const { MedicineList } = await import("./medicine-list.js");
    App.list = new MedicineList({ document: globalThis.document, api: shopApi });
    App.list.mount();
    App.page.onAdd = async (match) => {
      await App.list.addItem(match);
      // The list is on its own page, so say here what happened to it.
      document.getElementById("stock-status").textContent = document.getElementById("list-status").textContent;
    };
    App.list.onHold = ([first, ...more]) => App.page.requestHold({ ...first, more });
    App.list.onAdded = () => {
      if (typeof window !== "undefined") {
        window.location.hash = "#list";
      }
    };
  }
}

App.start();
