// Runs the .gitdiff editor on a made-up document, for the store screenshots.
import { shotEditor } from './fake-document';
import '../../src/editor/main';

// The editor awaits its document at the top level, so it has drawn once this line runs.
if (shotEditor.view === 'rendered') {
  [...document.querySelectorAll('button')].find((b) => b.textContent === 'Rendered')?.click();
}
