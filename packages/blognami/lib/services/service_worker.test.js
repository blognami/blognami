import test from 'node:test';
import assert from 'node:assert';
import { MessageChannel } from 'node:worker_threads';

import serviceWorker from './service_worker.js';
import { MarkupNode } from 'haberdash/lib/markup_node.js';

const FILE_SIZE_LIMIT = 16;

// Not valid UTF-8, so a pass through text would change them.
const UPLOADED_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe, 0x00, 0x80]);

// Build a handleFetch `this` from the real service plus per-test overrides, so
// methods handleFetch calls on itself (e.g. parseAndSerializeIfHtml) are present.
const handlerContext = (overrides) => ({ ...serviceWorker, ...overrides });

const origin = 'https://app.test';

const MARKUP_TYPE = 'application/vnd.blognami.markup-node+json';

const multipartRequest = (file) => {
    const body = new FormData();
    body.append('title', 'Hello');
    body.append('featured', file);
    return new Request(`${origin}/_actions/admin/edit_post_meta`, { method: 'POST', body });
};

const uploadedFile = ({ bytes = UPLOADED_BYTES, type = 'image/png', name = 'pixel.png' } = {}) => new File([bytes], name, { type });

const serverBodyParams = async (file) => serviceWorker.extractFileParams.call(
    { config: { server: { limits: { fileSize: FILE_SIZE_LIMIT } } } },
    await serviceWorker.extractBodyParams(multipartRequest(file))
);

test("extractFileParams - a file part becomes { filename, mimeType, data } with the bytes intact", async () => {
    const params = await serverBodyParams(uploadedFile());

    assert.deepEqual(Object.keys(params).sort(), ['featured', 'title']);
    assert.equal(params.title, 'Hello');
    assert.deepEqual(Object.keys(params.featured).sort(), ['data', 'filename', 'mimeType']);
    assert.equal(params.featured.filename, 'pixel.png');
    assert.equal(params.featured.mimeType, 'image/png');
    assert.deepEqual(params.featured.data, UPLOADED_BYTES);
});

test("extractFileParams - a file of exactly the file-size limit is carried", async () => {
    const params = await serverBodyParams(uploadedFile({ bytes: new Uint8Array(FILE_SIZE_LIMIT) }));

    assert.equal(params.featured.data.length, FILE_SIZE_LIMIT);
    assert.equal(params._bodyErrors, undefined);
});

test("extractFileParams - an oversize file sets the size message on its field and is not passed on", async () => {
    const params = await serverBodyParams(uploadedFile({ bytes: new Uint8Array(FILE_SIZE_LIMIT + 1) }));

    assert.deepEqual(params._bodyErrors, { featured: `file too large - limit of ${FILE_SIZE_LIMIT} bytes has been reached` });
    assert.equal('featured' in params, false);
    assert.equal(params.title, 'Hello');
});

test("extractFileParams - a declared image/tiff sets the TIFF message on its field and is not passed on", async () => {
    const params = await serverBodyParams(uploadedFile({ type: 'image/tiff', name: 'scan.tiff' }));

    assert.deepEqual(Object.keys(params._bodyErrors), ['featured']);
    assert.match(params._bodyErrors.featured, /TIFF/);
    assert.match(params._bodyErrors.featured, /PNG, JPEG, GIF, SVG, WebP or AVIF/);
    assert.equal('featured' in params, false);
});

test("extractFileParams - an empty part is no file", async () => {
    const params = await serverBodyParams('');

    assert.deepEqual(params, { title: 'Hello', featured: '' });
});

test("extractFileParams - a field named _bodyErrors cannot stand in for a refusal", async () => {
    const body = new FormData();
    body.append('featured', uploadedFile({ type: 'image/tiff' }));
    body.append('_bodyErrors', 'sent');
    const request = new Request(`${origin}/upload`, { method: 'POST', body });

    const params = await serviceWorker.extractFileParams.call(
        { config: { server: { limits: { fileSize: FILE_SIZE_LIMIT } } } },
        await serviceWorker.extractBodyParams(request)
    );

    assert.deepEqual(Object.keys(params._bodyErrors), ['featured']);
});

test("extractBodyParams - the client path still gives a file part as the File it was sent as", async () => {
    const params = await serviceWorker.extractBodyParams(multipartRequest(uploadedFile()));

    assert.deepEqual(Object.keys(params).sort(), ['featured', 'title']);
    assert.equal(params.title, 'Hello');
    assert.ok(params.featured instanceof File);
    assert.equal(params.featured.name, 'pixel.png');
    assert.equal(params.featured.type, 'image/png');
    assert.deepEqual(new Uint8Array(await params.featured.arrayBuffer()), UPLOADED_BYTES);
});

const VERSION_URL = '/_blognami/_shell/version.json';
const PORT_REQUEST_TIMEOUT = 10000;
const FRAME_ACCEPT = `text/html, ${MARKUP_TYPE}`;
const HTML = '<p>net</p>';

const withStubbedLocation = (fn) => {
    const originalSelf = globalThis.self;
    globalThis.self = { location: { origin } };
    try {
        return fn();
    } finally {
        globalThis.self = originalSelf;
    }
};

const shouldHandleEvent = ({ url = `${origin}/posts`, mode = 'cors', range = false } = {}) => ({
    request: { url, mode, headers: new Headers(range ? { range: 'bytes=0-' } : {}) }
});

test("shouldHandleFetch - a cross-origin request is not handled", () => {
    withStubbedLocation(() => {
        assert.equal(serviceWorker.shouldHandleFetch(shouldHandleEvent({ url: 'https://cdn.other.test/font.woff2' })), false);
    });
});

test("shouldHandleFetch - an opaque (no-cors) request is not handled", () => {
    withStubbedLocation(() => {
        assert.equal(serviceWorker.shouldHandleFetch(shouldHandleEvent({ mode: 'no-cors' })), false);
    });
});

test("shouldHandleFetch - a range request is not handled", () => {
    withStubbedLocation(() => {
        assert.equal(serviceWorker.shouldHandleFetch(shouldHandleEvent({ range: true })), false);
    });
});

test("shouldHandleFetch - a routable same-origin request is handled", () => {
    withStubbedLocation(() => {
        assert.equal(serviceWorker.shouldHandleFetch(shouldHandleEvent()), true);
    });
});

const okVersionResponse = () => new Response(JSON.stringify({ version: '0.2.0', minWorkerVersion: '0.1.0' }), { status: 200 });

const htmlResponse = (status = 200) => new Response(HTML, { status, headers: { 'content-type': 'text/html', 'x-from': 'network' } });

const frameRequest = (accept = FRAME_ACCEPT) => new Request(`${origin}/posts`, { headers: { Accept: accept } });

const nextTurn = () => new Promise(resolve => setImmediate(resolve));

// Starts a fresh copy of the service as the client service worker, running `version`, against
// stubbed globals: version.json answers with versionResponse and every other fetch with the one
// networkResponse.
const withWorker = async ({ version = '0.2.0', versionResponse = okVersionResponse, networkResponse = htmlResponse(), overrides = {} }, fn) => {
    const original = {
        fetch: globalThis.fetch,
        self: globalThis.self,
        clients: globalThis.clients,
        addEventListener: globalThis.addEventListener,
        log: console.log
    };
    const service = handlerContext(overrides);
    const listeners = {};
    const posted = [];
    const versionChecks = [];
    let started = false;
    let unregisters = 0;
    globalThis.fetch = async (resource) => {
        if(resource !== VERSION_URL) return networkResponse;
        if(!started) return new Response(JSON.stringify({ version }));
        versionChecks.push(resource);
        return versionResponse();
    };
    globalThis.self = { location: { origin }, registration: { unregister: async () => { unregisters++; } } };
    globalThis.clients = { get: async (id) => ({ postMessage: (message) => posted.push({ id, message }) }) };
    globalThis.addEventListener = (type, listener) => { listeners[type] = listener; };
    console.log = () => {};
    try {
        service.start();
        await nextTurn();
        started = true;
        return await fn({ service, listeners, posted, networkResponse, unregisters: () => unregisters, versionChecks });
    } finally {
        globalThis.fetch = original.fetch;
        globalThis.self = original.self;
        globalThis.clients = original.clients;
        globalThis.addEventListener = original.addEventListener;
        console.log = original.log;
    }
};

// Sends a port for clientId through start()'s message listener, as the window does for a tab.
// answer stands in for the client worker: it takes each message's params and returns the reply's
// { status, headers, body }, or nothing for a miss. Returns the messages posted on the port and a
// reply function for a reply answer never gives.
const connectClientWorker = (t, listeners, clientId, answer) => {
    const { port1, port2 } = new MessageChannel();
    t.after(() => {
        port1.close();
        port2.close();
    });
    const received = [];
    const reply = (id, result) => port2.postMessage(result ? { id, ...result } : { id, miss: true });
    port2.onmessage = async ({ data }) => {
        received.push(data);
        reply(data.id, await answer(data.params));
    };
    listeners.message({ ports: [port1], source: { id: clientId } });
    return { received, reply };
};

const textReply = (body) => ({ status: 200, headers: { 'content-type': 'text/plain' }, body });

const miss = async () => {};

// A client worker that never replies; started resolves once it has the message.
const hungClientWorker = (t, listeners, clientId) => {
    let connection;
    const started = new Promise(resolve => {
        connection = connectClientWorker(t, listeners, clientId, () => {
            resolve();
            return new Promise(() => {});
        });
    });
    return { ...connection, started };
};

// Runs handleFetch against a hung client worker and resolves, once the timeout has passed, to
// its response.
const responseAfterTimeout = async (t, service, event, started) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const responding = service.handleFetch(event);
    await started;
    t.mock.timers.tick(PORT_REQUEST_TIMEOUT);
    t.mock.timers.reset();
    return responding;
};

const assertSerializedHtml = async (response, status = 200) => {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('content-type'), MARKUP_TYPE);
    assert.equal(response.headers.get('x-from'), 'network');
    assert.equal(MarkupNode.deserialize(await response.text()).toString(), HTML);
};

test("start - adds the install, activate, fetch and message listeners", async () => {
    await withWorker({}, async ({ listeners }) => {
        assert.deepEqual(Object.keys(listeners).sort(), ['activate', 'fetch', 'install', 'message']);
    });
});

test("start - a message with no port is ignored", async () => {
    await withWorker({}, async ({ listeners }) => {
        assert.doesNotThrow(() => listeners.message({ ports: [], source: { id: 'tab-no-port-sent' } }));
    });
});

test("handleFetch - ?_disableServiceWorker unregisters and passes through without a version check", async () => {
    await withWorker({}, async ({ service, networkResponse, unregisters, versionChecks }) => {
        const response = await service.handleFetch({ request: new Request(`${origin}/posts?_disableServiceWorker`) });
        assert.equal(response, networkResponse);
        assert.equal(unregisters(), 1);
        assert.equal(versionChecks.length, 0);
    });
});

test("handleFetch - a non-OK version.json while online unregisters and passes through", async () => {
    await withWorker({ versionResponse: () => new Response('gone', { status: 404 }) }, async ({ service, networkResponse, unregisters }) => {
        const response = await service.handleFetch({ request: frameRequest() });
        assert.equal(response, networkResponse);
        assert.equal(unregisters(), 1);
    });
});

test("handleFetch - a minWorkerVersion above its own version unregisters the client service worker", async () => {
    const versionResponse = () => new Response(JSON.stringify({ version: '0.2.0', minWorkerVersion: '0.2.0' }), { status: 200 });
    await withWorker({ version: '0.1.0', versionResponse }, async ({ service, networkResponse, unregisters }) => {
        const response = await service.handleFetch({ request: frameRequest() });
        assert.equal(response, networkResponse);
        assert.equal(unregisters(), 1);
    });
});

test("handleFetch - a version at or above minWorkerVersion keeps the client service worker", async () => {
    await withWorker({ version: '0.1.0' }, async ({ service, networkResponse, unregisters }) => {
        const response = await service.handleFetch({ request: frameRequest('text/html') });
        assert.equal(unregisters(), 0);
        assert.equal(response, networkResponse);
    });
});

test("handleFetch - the version.json check is cached between requests", async () => {
    await withWorker({}, async ({ service, versionChecks }) => {
        await service.handleFetch({ request: frameRequest('text/html') });
        await service.handleFetch({ request: frameRequest('text/html') });
        assert.equal(versionChecks.length, 1);
    });
});

test("handleFetch - a handled reply from the client's port becomes the response", async (t) => {
    await withWorker({}, async ({ service, listeners }) => {
        connectClientWorker(t, listeners, 'tab-handled', async () => ({ status: 201, headers: { 'content-type': 'text/plain' }, body: 'from port' }));
        const response = await service.handleFetch({ clientId: 'tab-handled', request: frameRequest() });
        assert.equal(response.status, 201);
        assert.equal(response.headers.get('content-type'), 'text/plain');
        assert.equal(await response.text(), 'from port');
    });
});

test("handleFetch - a handled text/html reply is serialized when Accept carries the markup type", async (t) => {
    await withWorker({}, async ({ service, listeners }) => {
        const { received } = connectClientWorker(t, listeners, 'tab-handled-html', async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body: '<p>hi</p>' }));
        const response = await service.handleFetch({ clientId: 'tab-handled-html', request: frameRequest() });
        assert.equal(response.headers.get('content-type'), MARKUP_TYPE);
        assert.equal(MarkupNode.deserialize(await response.text()).toString(), '<p>hi</p>');
        assert.equal(received.length, 1);
    });
});

test("handleFetch - the posted params are the extracted ones, with _url as a string", async (t) => {
    await withWorker({}, async ({ service, listeners }) => {
        const { received } = connectClientWorker(t, listeners, 'tab-params', async () => textReply('ok'));
        await service.handleFetch({
            clientId: 'tab-params',
            request: new Request(`${origin}/posts?page=2`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"title":"Hello"}' })
        });
        assert.equal(received.length, 1);
        const { id, params } = received[0];
        assert.equal(typeof id, 'number');
        assert.equal(params._url, `${origin}/posts?page=2`);
        assert.equal(params._method, 'POST');
        assert.equal(params._headers['content-type'], 'application/json');
        assert.equal(params.page, '2');
        assert.equal(params.title, 'Hello');
    });
});

test("handleFetch - a second port for the same client id replaces the first", async (t) => {
    await withWorker({}, async ({ service, listeners }) => {
        const first = connectClientWorker(t, listeners, 'tab-replaced', async () => textReply('first'));
        connectClientWorker(t, listeners, 'tab-replaced', async () => textReply('second'));
        const response = await service.handleFetch({ clientId: 'tab-replaced', request: frameRequest() });
        assert.equal(await response.text(), 'second');
        assert.equal(first.received.length, 0);
    });
});

test("handleFetch - a miss from the client's port is answered from the network", async (t) => {
    await withWorker({}, async ({ service, listeners, networkResponse }) => {
        connectClientWorker(t, listeners, 'tab-miss', miss);
        const response = await service.handleFetch({ clientId: 'tab-miss', request: frameRequest('text/html') });
        assert.equal(response, networkResponse);
    });
});

test("handleFetch - no port is answered from the network and the client is asked to resend one", async () => {
    await withWorker({}, async ({ service, posted, networkResponse }) => {
        const response = await service.handleFetch({ clientId: 'tab-without-port', request: frameRequest('text/html') });
        assert.equal(response, networkResponse);
        await nextTurn();
        assert.deepEqual(posted, [{ id: 'tab-without-port', message: { type: 'resendClientWorkerPort' } }]);
    });
});

test("handleFetch - a hard navigation, which has no client id, asks no client for a port", async () => {
    await withWorker({}, async ({ service, posted, networkResponse }) => {
        const response = await service.handleFetch({ clientId: '', request: frameRequest('text/html') });
        assert.equal(response, networkResponse);
        await nextTurn();
        assert.deepEqual(posted, []);
    });
});

test("handleFetch - no reply within the timeout is answered from the network, and a late reply is ignored", async (t) => {
    await withWorker({}, async ({ service, listeners, posted, networkResponse }) => {
        const { received, reply, started } = hungClientWorker(t, listeners, 'tab-timeout');
        const response = await responseAfterTimeout(t, service, { clientId: 'tab-timeout', request: frameRequest('text/html') }, started);
        assert.equal(response, networkResponse);
        assert.deepEqual(posted, []);

        reply(received[0].id, textReply('late'));
        await nextTurn();

        connectClientWorker(t, listeners, 'tab-timeout', async () => textReply('next'));
        const next = await service.handleFetch({ clientId: 'tab-timeout', request: frameRequest('text/html') });
        assert.equal(await next.text(), 'next');
    });
});

test("handleFetch - params that cannot be extracted are answered from the network", async (t) => {
    const overrides = { extractParams: async () => { throw new Error('boom'); } };
    await withWorker({ overrides }, async ({ service, listeners, networkResponse }) => {
        const { received } = connectClientWorker(t, listeners, 'tab-no-params', async () => textReply('unused'));
        const response = await service.handleFetch({ clientId: 'tab-no-params', request: frameRequest('text/html') });
        assert.equal(response, networkResponse);
        await nextTurn();
        assert.equal(received.length, 0);
    });
});

test("handleFetch - params that cannot be posted are answered from the network", async (t) => {
    const overrides = { extractParams: async () => ({ _url: new URL(`${origin}/posts`), unpostable: () => {} }) };
    await withWorker({ overrides }, async ({ service, listeners, networkResponse }) => {
        const { received } = connectClientWorker(t, listeners, 'tab-unpostable', async () => textReply('unused'));
        const response = await service.handleFetch({ clientId: 'tab-unpostable', request: frameRequest('text/html') });
        assert.equal(response, networkResponse);
        await nextTurn();
        assert.equal(received.length, 0);
    });
});

for(const status of [200, 404]){
    test(`handleFetch - after a miss a ${status} network html response is serialized, with one message posted on the port`, async (t) => {
        await withWorker({ networkResponse: htmlResponse(status) }, async ({ service, listeners }) => {
            const { received } = connectClientWorker(t, listeners, `tab-serialized-${status}`, miss);
            const response = await service.handleFetch({ clientId: `tab-serialized-${status}`, request: frameRequest() });
            await assertSerializedHtml(response, status);
            await nextTurn();
            assert.equal(received.length, 1);
        });
    });
}

test("handleFetch - with no port a network html response is serialized", async () => {
    await withWorker({ networkResponse: htmlResponse(404) }, async ({ service }) => {
        const response = await service.handleFetch({ clientId: 'tab-serialized-no-port', request: frameRequest() });
        await assertSerializedHtml(response, 404);
    });
});

test("handleFetch - after a timeout a network html response is serialized, with one message posted on the port", async (t) => {
    await withWorker({}, async ({ service, listeners }) => {
        const { received, started } = hungClientWorker(t, listeners, 'tab-serialized-timeout');
        const response = await responseAfterTimeout(t, service, { clientId: 'tab-serialized-timeout', request: frameRequest() }, started);
        await assertSerializedHtml(response);
        await nextTurn();
        assert.equal(received.length, 1);
    });
});

test("handleFetch - without the markup type in Accept a network html response is returned as fetched", async (t) => {
    await withWorker({}, async ({ service, listeners, networkResponse }) => {
        const { received } = connectClientWorker(t, listeners, 'tab-no-accept', miss);
        const response = await service.handleFetch({ clientId: 'tab-no-accept', request: frameRequest('text/html') });
        assert.equal(response, networkResponse);
        assert.equal(await response.text(), HTML);
        assert.equal(received.length, 1);
    });
});

test("handleFetch - a non-html network response is returned as fetched", async (t) => {
    const networkResponse = new Response('{"a":1}', { status: 200, headers: { 'content-type': 'application/json' } });
    await withWorker({ networkResponse }, async ({ service, listeners }) => {
        const { received } = connectClientWorker(t, listeners, 'tab-non-html', miss);
        const response = await service.handleFetch({ clientId: 'tab-non-html', request: frameRequest() });
        assert.equal(response, networkResponse);
        assert.equal(await response.text(), '{"a":1}');
        assert.equal(received.length, 1);
    });
});
