
import { CHUNKS_DIRECTORY } from 'blognami';

const OUTPUT_DIR = 'build/static-assets';
const BASE_URL = 'http://127.0.0.1/';
const CHUNKS_DIR = `_blognami/_shell/${CHUNKS_DIRECTORY}`;
const CHUNKS_VIEW = `${CHUNKS_DIR}/default`;
const MAP_SUFFIX = '.map';

const ASSETS = [
    ['_blognami/_shell/window.js', '/_blognami/_shell/window.js'],
    ['_blognami/_shell/window.js.map', '/_blognami/_shell/window.js.map'],
    ['_blognami/_shell/service_worker.js.map', '/_blognami/_shell/service_worker.js.map'],
    ['_blognami/_shell/styles.css', '/_blognami/_shell/styles.css'],
    ['service_worker.js', '/service_worker.js'],
    ['_blognami/_shell/client_worker.js', '/_blognami/_shell/client_worker.js'],
    ['_blognami/_shell/client_worker.js.map', '/_blognami/_shell/client_worker.js.map']
];

export default {
    meta(){
        this.annotate({
            description: 'Bundles the shell\'s static assets (window.js, styles.css, service_worker.js, the client worker entry client_worker.js, their source maps, and the client worker\'s chunks with their source maps) in the build/static-assets directory.'
        });
    },

    async run(){
        // Force on-the-fly rendering, so a rebuild never copies the stale prebuilt files it is replacing.
        this.serviceManager.intercept('prebuiltAssets', () => ({ read: () => undefined }));

        const { inProjectRootDir, generateDir, removeDir, writeFile } = this.fsBuilder;

        await inProjectRootDir(async () => {
            await generateDir(OUTPUT_DIR, async () => {
                const write = async (viewName, pathname) => {
                    // renderView rather than callHandler.handleCall, so guard views (and the database) are never reached
                    const [ , , body ] = this.callHandler.normalizeResponse(await this.renderView(viewName, { _url: new URL(pathname, BASE_URL) }));
                    // writeFile rather than generateFile, which renders through Text and reads the existing file
                    await writeFile(pathname.replace(/^\//, ''), body.join(''));
                };

                for(const [viewName, pathname] of ASSETS) await write(viewName, pathname);

                // Removed first, so the directory holds this build's chunks and none from an earlier one.
                await removeDir(CHUNKS_DIR);
                for(const chunkName of Object.keys((await this.jsBundler.build('clientWorker')).chunks)){
                    await write(CHUNKS_VIEW, `/${CHUNKS_DIR}/${chunkName}`);
                    await write(CHUNKS_VIEW, `/${CHUNKS_DIR}/${chunkName}${MAP_SUFFIX}`);
                }
            });
        });
    }
};
