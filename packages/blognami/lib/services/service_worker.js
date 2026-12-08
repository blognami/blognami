
import { MarkupNode } from 'haberdash/lib/markup_node.js';

import { MissingResourceError } from '../missing_resource_error.js';

// How long (ms) to trust a single /_blognami/_shell/version.json identity +
// kill-epoch check before re-fetching, so the guard can run on every request
// (not just navigations) without hitting the network per request.
const APP_CHECK_TTL = 5000;

// How long (ms) the client worker has to reply before the network's answer is used.
const PORT_REQUEST_TIMEOUT = 10000;

const VERSION_PATH = '/_blognami/_shell/version.json';

const MARKUP_NODE_TYPE = 'application/vnd.blognami.markup-node+json';

const TIFF_MIME_TYPE = 'image/tiff';

const TIFF_REFUSAL = 'TIFF images are not supported - upload a PNG, JPEG, GIF, SVG, WebP or AVIF image';

export default {
    create(){
        return this;
    },

    // Client service worker only.
    start(){
        this.ports = new Map();
        this.pending = new Map();
        this.lastId = 0;

        addEventListener("install", (event) => {
            event.waitUntil(skipWaiting());
        });

        addEventListener('activate', (event) => {
            event.waitUntil(clients.claim());
        });

        addEventListener("fetch", (event) => {
            if(!this.shouldHandleFetch(event)) return;
            event.respondWith(this.handleFetch(event));
        });

        // Each tab's window sends the port to its client worker; a second port for the same
        // client id replaces the first.
        addEventListener('message', (event) => {
            const port = event.ports[0];
            if(!port) return;
            this.ports.set(event.source.id, port);
            port.onmessage = ({ data }) => this.pending.get(data.id)?.(data);
        });

        this.version = fetch(VERSION_PATH).then(response => response.json()).then(data => data.version);

        this.version.then(version => {
            console.log(`Worker started. Running version ${JSON.stringify(version)}.`);
        });
    },

    shouldHandleFetch(event){
        const { request } = event;
        if(new URL(request.url).origin !== self.location.origin) return false;
        if(request.mode === 'no-cors') return false;
        if(request.headers.has('range')) return false;
        return true;
    },

    async handleFetch(event){
        // Escape hatch: our own reserved ?_disableServiceWorker flag force-clears a
        // wedged worker — unregister this worker and pass the request straight through
        // to the network instead of routing it. initialize.js skips re-registration on
        // the same load so a fresh worker isn't immediately recreated.
        if(new URL(event.request.url, 'http://127.0.0.1').searchParams.has('_disableServiceWorker')){
            await self.registration.unregister();
            return fetch(event.request);
        }

        const now = Date.now();
        if(!this.appCheck || now - this.appCheck.at >= APP_CHECK_TTL){
            this.appCheck = {
                at: now,
                isApp: fetch(VERSION_PATH, { cache: 'no-store' })
                    .then(async response => {
                        if(!response.ok) return false;
                        const { minWorkerVersion } = await response.json().catch(() => ({}));
                        return !((await this.version) < minWorkerVersion);
                    })
                    .catch(() => !navigator.onLine)
            };
        }

        if(!(await this.appCheck.isApp)){
            await self.registration.unregister();
            return fetch(event.request);
        }

        const request1 = event.request.clone();
        const request2 = event.request.clone();

        const port = this.ports.get(event.clientId);

        // A hard navigation has an empty clientId, so there is no tab to ask.
        if(!port && event.clientId) clients.get(event.clientId).then(client => client?.postMessage({ type: 'resendClientWorkerPort' }));

        try {
            const params = await this.extractParams(request1);
            // Resolves to the client worker's reply, or to nothing when it has not replied in
            // time; a reply that arrives after that finds nothing pending and is ignored.
            const reply = port && await new Promise(resolve => {
                const id = ++this.lastId;
                // A URL cannot be posted, so it goes as its string.
                port.postMessage({ id, params: { ...params, _url: String(params._url) } });
                const timer = setTimeout(() => {
                    this.pending.delete(id);
                    resolve();
                }, PORT_REQUEST_TIMEOUT);
                this.pending.set(id, reply => {
                    clearTimeout(timer);
                    this.pending.delete(id);
                    resolve(reply);
                });
            });
            if(reply && !reply.miss){
                const { status, headers, body } = reply;
                return this.parseAndSerializeIfHtml(new Response(body, { status, headers }), event.request);
            }
            return this.parseAndSerializeIfHtml(await fetch(request2), event.request);
        } catch (error) {
            if(!(error instanceof MissingResourceError)) console.log(error);
            return this.parseAndSerializeIfHtml(await fetch(request2), event.request);
        }
    },

    // When a request opts into the markup-node type via Accept, re-emit any
    // text/html response — whether rendered locally or fetched from the network as
    // a fallback, and whatever its status — as a serialized MarkupNode, so the
    // window never has to parse HTML. The status is preserved, so an html error
    // page still arrives as the right status, just pre-parsed.
    async parseAndSerializeIfHtml(response, request){
        if(!(request.headers?.get('Accept') ?? '').includes(MARKUP_NODE_TYPE)) return response;
        if(!(response.headers.get('content-type') ?? '').includes('text/html')) return response;
        const node = await new MarkupNode().appendHtml(await response.text());
        const headers = new Headers(response.headers);
        headers.set('content-type', MARKUP_NODE_TYPE);
        headers.delete('content-length');
        headers.delete('content-encoding');
        return new Response(node.serialize(), { status: response.status, statusText: response.statusText, headers });
    },

    async extractParams(request){
        return {
            ...(await this.extractUrlParams(request)),
            ...(await this.extractBodyParams(request)),
            _method: request.method,
            _url: this.extractUrl(request),
            _headers: this.extractHeaders(request)
        };
    },

    extractUrl(request){
        return new URL(request.url, 'http://127.0.0.1');
    },

    extractUrlParams(request){
        const out = {};
        this.extractUrl(request).searchParams.forEach((value, key) => {
            out[key] = value;
        });
        return out;
    },

    extractHeaders(request){
        const out = {};
        for(let [key, value] of request.headers){
            out[key] = value;
        }
        return out;
    },

    async extractBodyParams(request){
        if(!request.method.match(/^POST|PUT|PATCH$/)) return {};
        const contentType = request.headers.get('content-type') ?? '';
        if(contentType == 'application/json') return request.json();
        const out = {};
        try {
            if(contentType.match(/^multipart\/form-data/)){
                const formData = await request.formData();
                for(let [key, value] of formData){
                    out[key] = value;
                }
            }
        } catch (error){}
        return out; // blognami-if(server,service-worker): return this.extractFileParams(out);
    },

    // Server service worker only: a file reaches the engine as the Node server gives one, but as
    // uploaded, since nothing there can resize an image or convert a TIFF.
    async extractFileParams(params){
        const { fileSize } = (await this.config).server.limits;
        const out = {};
        const errors = {};
        for(const [key, value] of Object.entries(params)){
            if(!(value instanceof File)){
                out[key] = value;
            } else if(value.size > fileSize){
                errors[key] = `file too large - limit of ${fileSize} bytes has been reached`;
            } else if(value.type == TIFF_MIME_TYPE){
                errors[key] = TIFF_REFUSAL;
            } else {
                out[key] = { filename: value.name, mimeType: value.type, data: new Uint8Array(await value.arrayBuffer()) };
            }
        }
        // Last, so a field of the same name cannot stand in for it.
        if(Object.keys(errors).length) out._bodyErrors = errors;
        return out;
    }
};
