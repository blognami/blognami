import test from 'node:test';
import assert from 'node:assert';

import { Markdown } from './markdown.js';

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
