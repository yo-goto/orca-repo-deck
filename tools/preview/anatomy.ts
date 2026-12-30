// Writes out/anatomy.html: every figure of the panel, drawn live from the preview's made-up data. Needs node_modules (rolldown).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

import { page, screenTerms } from './anatomy-page.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

execFileSync(process.execPath, [here('build.mjs')], { stdio: 'inherit' });

const bundle = await rolldown({ input: here('anatomy-client.ts'), platform: 'browser' });
try {
  const { output } = await bundle.generate({ format: 'iife', codeSplitting: false });
  const terms = screenTerms(readFileSync(here('../../GLOSSARY.md'), 'utf8'));
  const file = here('out/anatomy.html');
  writeFileSync(file, page({ terms, script: output[0].code }));
  console.log(`wrote ${file}`);
} finally {
  await bundle.close();
}
