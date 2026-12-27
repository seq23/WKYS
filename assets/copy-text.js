// Copy buttons: data-copy names the element whose text is copied. Says "Copied" only after a copy worked.
// Some browsers refuse the clipboard call; then the text is selected and copied the older way, and if that
// is refused too it stays selected for the person to copy.
document.querySelectorAll('button[data-copy]').forEach(button => button.addEventListener('click', async () => {
  const source = document.getElementById(button.dataset.copy);
  const status = document.querySelector(`[data-copy-status="${button.dataset.copy}"]`);
  try {
    await navigator.clipboard.writeText(source.textContent);
    status.textContent = 'Copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(source);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    status.textContent = document.execCommand('copy') ? 'Copied' : 'Could not copy. The text is selected: copy it from here.';
  }
}));
