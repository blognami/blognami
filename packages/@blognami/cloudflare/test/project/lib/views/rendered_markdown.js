// Answers the markdown in `value` as `renderMarkdown` renders it, with no options, so `mermaid` stays on.
export default {
    async render(){
        return [200, { 'content-type': 'text/html' }, [`${await this.renderMarkdown(this.params.value)}`]];
    }
};
