import test from 'node:test';
import assert from 'node:assert';

import { Markdown } from './markdown.js';
import { highlightLanguages } from './highlight_languages.js';

test('Markdown.render yields a slash-free, acronym-clean heading id', async () => {
    const html = `${await Markdown.render('## ...CMS/blogging platforms')}`;
    assert.ok(html.includes('id="heading-cms-blogging-platforms"'), html);
    assert.ok(!html.includes('c-m-s'), 'acronym must not be split');
});

const externalLinkRel = { rel: 'nofollow ugc', host: 'blog.example.test' };

test('externalLinkRel sets rel on an inline markdown link to another host', async () => {
    const html = `${await Markdown.render('[x](https://other.example.test/x)', { externalLinkRel })}`;
    assert.ok(html.includes('href="https://other.example.test/x"'), html);
    assert.ok(html.includes('rel="nofollow ugc"'), html);
});

test('externalLinkRel sets rel on an autolink to another host', async () => {
    const html = `${await Markdown.render('<https://other.example.test/x>', { externalLinkRel })}`;
    assert.ok(html.includes('href="https://other.example.test/x"'), html);
    assert.ok(html.includes('rel="nofollow ugc"'), html);
});

test('externalLinkRel sets rel on a bare URL to another host', async () => {
    const html = `${await Markdown.render('see https://other.example.test/x here', { externalLinkRel })}`;
    assert.ok(html.includes('href="https://other.example.test/x"'), html);
    assert.ok(html.includes('rel="nofollow ugc"'), html);
});

test('externalLinkRel sets rel on a protocol-relative link to another host', async () => {
    const html = `${await Markdown.render('[x](//other.example.test/x)', { externalLinkRel })}`;
    assert.ok(html.includes('href="//other.example.test/x"'), html);
    assert.ok(html.includes('rel="nofollow ugc"'), html);
});

test('externalLinkRel sets rel on a raw HTML link to another host when allowHtml is true', async () => {
    const html = `${await Markdown.render('<a href="https://other.example.test/">x</a>', { externalLinkRel, allowHtml: true })}`;
    assert.ok(html.includes('href="https://other.example.test/"'), html);
    assert.ok(html.includes('rel="nofollow ugc"'), html);
});

test('externalLinkRel replaces the rel a raw HTML link already has', async () => {
    const html = `${await Markdown.render('<a href="https://other.example.test/" rel="noopener">x</a>', { externalLinkRel, allowHtml: true })}`;
    assert.ok(html.includes('rel="nofollow ugc"'), html);
    assert.ok(!html.includes('noopener'), html);
});

test('externalLinkRel leaves a relative link without a rel', async () => {
    const html = `${await Markdown.render('[x](/x)', { externalLinkRel })}`;
    assert.ok(html.includes('href="/x"'), html);
    assert.ok(!html.includes('rel='), html);
});

test('externalLinkRel leaves a link to its host without a rel', async () => {
    const html = `${await Markdown.render('[x](http://blog.example.test/x)', { externalLinkRel })}`;
    assert.ok(html.includes('href="http://blog.example.test/x"'), html);
    assert.ok(!html.includes('rel='), html);
});

test('externalLinkRel leaves a mailto link without a rel', async () => {
    const html = `${await Markdown.render('[x](mailto:x@other.example.test)', { externalLinkRel })}`;
    assert.ok(html.includes('href="mailto:x@other.example.test"'), html);
    assert.ok(!html.includes('rel='), html);
});

test('Markdown.render without externalLinkRel adds no rel to any link', async () => {
    const markdown = [
        '[x](https://other.example.test/x)',
        '<https://other.example.test/x>',
        'see https://other.example.test/x here',
        '[x](//other.example.test/x)',
        '<a href="https://other.example.test/">x</a>',
        '[x](/x)',
        '[x](http://blog.example.test/x)',
        '[x](mailto:x@other.example.test)',
    ].join('\n\n');
    const html = `${await Markdown.render(markdown, { allowHtml: true })}`;
    assert.ok(html.includes('href="https://other.example.test/x"'), html);
    assert.ok(!html.includes('rel='), html);
});

const fence = '```';
const codeBlock = (language, code) => `${fence}${language}\n${code}\n${fence}`;
const codeHtml = html => html.match(/<code[^>]*>([\s\S]*?)<\/code>/)[1];
const withoutSpans = html => html.replace(/<\/?span[^>]*>/g, '');

const htmlWithScript = '<p class="a">x</p>\n<script>const a = 1;</script>';
const scriptHtml = html => html.match(/script<\/span>&gt;<\/span>([\s\S]*?)<span class="hljs-tag">&lt;\/<span class="hljs-name">script/)[1];

// The first test to highlight anything, so the html block is rendered before any js block is.
test('a highlighted html block gives the same HTML whichever other languages were highlighted before it', async () => {
    const first = `${await Markdown.render(codeBlock('html', htmlWithScript))}`;
    assert.ok(first.startsWith('<pre><code class="language-html"><span class="hljs-tag">'), first);
    assert.strictEqual(scriptHtml(first), 'const a = 1;');

    await Markdown.render(codeBlock('js', 'const a = 1;'));
    const afterJs = `${await Markdown.render(codeBlock('html', htmlWithScript))}`;
    assert.strictEqual(afterJs, first);

    const besideJs = `${await Markdown.render(`${codeBlock('js', 'const a = 1;')}\n\n${codeBlock('html', htmlWithScript)}`)}`;
    assert.ok(besideJs.includes('<span class="hljs-keyword">const</span>'), besideJs);
    assert.ok(besideJs.endsWith(first), besideJs);
});

test('a fenced block naming a known language holds highlight.js token spans', async () => {
    const html = `${await Markdown.render(codeBlock('javascript', 'const a = 1;'))}`;
    assert.strictEqual(html, '<pre><code class="language-javascript"><span class="hljs-keyword">const</span> a = <span class="hljs-number">1</span>;</code></pre>');
});

test('a fenced block naming an alias gives the same spans as its language, in any case', async () => {
    const javascript = `${await Markdown.render(codeBlock('javascript', 'const a = 1;'))}`;
    const js = `${await Markdown.render(codeBlock('js', 'const a = 1;'))}`;
    const upperCased = `${await Markdown.render(codeBlock('JS', 'const a = 1;'))}`;
    assert.ok(js.startsWith('<pre><code class="language-js"><span class="hljs-keyword">'), js);
    assert.ok(upperCased.startsWith('<pre><code class="language-JS"><span class="hljs-keyword">'), upperCased);
    assert.strictEqual(codeHtml(js), codeHtml(javascript));
    assert.strictEqual(codeHtml(upperCased), codeHtml(javascript));
});

test('highlighting leaves the text content of the code unchanged', async () => {
    const code = 'const a = 1 < 2 && "b" > \'c\';\n\nfunction f(){ return `<&>`; }';
    const plain = `${await Markdown.render(codeBlock('nosuchlanguage', code))}`;
    const highlighted = `${await Markdown.render(codeBlock('js', code))}`;
    assert.ok(codeHtml(highlighted).includes('<span class="hljs-'), highlighted);
    assert.strictEqual(withoutSpans(codeHtml(highlighted)), codeHtml(plain));
});

test('a fenced block nested in a blockquote is highlighted', async () => {
    const html = `${await Markdown.render(`> ${fence}js\n> const a = 1;\n> ${fence}`)}`;
    assert.strictEqual(html, '<blockquote><pre><code class="language-js"><span class="hljs-keyword">const</span> a = <span class="hljs-number">1</span>;</code></pre></blockquote>');
});

test('a fenced block nested in a list item is highlighted', async () => {
    const html = `${await Markdown.render(`- item\n\n  ${fence}js\n  const a = 1;\n  ${fence}`)}`;
    assert.strictEqual(html, '<ul><li><p>item</p><pre><code class="language-js"><span class="hljs-keyword">const</span> a = <span class="hljs-number">1</span>;</code></pre></li></ul>');
});

test('a fenced block with no language is left as it was', async () => {
    const html = `${await Markdown.render(codeBlock('', 'const a = 1 < 2;'))}`;
    assert.strictEqual(html, '<pre><code>const a = 1 &lt; 2;</code></pre>');
});

test('a fenced block naming an unknown language is left as it was', async () => {
    const html = `${await Markdown.render(codeBlock('nosuchlanguage', 'const a = 1 < 2;'))}`;
    assert.strictEqual(html, '<pre><code class="language-nosuchlanguage">const a = 1 &lt; 2;</code></pre>');
});

test('a fenced block naming constructor as its language is left as it was', async () => {
    const html = `${await Markdown.render(codeBlock('constructor', 'const a = 1 < 2;'))}`;
    assert.strictEqual(html, '<pre><code class="language-constructor">const a = 1 &lt; 2;</code></pre>');
});

test('without allowHtml the highlight spans are elements and a raw hljs span is still escaped', async () => {
    const html = `${await Markdown.render(`<span class="hljs-keyword">const</span>\n\n${codeBlock('js', 'const a = 1;')}`)}`;
    assert.strictEqual(html, '<p>&lt;span class=&quot;hljs-keyword&quot;&gt;const&lt;/span&gt;</p><pre><code class="language-js"><span class="hljs-keyword">const</span> a = <span class="hljs-number">1</span>;</code></pre>');
});

test('with allowHtml a raw HTML code block is not highlighted', async () => {
    const html = `${await Markdown.render('<pre><code class="language-js">const a = 1;</code></pre>', { allowHtml: true })}`;
    assert.ok(html.includes('<pre><code class="language-js">const a = 1;</code></pre>'), html);
    assert.ok(!html.includes('hljs-'), html);
});

test('a block whose language fails to load is left plain, and is highlighted once the load works again', async () => {
    const markdown = `${codeBlock('js', 'const a = 1;')}\n\n${codeBlock('css', 'a { color: red; }')}\n\nA paragraph.`;
    const plainJs = '<pre><code class="language-js">const a = 1;</code></pre>';
    const highlightedJs = '<pre><code class="language-js"><span class="hljs-keyword">const</span> a = <span class="hljs-number">1</span>;</code></pre>';
    const rest = '<pre><code class="language-css"><span class="hljs-selector-tag">a</span>';

    const loadJs = highlightLanguages.js;
    highlightLanguages.js = () => Promise.reject(new Error('failed to load'));
    try {
        const html = `${await Markdown.render(markdown)}`;
        assert.ok(html.startsWith(`${plainJs}${rest}`), html);
        assert.ok(html.endsWith('<p>A paragraph.</p>'), html);
    } finally {
        highlightLanguages.js = loadJs;
    }

    const html = `${await Markdown.render(markdown)}`;
    assert.ok(html.startsWith(`${highlightedJs}${rest}`), html);
    assert.ok(html.endsWith('<p>A paragraph.</p>'), html);
});

test('with highlight false a fenced block naming a known language is left plain', async () => {
    const html = `${await Markdown.render(codeBlock('js', 'const a = 1;'), { highlight: false })}`;
    assert.strictEqual(html, '<pre><code class="language-js">const a = 1;</code></pre>');
});

test('with highlight false a fenced block nested in a blockquote holds no highlight spans', async () => {
    const html = `${await Markdown.render(`> ${fence}js\n> const a = 1;\n> ${fence}`, { highlight: false })}`;
    assert.strictEqual(html, '<blockquote><pre><code class="language-js">const a = 1;</code></pre></blockquote>');
    assert.ok(!html.includes('hljs-'), html);
});

test('with highlight false two blocks of different languages hold no highlight spans', async () => {
    const markdown = `${codeBlock('js', 'const a = 1;')}\n\n${codeBlock('css', 'a { color: red; }')}`;
    const html = `${await Markdown.render(markdown, { highlight: false })}`;
    assert.strictEqual(html, '<pre><code class="language-js">const a = 1;</code></pre><pre><code class="language-css">a { color: red; }</code></pre>');
    assert.ok(!html.includes('hljs-'), html);
});

test('with highlight false the loader of a block\'s language is not called', async () => {
    let called = false;
    const loadJs = highlightLanguages.js;
    highlightLanguages.js = () => {
        called = true;
        return loadJs();
    };
    try {
        await Markdown.render(codeBlock('js', 'const a = 1;'), { highlight: false });
        assert.strictEqual(called, false);
    } finally {
        highlightLanguages.js = loadJs;
    }
});

test('with highlight true a fenced block is highlighted as with no option', async () => {
    const markdown = codeBlock('js', 'const a = 1;');
    const html = `${await Markdown.render(markdown, { highlight: true })}`;
    assert.ok(html.includes('<span class="hljs-keyword">const</span>'), html);
    assert.strictEqual(html, `${await Markdown.render(markdown)}`);
});

test('highlight false leaves a heading id and an escaped raw HTML element as they are without it', async () => {
    const markdown = `# A heading\n\n<b>raw</b>\n\n${codeBlock('js', 'const a = 1;')}`;
    const rest = '<h1 id="heading-a-heading">A heading</h1><p>&lt;b&gt;raw&lt;/b&gt;</p>';
    const highlighted = `${await Markdown.render(markdown)}`;
    const plain = `${await Markdown.render(markdown, { highlight: false })}`;
    assert.ok(highlighted.startsWith(`${rest}<pre><code class="language-js"><span class="hljs-keyword">`), highlighted);
    assert.strictEqual(plain, `${rest}<pre><code class="language-js">const a = 1;</code></pre>`);
});
