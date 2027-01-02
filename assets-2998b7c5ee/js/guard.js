// Refuses to run inside other people's pages. GitHub Pages cannot send the header that would forbid it.
if (self !== top) {
  document.body.replaceChildren();
  throw new Error('not allowed inside other pages');
}
