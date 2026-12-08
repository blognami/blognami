import test from 'node:test';
import assert from 'node:assert';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import hljs from 'highlight.js/lib/core';

import { highlightLanguages } from './highlight_languages.js';

const require = createRequire(import.meta.url);
const languagesDir = join(dirname(require.resolve('highlight.js/lib/core')), 'languages');

// highlight.js ships each language as `{name}.js` beside a `{name}.js.js` shim.
const names = readdirSync(languagesDir)
    .filter(file => file.endsWith('.js') && !file.endsWith('.js.js'))
    .map(file => file.slice(0, -'.js'.length))
    .sort();

const modules = {};
for(const name of names){
    modules[name] = await import(`highlight.js/lib/languages/${name}`);
}

// As highlight.js resolves a name with every language registered in its own alphabetical order:
// an alias two languages declare (`ls`, `ml`) goes to the later one, and a language's own name
// wins over another language's alias.
const expected = {};
for(const name of names){
    for(const alias of modules[name].default(hljs).aliases || []){
        expected[alias.toLowerCase()] = name;
    }
}
for(const name of names) expected[name.toLowerCase()] = name;

test('highlightLanguages names every installed highlight.js language and alias, and nothing else', () => {
    assert.ok(names.length > 0);
    assert.deepEqual(Object.keys(highlightLanguages).sort(), Object.keys(expected).sort());
});

test('each highlightLanguages key imports its language module', async () => {
    for(const key of Object.keys(expected)){
        const module = await highlightLanguages[key]();
        assert.strictEqual(module.default, modules[expected[key]].default, key);
    }
});

test('highlightLanguages has no prototype, so an object property is not a language', () => {
    assert.strictEqual(Object.getPrototypeOf(highlightLanguages), null);
    for(const key of ['constructor', '__proto__', 'toString']){
        assert.strictEqual(highlightLanguages[key], undefined, key);
    }
});
