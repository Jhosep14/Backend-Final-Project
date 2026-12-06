const dialog = document.getElementById("login-dialog");

if (dialog instanceof HTMLDialogElement) {
  const openDialog = () => {
    if (!dialog.open) dialog.showModal();
  };

  document.querySelectorAll("[data-login-open]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      openDialog();
    });
  });

  dialog.querySelector("[data-login-close]").addEventListener("click", () => {
    dialog.close();
  });

  // A click on the backdrop is retargeted to the dialog itself.
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    const outside = event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom;
    if (outside) dialog.close();
  });

  if (dialog.dataset.loginOpenOnLoad === "true") openDialog();
}
