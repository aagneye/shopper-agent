/**
 * Show one page of NearShelf at a time, picked by the address hash: the chat (#chat, the
 * default), My list (#list), My garage (#garage) or How it works (#how). The sidebar marks
 * the page you are on.
 */
export class Views {
  static PAGES = { chat: "page-chat", list: "page-list", garage: "page-garage", how: "how" };

  /**
   * Show the page the hash names, hide the others, and mark its sidebar link.
   *
   * :param doc: The document.
   * :param hash: The address hash, such as "#list".
   * :return: The page shown.
   */
  static show(doc, hash) {
    const name = hash.replace("#", "") in Views.PAGES ? hash.replace("#", "") : "chat";
    for (const [page, id] of Object.entries(Views.PAGES)) {
      const element = doc.getElementById(id);
      if (element) {
        element.hidden = page !== name;
      }
    }
    for (const link of doc.querySelectorAll(".side-nav a[data-view]")) {
      if (link.dataset.view === name) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    }
    return name;
  }

  /**
   * Follow the hash now and whenever it changes.
   *
   * :param win: The window.
   */
  static start(win) {
    const follow = () => {
      const name = Views.show(win.document, win.location.hash);
      if (name !== "chat") {
        win.document.getElementById(Views.PAGES[name])?.querySelector("h2")?.focus?.();
      }
    };
    win.addEventListener("hashchange", follow);
    follow();
  }
}

if (typeof window !== "undefined") {
  Views.start(window);
}
