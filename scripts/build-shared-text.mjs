// node scripts/build-shared-text.mjs <path to flowdoc-core>
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const manifest=resolve(process.argv[2],'native/shared-text/Cargo.toml');
const target=resolve('node_modules/.cache/shared-text');
execFileSync('cargo',['build','--locked','--release','--target','wasm32-unknown-unknown',
  '--manifest-path',manifest,'--target-dir',target],{stdio:'inherit'});
const bytes=readFileSync(resolve(target,'wasm32-unknown-unknown/release/flowdoc_shared_text_trial.wasm'));
const hash=createHash('sha256').update(bytes).digest('hex');
writeFileSync(new URL('../src/shared-text.wasm',import.meta.url),bytes);
writeFileSync(new URL('../src/shared-text-digest.mjs',import.meta.url),"export const sharedDigest='"+hash+"';\n");
