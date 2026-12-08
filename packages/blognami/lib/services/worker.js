
import { MissingResourceError } from '../missing_resource_error.js';

export default {
    meta(){
        this.addToClient();
    },

    create(){
        return this;
    },

    // Client worker only: listens on every port the window sends, since each send is a fresh one,
    // then tells the window it has started, which is what lets the window send a port. A message
    // on a port is { id, params }; the reply is { id, status, headers, body } or { id, miss: true }.
    start(){
        addEventListener('message', (event) => {
            const port = event.ports[0];
            if(!port) return;
            port.onmessage = async ({ data: { id, params } }) => {
                try {
                    const [ status, headers, body ] = await this.callHandler.handleCall(params);
                    if(status >= 200 && status < 300){
                        port.postMessage({ id, status, headers, body: Array.isArray(body) ? body.join('') : String(body) });
                        return;
                    }
                } catch (error) {
                    if(!(error instanceof MissingResourceError)) console.log(error);
                }
                port.postMessage({ id, miss: true });
            };
        });
        postMessage({ type: 'clientWorkerReady' });
    }
};
