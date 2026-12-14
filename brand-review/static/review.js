(() => {
  const views = document.querySelectorAll("[data-view]");
  const update = () => {
    const phone = location.hash === "#phone";
    document.body.classList.toggle("phones", phone);
    views.forEach((button) =>
      button.setAttribute("aria-pressed", String((button.dataset.view === "mobile") === phone)),
    );
  };
  views.forEach((button) =>
    button.addEventListener("click", () => {
      history.replaceState(
        null,
        "",
        location.pathname + location.search + (button.dataset.view === "mobile" ? "#phone" : "#desktop"),
      );
      update();
    }),
  );
  window.addEventListener("hashchange", update);
  update();
  document.querySelectorAll("[data-message]").forEach((panel) => {
    const note = panel.querySelector("textarea");
    const status = panel.querySelector("[role=status]");
    note.addEventListener("input", () => (status.textContent = ""));
    panel.querySelector("button").addEventListener("click", async () => {
      if (!note.value.trim()) {
        status.textContent = "Add a note first.";
        note.focus();
        return;
      }
      const text = panel.dataset.message + "\n" + note.value.trim();
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = "Copied";
      } catch {
        note.value = text;
        note.focus();
        note.select();
        status.textContent = "Selected. Copy your note.";
      }
    });
  });
})();
