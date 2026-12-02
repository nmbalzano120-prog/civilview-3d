// Builds dist/artifact.html: the content-only page published as a claude.ai Artifact.
// The Artifact host wraps the page in its own doctype/head/body, so only title, meta, styles and scripts go here.
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g)].map((m) => m[1]);
const styles = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map((m) => m[1]);
const page = [
  '<title>CivilView 3D</title>',
  '<meta name="claude:viewport-fit-sides" content="cover">',
  // Stylesheets are inlined: the Artifact host only loads external CSS from Google Fonts.
  ...styles.map((h) => `<style>${readFileSync('dist/' + h.replace(/^\.\//, ''), 'utf8')}</style>`),
  '<style>:root{color-scheme:dark}html,body{height:100%;background:#020617;margin:0}#root{height:100%}</style>',
  '<div id="root"></div>',
  ...scripts.map((s) => `<script type="module" src="${s.replace(/^\.\//, '')}"></script>`),
].join('\n');
writeFileSync('dist/artifact.html', page + '\n');
console.log('dist/artifact.html ->', [...styles, ...scripts].join(', '));
