const button = document.getElementById("copy");
button.onclick = async () => {
  try { await navigator.clipboard.writeText(document.getElementById("prompt").textContent); button.textContent = "Copied"; }
  catch { button.textContent = "Select the text and copy it"; }
  setTimeout(() => { button.textContent = "Copy the prompt"; }, 2500);
};
