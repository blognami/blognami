
export default {
    meta(){
        this.addToClient();
    },

    async render(){
        const { LAZY_CHUNK_FIXTURE_VALUE } = await import('../../lazy_chunk_fixture.js');

        return this.renderHtml`<p>${LAZY_CHUNK_FIXTURE_VALUE}</p>`;
    }
};
