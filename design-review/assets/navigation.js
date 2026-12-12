// Native details work without JavaScript. Escape and outside clicks close the mobile menu.
const mobileMenu = document.querySelector(".mobile-menu");
if (mobileMenu) {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && mobileMenu.open) {
      mobileMenu.open = false;
      mobileMenu.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (mobileMenu.open && !mobileMenu.contains(event.target))
      mobileMenu.open = false;
  });
}

const switches = [...document.querySelectorAll("[data-device]")];
for (const control of switches) {
  control.addEventListener("click", () => {
    const device = control.dataset.device;
    document.querySelector(".design-grid").dataset.view = device;
    switches.forEach((button) =>
      button.setAttribute("aria-pressed", String(button === control)),
    );
    document.querySelectorAll(".design-view").forEach((img) => {
      img.src = img.dataset[device];
      img.alt = img.dataset.design + " homepage, " + device + " view";
    });
  });
}
