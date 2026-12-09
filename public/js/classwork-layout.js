const editor = document.querySelector("[data-classwork-editor]");

if (editor) {
  const menu = document.querySelector("[data-classwork-menu]");
  const panels = Array.from(editor.querySelectorAll("[data-classwork-panel]"));
  const menuButton = menu.querySelector("summary");

  menu.addEventListener("click", event => {
    const button = event.target.closest("[data-classwork-open]");
    if (!button) return;

    const panel = panels.find(item => item.dataset.classworkPanel === button.dataset.classworkOpen);
    if (!panel) return;
    for (const item of panels) item.hidden = item !== panel;
    editor.setAttribute("aria-labelledby", panel.querySelector("h2").id);
    menu.open = false;
    editor.showModal();
    panel.querySelector("input, select, textarea").focus();
  });

  for (const button of editor.querySelectorAll("[data-classwork-close]")) {
    button.addEventListener("click", () => editor.close());
  }
  editor.addEventListener("close", () => menuButton.focus());

  for (const input of editor.querySelectorAll("[data-classwork-file-limit]")) {
    const error = input.parentElement.querySelector("[data-classwork-file-error]");
    input.addEventListener("change", () => {
      const tooLarge = Array.from(input.files).some(file => file.size > 5 * 1024 * 1024);
      input.setCustomValidity(tooLarge ? error.textContent : "");
      error.hidden = !tooLarge;
    });
  }
}

for (const form of document.querySelectorAll("[data-classwork-draft]")) {
  form.addEventListener("submit", event => {
    if (!form.hasAttribute("action")) event.preventDefault();
  });
}
