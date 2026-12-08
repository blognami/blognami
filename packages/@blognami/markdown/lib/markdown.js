

import { Class } from './class.js';
import { MarkupNode } from './markup_node.js';
import { Html } from './html.js';
import { inflector } from '@blognami/utils';
import { highlightLanguages } from './highlight_languages.js';

// One highlighter per language module, with only that language registered, so a block's HTML
// never depends on which other languages were loaded before it.
const highlighters = new Map();

const headingSlug = (text) =>
    inflector.dasherize(`${text}`.toLowerCase())
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

export const Markdown = Class.extend().include({
    meta(){
        this.assignProps({
            render(value, options = {}){
                return this.new(value, options).render();
            }
        });
    },

    initialize(value, options = {}){
        const { mode = 'view', allowHtml = false, externalLinkRel, highlight = true } = options;
        this.value = value;
        this.mode = mode;
        this.allowHtml = allowHtml;
        this.externalLinkRel = externalLinkRel;
        this.highlight = highlight;
    },

    async render(){
        const virtualNode = await MarkupNode.fromMarkdown(this.value || '').render();

        const idCounters = {};

        virtualNode.children.forEach(heading => {
            const matches = heading.type.match(/^h([1-6])$/);
            if(!matches) return;
            const text = heading.text;
            let id = `heading-${headingSlug(text)}`;
            if(id in idCounters){
                idCounters[id]++;
                id = `${id}-${idCounters[id]}`;
            } else {
                idCounters[id] = 1;
            }
            heading.attributes.id = id;
        });

        virtualNode.children.forEach(paragraph => {
            if(paragraph.type != 'p') return;
            const text = paragraph.children[0];
            if(!text || text.type != '#text') return;
            const { value } = text.attributes;
            const matches = value.match(/^\/([^\/\s]*)(.*)$/);
            if(!matches){
                delete paragraph.attributes['data-line-number'];
                return
            }
            if(this.mode == 'view'){
                paragraph.type = '#text';
                paragraph.attributes = { value: '' };
                paragraph.children = [];
                return;
            }
            const name = matches[1];
            const args = matches[2].trim();

            paragraph.type = 'div';
            paragraph.attributes = {
                ...paragraph.attributes,
                'data-component': 'blognami-frame',
                'data-url': `/_markdown_slash_blocks/${name}?args=${new URLSearchParams({ args })}`,
            };
            paragraph.children = [];
        });

        if(this.externalLinkRel){
            const { rel, host } = this.externalLinkRel;
            const base = new URL(`http://${host}`);
            virtualNode.traverse(node => {
                if(node.type != 'a' || !node.attributes.href) return;
                try {
                    const url = new URL(node.attributes.href, base);
                    if(!['http:', 'https:'].includes(url.protocol)) return;
                    if(url.host != base.host) node.attributes.rel = rel;
                } catch(e){
                    // an href that is not a URL is left as it is
                }
            });
        }

        const codeBlocks = [];
        if(this.highlight) virtualNode.traverse(code => {
            if(code.type != 'code' || !code.safe || code.parent?.type != 'pre') return;
            const matches = `${code.attributes.class || ''}`.match(/^language-(.+)$/);
            if(!matches) return;
            if(code.children.length != 1 || code.children[0].type != '#text') return;
            const loadLanguage = highlightLanguages[matches[1].toLowerCase()];
            if(loadLanguage) codeBlocks.push({ code, loadLanguage });
        });

        if(codeBlocks.length){
            let highlightJs;
            try {
                ({ default: highlightJs } = await import('highlight.js/lib/core'));
            } catch(e){
                // without the highlighter every block is left plain
            }
            for(const { code, loadLanguage } of highlightJs ? codeBlocks : []){
                try {
                    const { default: language } = await loadLanguage();
                    let highlighter = highlighters.get(language);
                    if(!highlighter){
                        highlighter = highlightJs.newInstance();
                        highlighter.registerLanguage('language', language);
                        highlighters.set(language, highlighter);
                    }
                    const { value } = highlighter.highlight(code.children[0].attributes.value, { language: 'language', ignoreIllegals: true });
                    const highlighted = await MarkupNode.fromHtml(value);
                    highlighted.traverse(node => {
                        if(node.type == 'span') node.safe = true;
                    });
                    code.children = highlighted.children;
                    code.children.forEach(child => child.parent = code);
                } catch(e){
                    // a block that cannot be highlighted is left plain
                }
            }
        }

        if(!this.allowHtml) virtualNode.sanitize();

        return Html.new(virtualNode.toString());
    }
});