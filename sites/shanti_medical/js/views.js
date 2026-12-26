/**
 * Show one page of the shop's site at a time, picked by the address hash: the chat (#chat,
 * the default), About us (#about) and, at a pharmacy, My list (#list). The sidebar marks the
 * page the visitor is on. The stock search (#stock) works too, but no menu links to it.
 */
export class Views {
  static PAGES = { chat: "page-chat", stock: "page-stock", list: "page-list", about: "page-about" };

  /**
   * Show the page the hash names, hide the others, and mark its sidebar link.
   *
   * :param doc: The document.
   * :param hash: The address hash, such as "#stock".
   * :return: The page shown: the chat when this shop has no such page.
   */
  static show(doc, hash) {
    const wanted = hash.replace("#", "");
    const name = Object.hasOwn(Views.PAGES, wanted) && doc.getElementById(Views.PAGES[wanted]) ? wanted : "chat";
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
        win.document.getElementById(Views.PAGES[name])?.querySelector("h2")?.focus();
      }
    };
    win.addEventListener("hashchange", follow);
    follow();
  }
}

if (typeof window !== "undefined") {
  Views.start(window);
}
