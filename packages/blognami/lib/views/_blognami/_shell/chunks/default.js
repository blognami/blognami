
import { CHUNKS_DIRECTORY } from '../../../../bundle.js';
import { PATHNAME as CLIENT_WORKER_PATHNAME } from '../client_worker.js.js';

const PREFIX = `/_blognami/_shell/${CHUNKS_DIRECTORY}/`;
const MAP_SUFFIX = '.map';
// One file name: no further segment, no '..', and no escape that could decode to either.
const FILE_NAME_PATTERN = /^(?!.*\.\.)[^/\\%]+\.js(\.map)?$/;

export default {
    async render(){
        const { pathname } = this.params._url;
        const fileName = pathname.slice(PREFIX.length);
        // An explicit 404, so an unknown name does not fall through to the app's own default view.
        if(!FILE_NAME_PATTERN.test(fileName)) return this.renderNotFound();
        const isMap = fileName.endsWith(MAP_SUFFIX);
        const contentType = isMap ? 'application/json' : 'text/javascript';
        // blognami-if(server,service-worker): return this.prebuiltAssets.handOver(pathname, contentType); // the Cloudflare Worker answers with the stored file
        const stored = await this.prebuiltAssets.read(pathname);
        if(stored !== undefined) return [200, { 'content-type': contentType }, [ stored ]];
        // A stored entry and its chunks come from one build, so the stored chunks are the whole set.
        if(await this.prebuiltAssets.read(CLIENT_WORKER_PATHNAME) !== undefined) return this.renderNotFound();
        const { chunks } = await this.jsBundler.build('clientWorker');
        const chunkName = isMap ? fileName.slice(0, -MAP_SUFFIX.length) : fileName;
        if(!Object.hasOwn(chunks, chunkName)) return this.renderNotFound();
        const { js, map } = chunks[chunkName];
        return [200, { 'content-type': contentType }, [ isMap ? map : js ]];
    },

    renderNotFound(){
        return [404, { 'content-type': 'text/plain' }, [ 'Not found' ]];
    }
};
