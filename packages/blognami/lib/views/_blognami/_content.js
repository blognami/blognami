
export const styles = ({ colors, fonts, breakpointFor, remify }) =>`
    .root {
        margin-top: ${remify(32)};
        --mermaid-fontFamily: arial, sans-serif;
    }

    .root img {
        height: auto;
    }

    .root a {
        color: ${colors.semantic.accent};
        text-decoration: underline;
        word-break: break-word;
        transition: opacity 0.15s ease;
    }

    .root a:hover {
        opacity: 0.75;
    }

    .root h1,
    .root h2,
    .root h3,
    .root h4,
    .root h5,
    .root h6 {
        line-height: 1.15;
        color: ${colors.gray[950]};
        letter-spacing: -0.02em;
    }

    .root h1 {
        font-size: ${remify(32)};
        font-weight: 700;
        color: ${colors.gray[900]};
        margin: 0 0 ${remify(16)} 0;
        line-height: 1.2;
    }

    .root h2 {
        font-size: ${remify(24)};
        font-weight: 600;
        color: ${colors.gray[900]};
        margin: ${remify(40)} 0 ${remify(16)} 0;
        line-height: 1.3;
    }

    .root h3 {
        font-size: ${remify(20)};
        font-weight: 600;
        color: ${colors.gray[900]};
        margin: ${remify(32)} 0 ${remify(12)} 0;
        line-height: 1.4;
    }

    .root h4 {
        font-size: ${remify(18)};
        font-weight: 600;
        color: ${colors.gray[900]};
        margin: ${remify(28)} 0 ${remify(10)} 0;
        line-height: 1.4;
    }

    .root h5 {
        font-size: ${remify(16)};
        font-weight: 600;
        color: ${colors.gray[900]};
        margin: ${remify(24)} 0 ${remify(8)} 0;
        line-height: 1.4;
    }

    .root h6 {
        font-size: ${remify(14)};
        font-weight: 600;
        color: ${colors.gray[800]};
        margin: ${remify(20)} 0 ${remify(8)} 0;
        line-height: 1.4;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .root hr {
        width: 100%;
        height: ${remify(1)};
        background-color: ${colors.gray[200]};
        border: 0;
    }

    .root p {
        color: ${colors.gray[600]};
        margin-bottom: ${remify(16)};
        line-height: 1.7;
    }

    .root blockquote:not([class]) {
        padding-left: ${remify(20)};
        border-left: ${remify(4)} solid ${colors.semantic.accent};
    }

    .root figcaption {
        margin-top: ${remify(16)};
        font-size: ${remify(14)};
        line-height: 1.4;
        color: ${colors.semantic.secondaryText};
        text-align: center;
    }

    .root pre {
        background-color: ${colors.gray[800]};
        color: ${colors.gray[50]};
        padding: ${remify(24)};
        border-radius: ${remify(8)};
        overflow-x: auto;
        max-width: 100%;
        margin: ${remify(24)} 0;
        font-family: 'SF Mono', Monaco, Inconsolata, 'Roboto Mono', Consolas, 'Courier New', monospace;
        font-size: ${remify(14)};
        line-height: 1.5;
        hyphens: none;
        white-space: pre;
        -webkit-overflow-scrolling: touch;
    }

    .root code {
        background-color: ${colors.gray[100]};
        color: ${colors.red[600]};
        padding: ${remify(2)} ${remify(4)};
        border-radius: ${remify(4)};
        font-size: 0.875em;
        font-family: 'SF Mono', Monaco, Inconsolata, 'Roboto Mono', Consolas, 'Courier New', monospace;
    }

    .root pre > code {
        max-width: ${remify(600)};
        display: block;
        overflow: auto;
    }

    .root pre code {
        background-color: transparent;
        color: inherit;
        padding: 0;
        border-radius: 0;
        font-size: inherit;
    }

    .root pre code [class~="hljs-comment"],
    .root pre code [class~="hljs-quote"] {
        color: ${colors.gray[400]};
    }

    .root pre code [class~="hljs-keyword"],
    .root pre code [class~="hljs-selector-tag"],
    .root pre code [class~="hljs-template-tag"],
    .root pre code [class~="hljs-doctag"] {
        color: ${colors.purple[300]};
    }

    .root pre code [class~="hljs-string"],
    .root pre code [class~="hljs-regexp"],
    .root pre code [class~="hljs-char"],
    .root pre code [class~="hljs-addition"] {
        color: ${colors.green[300]};
    }

    .root pre code [class~="hljs-number"],
    .root pre code [class~="hljs-literal"],
    .root pre code [class~="hljs-symbol"],
    .root pre code [class~="hljs-bullet"] {
        color: ${colors.orange[300]};
    }

    .root pre code [class~="hljs-title"],
    .root pre code [class~="hljs-section"] {
        color: ${colors.blue[300]};
    }

    .root pre code [class~="hljs-built_in"],
    .root pre code [class~="hljs-type"],
    .root pre code [class~="hljs-class"] {
        color: ${colors.amber[300]};
    }

    .root pre code [class~="hljs-attr"],
    .root pre code [class~="hljs-attribute"],
    .root pre code [class~="hljs-property"],
    .root pre code [class~="hljs-variable"],
    .root pre code [class~="hljs-template-variable"],
    .root pre code [class~="hljs-selector-id"],
    .root pre code [class~="hljs-selector-class"],
    .root pre code [class~="hljs-selector-attr"],
    .root pre code [class~="hljs-selector-pseudo"] {
        color: ${colors.sky[300]};
    }

    .root pre code [class~="hljs-name"],
    .root pre code [class~="hljs-deletion"] {
        color: ${colors.red[300]};
    }

    .root pre code [class~="hljs-meta"],
    .root pre code [class~="hljs-link"] {
        color: ${colors.teal[300]};
    }

    .root pre code [class~="hljs-emphasis"] {
        font-style: italic;
    }

    .root pre code [class~="hljs-strong"] {
        font-weight: bold;
    }

    .root svg[class~="mermaid"] {
        display: block;
        margin-left: auto;
        margin-right: auto;
    }

    .root [class~="mermaid-error"] {
        white-space: pre-wrap;
        font-family: 'SF Mono', Monaco, Inconsolata, 'Roboto Mono', Consolas, 'Courier New', monospace;
        font-size: ${remify(14)};
        color: ${colors.red[800]};
        background-color: ${colors.red[50]};
        border-left: ${remify(4)} solid ${colors.red[500]};
        padding: ${remify(24)};
        border-radius: ${remify(8)};
    }

    .root :not(pre) > code {
        padding: ${remify(4)};
        color: ${colors.semantic.accent};
        background-color: ${colors.gray[50]};
        border-radius: ${remify(3)};
    }

    .root iframe {
        display: block;
        width: 100%;
        overflow: hidden;
        border: 0;
    }

    .root > * + * {
        margin-top: ${remify(20)};
        margin-bottom: 0;
    }

    .root > hr,
    .root > blockquote {
        position: relative;
        margin-top: ${remify(40)};
    }

    .root > hr + *,
    .root > blockquote + * {
        margin-top: ${remify(40)};
    }

    .root > blockquote:not([class]),
    .root > ol,
    .root > ul,
    .root > dl,
    .root > p {
        font-size: ${remify(17)};
        letter-spacing: var(--content-letter-spacing, 0);
    }

    .root ul,
    .root ol,
    .root dl {
        padding-left: ${remify(28)};
    }

    .root li + li {
        margin-top: ${remify(8)};
    }

    ${breakpointFor('md')} {
        .root {
            margin-top: 0;
        }

        .root h1 {
            font-size: ${remify(40)};
            margin: 0 0 ${remify(24)} 0;
        }

        .root h2 {
            font-size: ${remify(32)};
            margin: ${remify(56)} 0 ${remify(20)} 0;
        }

        .root h3 {
            font-size: ${remify(24)};
            margin: ${remify(48)} 0 ${remify(16)} 0;
        }

        .root h4 {
            font-size: ${remify(20)};
            margin: ${remify(40)} 0 ${remify(12)} 0;
        }

        .root h5 {
            font-size: ${remify(18)};
            margin: ${remify(32)} 0 ${remify(10)} 0;
        }

        .root h6 {
            font-size: ${remify(16)};
            margin: ${remify(28)} 0 ${remify(10)} 0;
        }

        .root > * + * {
            margin-top: ${remify(28)};
        }

        .root > blockquote:not([class]),
        .root > ol,
        .root > ul,
        .root > dl,
        .root > p {
            font-size: var(--content-font-size, ${remify(19)});
        }
    }
`;

export default {
    render(){
        const { body, testId } = this.params;

        return this.renderHtml`
            <div class="${this.cssClasses.root}"${testId ? this.renderHtml` data-test-id="${testId}"` : ''}>
                ${body}
            </div>
        `;
    }
};
