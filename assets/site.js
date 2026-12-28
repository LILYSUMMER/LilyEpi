(function () {
  var button = document.querySelector("[data-menu-button]");
  var menu = document.querySelector("[data-menu]");

  function closeMenu() {
    if (!button || !menu) return;
    menu.setAttribute("hidden", "");
    button.setAttribute("aria-expanded", "false");
  }

  if (button && menu) {
    button.addEventListener("click", function () {
      var willOpen = menu.hasAttribute("hidden");
      if (willOpen) menu.removeAttribute("hidden");
      else menu.setAttribute("hidden", "");
      button.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    menu.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMenu);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !menu.hasAttribute("hidden")) {
        closeMenu();
        button.focus();
      }
    });
  }
})();
