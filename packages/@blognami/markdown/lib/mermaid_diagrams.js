// Each mermaid/slim diagram plugin id mapped to a lazy import of its package. Each specifier is a
// literal so the bundler can split it into a chunk; adding a diagram type is one line.
export const mermaidDiagrams = {
    __proto__: null,
    'flowchart': () => import('@mermaid-js/diagram-flowchart'),
    'sequence': () => import('@mermaid-js/diagram-sequence'),
    'class': () => import('@mermaid-js/diagram-class'),
    'state': () => import('@mermaid-js/diagram-state'),
    'er': () => import('@mermaid-js/diagram-er'),
};
