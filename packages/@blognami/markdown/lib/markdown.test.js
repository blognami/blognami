import test from 'node:test';
import assert from 'node:assert';

import { Markdown, MERMAID_TYPES } from './markdown.js';
import { MarkupNode } from './markup_node.js';
import { highlightLanguages } from './highlight_languages.js';
import { mermaidDiagrams } from './mermaid_diagrams.js';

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

// The five blocks under "### The blocks" in docs/tickets/closed/mermaid-diagrams--renderer-spike/findings.md.
const mermaidBlocks = {
    flowchart: `flowchart TD
    A[Author writes a post] --> B{Is the post ready to publish?}
    B -->|Yes| C[Publish the post to the blog]
    B -->|No| D[Save the post as a draft]
    C --> E[Send the post email to every subscriber who opted in to notifications]
    D -->|Edit later| A
    E -->|Delivered| F([Done])`,
    sequence: `sequenceDiagram
    participant R as Reader
    participant B as Browser
    participant W as Client worker
    participant S as Server
    R->>B: Opens the markdown editor
    B->>W: Asks for a preview of the post
    W->>W: Renders the markdown to HTML without leaving the device
    W-->>B: Returns the preview
    B->>S: Saves the post
    S-->>B: Confirms the save
    B-->>R: Shows the saved post`,
    class: `classDiagram
    class Blog {
        +String title
        +String description
        +publish(post) Post
    }
    class Post {
        +String title
        +String body
        +Date publishedAt
        +renderBodyAsHtmlForTheReader() String
    }
    class Author {
        +String name
        +String email
        +write(title, body) Post
    }
    class Comment {
        +String body
        +Date createdAt
    }
    Blog "1" --> "*" Post : contains
    Author "1" --> "*" Post : writes
    Post "1" --> "*" Comment : receives
    Author <|-- Admin : is a kind of`,
    state: `stateDiagram-v2
    [*] --> Draft
    Draft --> InReview : submit for review
    InReview --> Draft : request changes from the author before publishing
    InReview --> Published : approve
    Published --> Archived : archive
    Archived --> Draft : restore
    Published --> [*]`,
    er: `erDiagram
    TENANT ||--o{ BLOG : owns
    BLOG ||--o{ POST : contains
    USER ||--o{ POST : writes
    POST ||--o{ COMMENT : "receives comments from signed-in readers"
    POST }o--o{ TAG : "is labelled with"
    BLOG {
        int id PK
        string title
        string subdomain
    }
    POST {
        int id PK
        int blog_id FK
        string title
        text body
        datetime published_at
    }
    COMMENT {
        int id PK
        int post_id FK
        text body
    }`,
};

// The renderer's own string for a block, set up as the pass sets it up, with each self-closed
// element written as an open and a close tag.
const mermaidSvg = async (block, id = 'mermaid-1') => {
    const { createMermaid } = await import('mermaid/slim');
    const mermaid = createMermaid({ diagrams: mermaidDiagrams });
    mermaid.initialize({ deterministic: true });
    const { svg } = await mermaid.render(id, block);
    return svg.replace(/<([a-zA-Z][^\s/>]*)([^<>]*?)\s*\/>/g, '<$1$2></$1>');
};

for(const [name, block] of Object.entries(mermaidBlocks)){
    test(`a fenced mermaid ${name} block renders as the renderer's own svg in place of its pre`, async () => {
        const html = `${await Markdown.render(`before\n\n${codeBlock('mermaid', block)}\n\nafter`)}`;
        const svg = await mermaidSvg(block);
        assert.ok(svg.startsWith('<svg'), svg);
        assert.strictEqual(html, `<p>before</p>${svg}<p>after</p>`);
        assert.ok(!html.includes('<pre') && !html.includes('<code'), html);
    });
}

test('a fenced block naming Mermaid or MERMAID renders as an svg', async () => {
    const svg = await mermaidSvg(mermaidBlocks.flowchart);
    assert.strictEqual(`${await Markdown.render(codeBlock('Mermaid', mermaidBlocks.flowchart))}`, svg);
    assert.strictEqual(`${await Markdown.render(codeBlock('MERMAID', mermaidBlocks.flowchart))}`, svg);
});

test('a mermaid block nested in a blockquote renders as an svg', async () => {
    const block = 'flowchart TD\n    A --> B';
    const html = `${await Markdown.render(`> ${fence}mermaid\n> ${block.replace(/\n/g, '\n> ')}\n> ${fence}`)}`;
    assert.strictEqual(html, `<blockquote>${await mermaidSvg(block)}</blockquote>`);
});

test('a mermaid block nested in a list item renders as an svg', async () => {
    const block = 'flowchart TD\n    A --> B';
    const html = `${await Markdown.render(`- item\n\n  ${fence}mermaid\n  ${block.replace(/\n/g, '\n  ')}\n  ${fence}`)}`;
    assert.strictEqual(html, `<ul><li><p>item</p>${await mermaidSvg(block)}</li></ul>`);
});

test('HTML and script in mermaid labels reach the page as escaped text', async () => {
    const img = '<img src=x onerror=alert(1)>';
    const script = '<script>alert(1)</script>';
    const block = `flowchart TD\n    A["${img}"] -->|"${script}"| B["${script}"]\n    B -->|"${img}"| C[Done]`;
    const html = `${await Markdown.render(codeBlock('mermaid', block), { allowHtml: false })}`;
    assert.ok(html.startsWith('<svg') && html.endsWith('</svg>'), html);
    const types = new Set();
    const attributes = new Set();
    const parsed = await MarkupNode.fromHtml(html);
    parsed.traverse(node => {
        if(node.type.startsWith('#')) return;
        types.add(node.type);
        Object.keys(node.attributes).forEach(name => attributes.add(name));
    });
    assert.deepStrictEqual([...types].filter(type => !MERMAID_TYPES.includes(type)), [], html);
    assert.deepStrictEqual([...attributes].filter(name => name.toLowerCase().startsWith('on')), [], html);
    assert.ok(!/<img|<script/i.test(html), html);
    assert.ok(parsed.text.includes(img) && parsed.text.includes(script), html);
});

// A mermaid block's HTML as it rendered before the pass: the same block under a language with no highlighter.
const plainMermaid = async block =>
    `${await Markdown.render(codeBlock('nosuchlanguage', block))}`.replace('language-nosuchlanguage', 'language-mermaid');

for(const [name, block] of Object.entries({
    'with bad syntax': 'flowchart TD\n    A[unclosed --> B',
    'of a type outside the five (pie)': 'pie title Pets\n    "Dogs" : 386\n    "Cats" : 85',
})){
    test(`a mermaid block ${name} gives today's HTML while the paragraphs and a valid block beside it render`, async () => {
        const valid = mermaidBlocks.flowchart;
        const html = `${await Markdown.render(`before\n\n${codeBlock('mermaid', block)}\n\nbetween\n\n${codeBlock('mermaid', valid)}\n\nafter`)}`;
        const plain = await plainMermaid(block);
        assert.ok(plain.startsWith('<pre><code class="language-mermaid">'), plain);
        assert.strictEqual(html, `<p>before</p>${plain}<p>between</p>${await mermaidSvg(valid)}<p>after</p>`);
    });
}

test('a mermaid block whose type fails to load gives today\'s HTML, and renders once the load works again', async () => {
    const flowchart = mermaidBlocks.flowchart;
    const sequence = mermaidBlocks.sequence;
    const markdown = `before\n\n${codeBlock('mermaid', flowchart)}\n\n${codeBlock('mermaid', sequence)}\n\nafter`;

    const loadFlowchart = mermaidDiagrams.flowchart;
    mermaidDiagrams.flowchart = () => Promise.reject(new Error('load failed'));
    try {
        const html = `${await Markdown.render(markdown)}`;
        assert.strictEqual(html, `<p>before</p>${await plainMermaid(flowchart)}${await mermaidSvg(sequence)}<p>after</p>`);
    } finally {
        mermaidDiagrams.flowchart = loadFlowchart;
    }

    const html = `${await Markdown.render(markdown)}`;
    assert.strictEqual(html, `<p>before</p>${await mermaidSvg(flowchart)}${await mermaidSvg(sequence)}<p>after</p>`);
});

test('markdown with no mermaid block renders as it did before the mermaid pass', async () => {
    const html = `${await Markdown.render(`# Title\n\nA paragraph.\n\n${codeBlock('js', 'const a = 1;')}\n\n${codeBlock('', 'flowchart TD\n    A --> B')}`)}`;
    assert.strictEqual(html, '<h1 id="heading-title">Title</h1><p>A paragraph.</p><pre><code class="language-js"><span class="hljs-keyword">const</span> a = <span class="hljs-number">1</span>;</code></pre><pre><code>flowchart TD\n    A --&gt; B</code></pre>');
});

for(const mode of ['view', 'edit']){
    test(`with mermaid false in mode ${mode} a mermaid block gives today's HTML`, async () => {
        const block = mermaidBlocks.flowchart;
        const html = `${await Markdown.render(codeBlock('mermaid', block), { mode, mermaid: false })}`;
        assert.strictEqual(html, await plainMermaid(block));
        assert.ok(!html.includes('svg') && !html.includes('mermaid-error'), html);
    });

    test(`with mermaid false in mode ${mode} a mermaid block nested in a blockquote gives today's HTML`, async () => {
        const block = 'flowchart TD\n    A --> B';
        const html = `${await Markdown.render(`> ${fence}mermaid\n> ${block.replace(/\n/g, '\n> ')}\n> ${fence}`, { mode, mermaid: false })}`;
        assert.strictEqual(html, `<blockquote>${await plainMermaid(block)}</blockquote>`);
        assert.ok(!html.includes('svg') && !html.includes('mermaid-error'), html);
    });

    test(`with mermaid false in mode ${mode} two mermaid blocks give today's HTML`, async () => {
        const { flowchart, sequence } = mermaidBlocks;
        const html = `${await Markdown.render(`${codeBlock('mermaid', flowchart)}\n\n${codeBlock('mermaid', sequence)}`, { mode, mermaid: false })}`;
        assert.strictEqual(html, `${await plainMermaid(flowchart)}${await plainMermaid(sequence)}`);
        assert.ok(!html.includes('svg') && !html.includes('mermaid-error'), html);
    });
}

test('with mermaid false the loader of a block\'s diagram type is not called', async () => {
    let called = false;
    const loadFlowchart = mermaidDiagrams.flowchart;
    mermaidDiagrams.flowchart = () => {
        called = true;
        return loadFlowchart();
    };
    try {
        await Markdown.render(codeBlock('mermaid', mermaidBlocks.flowchart), { mermaid: false });
        assert.strictEqual(called, false);
    } finally {
        mermaidDiagrams.flowchart = loadFlowchart;
    }
});

test('without the mermaid option and with mermaid true a mermaid block renders as an svg', async () => {
    const block = mermaidBlocks.flowchart;
    const svg = await mermaidSvg(block);
    assert.strictEqual(`${await Markdown.render(codeBlock('mermaid', block))}`, svg);
    assert.strictEqual(`${await Markdown.render(codeBlock('mermaid', block), { mermaid: true })}`, svg);
});

test('with mermaid false a js block is still highlighted', async () => {
    const markdown = codeBlock('js', 'const a = 1;');
    const html = `${await Markdown.render(markdown, { mermaid: false })}`;
    assert.ok(html.includes('<span class="hljs-keyword">const</span>'), html);
    assert.strictEqual(html, `${await Markdown.render(markdown)}`);
});

const escapeText = text => text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

// The error element the preview shows under a block, holding the renderer's own message for it.
const mermaidErrorHtml = async block => {
    const { createMermaid } = await import('mermaid/slim');
    const mermaid = createMermaid({ diagrams: mermaidDiagrams });
    mermaid.initialize({ deterministic: true });
    try {
        await mermaid.render('mermaid-1', block);
    } catch(e){
        return `<div class="mermaid-error">${escapeText(e.message)}</div>`;
    }
    throw new Error('the block rendered');
};

const badMermaidBlocks = {
    'with bad syntax': 'flowchart TD\n    A[unclosed --> B',
    'of a type outside the five (pie)': 'pie title Pets\n    "Dogs" : 386\n    "Cats" : 85',
};

for(const [name, block] of Object.entries(badMermaidBlocks)){
    test(`in mode edit a mermaid block ${name} is followed by its error's message while a valid block beside it renders`, async () => {
        const valid = mermaidBlocks.flowchart;
        const html = `${await Markdown.render(`before\n\n${codeBlock('mermaid', block)}\n\nbetween\n\n${codeBlock('mermaid', valid)}\n\nafter`, { mode: 'edit' })}`;
        const error = await mermaidErrorHtml(block);
        assert.ok(error.length > '<div class="mermaid-error"></div>'.length, error);
        assert.strictEqual(html, `<p>before</p>${await plainMermaid(block)}${error}<p>between</p>${await mermaidSvg(valid)}<p>after</p>`);
        assert.strictEqual(html.split('mermaid-error').length, 2, html);
    });

    test(`in mode view a mermaid block ${name} shows no error`, async () => {
        const html = `${await Markdown.render(`before\n\n${codeBlock('mermaid', block)}\n\nafter`, { mode: 'view' })}`;
        assert.strictEqual(html, `<p>before</p>${await plainMermaid(block)}<p>after</p>`);
        assert.ok(!html.includes('mermaid-error'), html);
    });
}

const rejectFlowchartWithHtml = async callback => {
    const loadFlowchart = mermaidDiagrams.flowchart;
    mermaidDiagrams.flowchart = () => Promise.reject(new Error('<img src=x onerror=alert(1)>'));
    try {
        await callback();
    } finally {
        mermaidDiagrams.flowchart = loadFlowchart;
    }
};

for(const allowHtml of [false, true]){
    test(`in mode edit with allowHtml ${allowHtml} a loader's error message holding HTML is shown escaped`, () => rejectFlowchartWithHtml(async () => {
        const block = mermaidBlocks.flowchart;
        const html = `${await Markdown.render(codeBlock('mermaid', block), { mode: 'edit', allowHtml })}`;
        assert.strictEqual(html, `${await plainMermaid(block)}<div class="mermaid-error">&lt;img src=x onerror=alert(1)&gt;</div>`);
        assert.ok(!html.includes('<img'), html);
    }));
}

test('in mode view a block whose loader rejects shows no error', () => rejectFlowchartWithHtml(async () => {
    const block = mermaidBlocks.flowchart;
    const html = `${await Markdown.render(codeBlock('mermaid', block), { mode: 'view' })}`;
    assert.strictEqual(html, await plainMermaid(block));
    assert.ok(!html.includes('mermaid-error'), html);
}));

test('in mode edit markdown whose mermaid blocks all render holds no error', async () => {
    const { flowchart, sequence } = mermaidBlocks;
    const html = `${await Markdown.render(`before\n\n${codeBlock('mermaid', flowchart)}\n\n${codeBlock('mermaid', sequence)}\n\nafter`, { mode: 'edit' })}`;
    assert.strictEqual(html, `<p>before</p>${await mermaidSvg(flowchart)}${await mermaidSvg(sequence, 'mermaid-2')}<p>after</p>`);
    assert.ok(!html.includes('mermaid-error'), html);
});

// A flowchart whose node A is clicked to url, rest following the quoted url on the click line.
const clickBlock = (url, rest = '') => `flowchart TD\n    A --> B\n    click A "${url}"${rest}`;

test('a mermaid click line to an https url with a tooltip renders as a link holding its title', async () => {
    const block = clickBlock('https://other.example.test/x', ' "Tip"');
    const html = `${await Markdown.render(codeBlock('mermaid', block))}`;
    assert.ok(html.includes('<title>Tip</title>'), html);
    assert.ok(html.includes('<a href="https://other.example.test/x">'), html);
    assert.strictEqual(html, await mermaidSvg(block));
});

for(const url of ['http://other.example.test/x', 'mailto:someone@other.example.test', '/posts/x', 'posts/x', '#heading-x']){
    test(`a mermaid click line to ${url} renders as a link`, async () => {
        const block = clickBlock(url);
        const html = `${await Markdown.render(codeBlock('mermaid', block))}`;
        assert.ok(html.includes(`<a href="${url}">`), html);
        assert.strictEqual(html, await mermaidSvg(block));
    });
}

test('a class diagram click href line renders as a link opening in a new tab', async () => {
    const block = 'classDiagram\n    class Foo\n    click Foo href "https://other.example.test/x" "tip"';
    const html = `${await Markdown.render(codeBlock('mermaid', block))}`;
    assert.ok(html.includes('<a href="https://other.example.test/x" target="_blank" rel="noopener noreferrer">'), html);
    assert.strictEqual(html, await mermaidSvg(block));
});

for(const url of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', 'ftp://other.example.test/x']){
    for(const allowHtml of [false, true]){
        test(`with allowHtml ${allowHtml} a mermaid click line to ${url} gives no link`, async () => {
            const html = `${await Markdown.render(codeBlock('mermaid', clickBlock(url)), { allowHtml })}`;
            assert.ok(html.startsWith('<svg') && html.endsWith('</svg>'), html);
            assert.ok(!html.includes('<a'), html);
            assert.ok(!html.includes(url), html);
        });
    }
}

const classClickBlock = 'classDiagram\n    class Foo\n    click Foo href "https://other.example.test/x" "tip"';
const diagramLinks = html => html.match(/<a [^>]*>/g) || [];

for(const url of ['https://other.example.test/x', 'http://other.example.test/x']){
    test(`externalLinkRel sets rel on a mermaid diagram link to ${url}`, async () => {
        const html = `${await Markdown.render(codeBlock('mermaid', clickBlock(url)), { externalLinkRel })}`;
        assert.deepStrictEqual(diagramLinks(html), [`<a href="${url}" rel="nofollow ugc">`]);
    });
}

test('externalLinkRel replaces the rel of a class diagram link to another host', async () => {
    const html = `${await Markdown.render(codeBlock('mermaid', classClickBlock), { externalLinkRel })}`;
    assert.deepStrictEqual(diagramLinks(html), ['<a href="https://other.example.test/x" target="_blank" rel="nofollow ugc">']);
});

for(const url of ['/posts/x', '#heading-x', 'http://blog.example.test/x', 'mailto:someone@other.example.test']){
    test(`externalLinkRel leaves a mermaid diagram link to ${url} without a rel`, async () => {
        const html = `${await Markdown.render(codeBlock('mermaid', clickBlock(url)), { externalLinkRel })}`;
        assert.deepStrictEqual(diagramLinks(html), [`<a href="${url}">`]);
    });
}

test('Markdown.render without externalLinkRel adds no rel to a mermaid diagram link to another host', async () => {
    const html = `${await Markdown.render(codeBlock('mermaid', clickBlock('https://other.example.test/x')))}`;
    assert.deepStrictEqual(diagramLinks(html), ['<a href="https://other.example.test/x">']);
});

test('Markdown.render without externalLinkRel keeps the rel of a class diagram link', async () => {
    const html = `${await Markdown.render(codeBlock('mermaid', classClickBlock))}`;
    assert.deepStrictEqual(diagramLinks(html), ['<a href="https://other.example.test/x" target="_blank" rel="noopener noreferrer">']);
});

test('externalLinkRel sets rel only on the external link of a mermaid diagram with two clicked nodes', async () => {
    const block = `${clickBlock('https://other.example.test/x')}\n    click B "/posts/x"`;
    const html = `${await Markdown.render(codeBlock('mermaid', block), { externalLinkRel })}`;
    assert.deepStrictEqual(diagramLinks(html), ['<a href="https://other.example.test/x" rel="nofollow ugc">', '<a href="/posts/x">']);
});
