// Plays the games it is sent, one at a time, and sends back how each ended (core.test.mjs).
import { parentPort } from 'node:worker_threads';
import { Bot } from '../tools/bots.mjs';
parentPort.on('message', ({ k, seed, style }) => {
  const { how, stuck } = new Bot(seed, style).play();
  parentPort.postMessage({ k, how, stuck });
});
