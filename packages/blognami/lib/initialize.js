
import { Component } from './component.js';

import { Workspace } from './workspace.js';

// Window only: some browsers expose navigator.serviceWorker inside a dedicated worker,
// and the client worker must not register or start anything itself.
if (typeof navigator != 'undefined' && typeof document != 'undefined' && "serviceWorker" in navigator) {
    (async () => {
        try {
            // Escape hatch: when the page carries our reserved ?_disableServiceWorker
            // flag, skip registration entirely. The worker unregisters itself when it
            // sees the flag, so re-registering here would just recreate it on the same
            // load and defeat the bypass.
            if(new URL(location.href).searchParams.has('_disableServiceWorker')) return;

            let scriptUrl = Component.instanceFor(document).head.find('meta[name="blognami-service-worker-url"]')?.params.content;
            if(!scriptUrl) return;

            const clientWorkerUrl = Component.instanceFor(document).head.find('meta[name="blognami-client-worker-url"]')?.params.content;
            if(clientWorkerUrl) {
                // A client worker that fails to start must not stop registration: every
                // request then falls through to the network and the server renders.
                try {
                    const clientWorker = new Worker(clientWorkerUrl, { type: 'module' });

                    // new Worker does not throw when its script fails to load, so a port is sent
                    // only once the client worker has said it started, and never after its error
                    // event: a port to a client worker that never runs holds every request for
                    // the client service worker's timeout.
                    let clientWorkerReady = false;
                    let clientWorkerFailed = false;

                    // A port can be transferred once, so every send is a fresh channel.
                    const sendClientWorkerPort = () => {
                        if(!clientWorkerReady || clientWorkerFailed) return;
                        const { controller } = navigator.serviceWorker;
                        if(!controller) return;
                        const { port1, port2 } = new MessageChannel();
                        clientWorker.postMessage(null, [port1]);
                        controller.postMessage(null, [port2]);
                    };

                    clientWorker.addEventListener('message', (event) => {
                        if(event.data?.type != 'clientWorkerReady') return;
                        clientWorkerReady = true;
                        sendClientWorkerPort();
                    });
                    // A script that fails to load gives an error event with no message.
                    clientWorker.addEventListener('error', (event) => {
                        clientWorkerFailed = true;
                        console.error(`Client worker failed to start with ${event.message ?? 'no error message'}`);
                    });
                    navigator.serviceWorker.addEventListener('controllerchange', sendClientWorkerPort);
                    navigator.serviceWorker.addEventListener('message', (event) => {
                        if(event.data?.type == 'resendClientWorkerPort') sendClientWorkerPort();
                    });
                } catch (error) {
                    console.error(`Client worker failed to start with ${error}`);
                }
            }

            const registration = await navigator.serviceWorker.getRegistration(scriptUrl);

            // We deliberately unregister + re-register on every full load rather than
            // reusing the existing registration via registration.update(). In Blognami
            // full reloads are rare (navigation patches the DOM), so this runs seldom and
            // is cheap — and it doubles as a recovery affordance: a hard refresh always
            // yields a pristine worker, clearing any wedged runtime state. update() would
            // only swap on a code change, so a runtime-wedged worker would survive a reload.
            if(registration) await registration.unregister();

            await navigator.serviceWorker.register(scriptUrl, {
                scope: "./",
                updateViaCache: "none"
            });
        } catch (error) {
            console.error(`Service worker registration failed with ${error}`);
        }
    })();
}

// blognami-if(client,worker): Workspace.run(function() { return this.worker.start(); });
// blognami-if(client,service-worker): Workspace.run(function() { return this.serviceWorker.start(); });