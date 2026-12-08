---
section: docs
menu:
    path: ["Services", "serviceWorker"]
---
# serviceWorker

Service worker for offline-first PWA functionality.

## Interface

```javascript
this.serviceWorker.start()
this.serviceWorker.extractParams(request)
this.serviceWorker.extractUrl(request)
this.serviceWorker.extractHeaders(request)
```

## Description

The `serviceWorker` service runs in the client service worker, intercepting requests, extracting their params and posting them over a port to the `worker` service in the client worker, which runs them through `callHandler`, the same call handler pipeline as the server. With no port, a miss or no reply in 10 seconds it answers from the network.

## Examples

### Client Service Worker Bundle

```javascript
// View to serve the client service worker's JS
export default {
    async render() {
        const { js } = await this.jsBundler.build('clientServiceWorker');
        return [200, {
            'content-type': 'text/javascript'
        }, [
            `${js}\n//# sourceMappingURL=/service_worker.js.map`
        ]];
    }
}
```

### HTML Registration

```javascript
export default {
    async render() {
        const version = await this.version;
        const urlSearchParams = new URLSearchParams({ version });

        return this.renderHtml`
            <!DOCTYPE html>
            <html>
            <head>
                <meta name="blognami-service-worker-url"
                      content="/service_worker.js?${urlSearchParams}">
            </head>
            <body>...</body>
            </html>
        `;
    }
}
```

### Custom Request Handling

```javascript
export default {
    async handleRequest(request) {
        const params = await this.serviceWorker.extractParams(request);

        switch (params._method) {
            case 'GET':
                return this.handleGetRequest(params);
            case 'POST':
                return this.handlePostRequest(params);
            default:
                return fetch(request);
        }
    }
}
```

## Features

- Request interception in service worker scope
- Parameter extraction (URL, headers, body)
- Same rendering pipeline as server
- Automatic network fallback
- Version-based cache busting

## Automatic Behavior

The service worker automatically:
1. Intercepts fetch requests
2. Extracts parameters
3. Posts them over a port to the `worker` service in the client worker, which renders via `callHandler`
4. Answers from the network when the tab has no port, on a miss, or with no reply in 10 seconds

## Notes

- Requires HTTPS in production
- Automatically registered when supported
- Included in the `clientServiceWorker` bundle, the one the browser runs as the client service worker, and in the `serviceWorker` bundle, the server service worker's
- Fetches `/_blognami/_shell/version.json` itself for its own version, used for cache invalidation
