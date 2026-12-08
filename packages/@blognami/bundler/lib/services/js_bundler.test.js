import test from 'node:test';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

import { Bundle } from 'blognami';

import jsBundler from './js_bundler.js';

const fixture = `
console.log('client: unswapped'); // blognami-if(client): console.log('client: swapped');
console.log('server,service-worker: unswapped'); // blognami-if(server,service-worker): console.log('server,service-worker: swapped');
console.log('client,window: unswapped'); // blognami-if(client,window): console.log('client,window: swapped');
console.log('client,service-worker: unswapped'); // blognami-if(client,service-worker): console.log('client,service-worker: swapped');
console.log('client,worker: unswapped'); // blognami-if(client,worker): console.log('client,worker: swapped');
`;

const expectedSwaps = {
    window: ['client', 'client,window'],
    clientServiceWorker: ['client', 'client,service-worker'],
    clientWorker: ['client', 'client,worker'],
    serviceWorker: ['server,service-worker']
};

const markers = ['client', 'server,service-worker', 'client,window', 'client,service-worker', 'client,worker'];

const lazyModulePath = fileURLToPath(import.meta.resolve('haberdash/lib/constants.js'));
const lazyModule = `export const load = () => import(${JSON.stringify(lazyModulePath)}); console.log(load);`;
const LAZY_MODULE_TEXT = 'typeof addEventListener';

Object.keys(expectedSwaps).forEach(name => {
    test(`jsBundler applies only the swaps whose flags the ${name} bundle carries`, async () => {
        const { js } = await jsBundler.buildBundle([fixture], Bundle.for(name).flags);

        markers.forEach(marker => {
            const swapped = expectedSwaps[name].includes(marker);
            assert.equal(js.includes(`'${marker}: swapped'`) || js.includes(`"${marker}: swapped"`), swapped, `blognami-if(${marker}) swapped in ${name}`);
            assert.equal(js.includes(`'${marker}: unswapped'`) || js.includes(`"${marker}: unswapped"`), !swapped, `blognami-if(${marker}) unswapped in ${name}`);
        });
    });
});

const pathFor = url => JSON.stringify(fileURLToPath(url));

Object.keys(expectedSwaps).forEach(name => {
    test(`jsBundler forces IS_SERVER true in the serviceWorker bundle alone (${name})`, async () => {
        const module = `import { IS_SERVER } from ${pathFor(import.meta.resolve('haberdash/lib/constants.js'))}; console.log(IS_SERVER);`;
        const { js } = await jsBundler.buildBundle([module], Bundle.for(name).flags);

        assert.equal(js.includes('IS_SERVER = true'), name == 'serviceWorker');
        assert.equal(js.includes('typeof addEventListener'), name != 'serviceWorker');
    });
});

test('jsBundler makes importAll do nothing in the serviceWorker bundle and keeps haberdash/node out', async () => {
    const module = `import { importAll } from ${pathFor(new URL('./import_all.js', import.meta.resolve('blognami')))}; console.log(importAll);`;
    const { js } = await jsBundler.buildBundle([module], Bundle.for('serviceWorker').flags);

    assert.match(js, /importAll = \(\) => \{\s*\}/);
    assert.equal(js.includes('haberdash/node/index.js'), false);
});

test('jsBundler splits an import()ed module of the clientWorker bundle into a chunk the entry imports', async () => {
    const { flags } = Bundle.for('clientWorker');
    const { js, map, chunks } = await jsBundler.buildBundle([lazyModule], flags);
    const names = Object.keys(chunks);

    assert.equal(names.length, 1);
    assert.match(names[0], /^constants-[A-Z0-9]+\.js$/);
    assert.equal(typeof map, 'string');
    assert.equal(typeof chunks[names[0]].map, 'string');
    assert.equal(js.includes(`./chunks/${names[0]}`), true);
    assert.equal(chunks[names[0]].js.includes(LAZY_MODULE_TEXT), true);
    assert.equal(js.includes(LAZY_MODULE_TEXT), false);
    assert.equal(chunks[names[0]].js.trimEnd().endsWith(`//# sourceMappingURL=${names[0]}.map`), true);

    const second = await jsBundler.buildBundle([lazyModule], flags);
    assert.deepEqual(Object.keys(second.chunks), names);
});

Object.keys(expectedSwaps).filter(name => name != 'clientWorker').forEach(name => {
    test(`jsBundler inlines an import()ed module in the ${name} bundle, with no chunks`, async () => {
        const result = await jsBundler.buildBundle([lazyModule], Bundle.for(name).flags);

        assert.equal('chunks' in result, false);
        assert.equal(result.js.includes(name == 'serviceWorker' ? 'IS_SERVER = true' : LAZY_MODULE_TEXT), true);
    });
});
