import { parentPort } from 'worker_threads';

// Simulate heavy encryption CPU work
function simulateHeavyEncryption() {
    const start = Date.now();
    while (Date.now() - start < 2000) {
        // expensive CPU loop for 2 seconds
        Math.sqrt(Math.random());
    }
}

parentPort?.on('message', () => {
    simulateHeavyEncryption();
    parentPort?.postMessage({ done: true });
});