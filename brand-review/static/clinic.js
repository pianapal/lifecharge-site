(() => {
  const header = document.querySelector(".mast");
  const open = header.querySelector(".opener");
  const menu = header.querySelector(".site-menu");
  const show = (active) => {
    open.setAttribute("aria-expanded", String(active));
    header.classList.toggle("expanded", active);
  };
  open.addEventListener("click", () => {
    const opening = !header.classList.contains("expanded");
    show(opening);
    if (opening) menu.querySelector("a").focus({ preventScroll: true });
  });
  menu.addEventListener("click", (event) => {
    if (event.target.closest("a")) show(false);
  });
  document.addEventListener("click", (event) => {
    if (!header.contains(event.target)) show(false);
  });
  header.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) show(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && header.classList.contains("expanded")) {
      show(false);
      open.focus();
    }
  });
  document.querySelectorAll("[data-toggle]").forEach((group) => {
    const panels = Array.from(group.querySelectorAll("[data-panel]"));
    const choices = Array.from(group.querySelectorAll("[data-choice]"));
    const count = group.querySelector("[data-count]");
    let current = 0;
    const select = (index) => {
      current = (index + panels.length) % panels.length;
      panels.forEach((el, i) => (el.hidden = i !== current));
      choices.forEach((el, i) => el.setAttribute("aria-pressed", String(i === current)));
      if (count) {
        count.textContent = "0" + (current + 1) + " / 0" + panels.length;
        count.setAttribute("aria-label", panels[current].querySelector("figcaption").textContent);
      }
    };
    choices.forEach((item, i) => item.addEventListener("click", () => select(i)));
    group
      .querySelectorAll("[data-move]")
      .forEach((item) => item.addEventListener("click", () => select(current + Number(item.dataset.move))));
  });
  const steps = document.querySelectorAll("[data-step]");
  steps.forEach((step) =>
    step.addEventListener("toggle", () => {
      if (step.open) {
        steps.forEach((el) => {
          if (el !== step) el.open = false;
        });
        document
          .querySelectorAll("[data-shot]")
          .forEach((el) => (el.hidden = el.dataset.shot !== step.dataset.step));
      }
    }),
  );
  const booking = document.querySelector(".message .action");
  if (booking && "IntersectionObserver" in window) {
    const watch = new IntersectionObserver(
      ([entry]) => {
        header.classList.toggle("past-booking", entry.boundingClientRect.bottom <= header.offsetHeight + 1);
      },
      { rootMargin: "-68px 0px 0px" },
    );
    watch.observe(booking);
  }
})();
