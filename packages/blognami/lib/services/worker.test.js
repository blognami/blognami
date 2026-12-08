import test from 'node:test';
import assert from 'node:assert';

import worker from './worker.js';
import { MissingResourceError } from '../missing_resource_error.js';

// Runs start() against stubbed worker globals, returning what it did in order and the message
// listener it added.
const start = (handleCall) => {
    const { addEventListener: originalAddEventListener, postMessage: originalPostMessage } = globalThis;
    const calls = [];
    let listener;
    globalThis.addEventListener = (type, fn) => {
        calls.push(['addEventListener', type]);
        listener = fn;
    };
    globalThis.postMessage = (message) => calls.push(['postMessage', message]);
    try {
        worker.start.call({ callHandler: { handleCall } });
    } finally {
        globalThis.addEventListener = originalAddEventListener;
        globalThis.postMessage = originalPostMessage;
    }
    return { calls, listener };
};

// Sends the started service a port, posts one message on it and resolves to the reply.
const reply = async (handleCall, message = { id: 7, params: { _method: 'GET' } }) => {
    const { listener } = start(handleCall);
    const posted = [];
    const port = { postMessage: (data) => posted.push(data) };
    listener({ ports: [port] });
    await port.onmessage({ data: message });
    assert.equal(posted.length, 1);
    return posted[0];
};

const withCapturedLog = async (fn) => {
    const originalLog = console.log;
    const logged = [];
    console.log = (...args) => logged.push(args);
    try {
        return await fn(logged);
    } finally {
        console.log = originalLog;
    }
};

test("start - posts the ready message to the window after adding its message listener", () => {
    const { calls } = start(async () => [200, {}, 'ok']);
    assert.deepEqual(calls, [
        ['addEventListener', 'message'],
        ['postMessage', { type: 'clientWorkerReady' }]
    ]);
});

test("start - a 2xx result is replied with its status, headers and the joined body", async () => {
    let received;
    const params = { _method: 'GET', page: '2' };
    const message = await reply(async (params) => {
        received = params;
        return [201, { 'content-type': 'text/plain' }, ['a', 'b']];
    }, { id: 7, params });
    assert.equal(received, params);
    assert.deepEqual(message, { id: 7, status: 201, headers: { 'content-type': 'text/plain' }, body: 'ab' });
});

test("start - a body that is not an array is replied as a string", async () => {
    const message = await reply(async () => [200, {}, 42]);
    assert.deepEqual(message, { id: 7, status: 200, headers: {}, body: '42' });
});

test("start - a non-2xx result is a miss", async () => {
    for(const status of [199, 300, 404]){
        const message = await reply(async () => [status, { 'content-type': 'text/html' }, ['nope']]);
        assert.deepEqual(message, { id: 7, miss: true });
    }
});

test("start - a MissingResourceError is a miss and is not logged", async () => {
    await withCapturedLog(async (logged) => {
        const message = await reply(async () => { throw new MissingResourceError(); });
        assert.deepEqual(message, { id: 7, miss: true });
        assert.equal(logged.length, 0);
    });
});

test("start - a non-MissingResourceError is a miss and is logged", async () => {
    await withCapturedLog(async (logged) => {
        const error = new Error('boom');
        const message = await reply(async () => { throw error; });
        assert.deepEqual(message, { id: 7, miss: true });
        assert.ok(logged.some(args => args.includes(error)));
    });
});

test("start - an html result is replied as html, not serialized", async () => {
    const message = await reply(async () => [200, { 'content-type': 'text/html' }, ['<p>hi</p>']]);
    assert.deepEqual(message, { id: 7, status: 200, headers: { 'content-type': 'text/html' }, body: '<p>hi</p>' });
});

test("start - a message with no port is ignored", () => {
    const { listener } = start(async () => [200, {}, 'ok']);
    assert.doesNotThrow(() => listener({ ports: [] }));
});
