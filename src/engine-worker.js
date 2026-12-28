// Runs KataGo's own analysis engine. The page sends one JSON question per
// message and gets one JSON line per answer.
import { SMALL, HUMAN, readParts } from './download.js';

const CONFIG = `logToStderr = true
reportAnalysisWinratesAs = BLACK
numAnalysisThreads = 1
numSearchThreads = 2
nnMaxBatchSize = 2
numEigenThreadsPerModel = 2
maxBoardSizeForNNBuffer = 9
nnCacheSizePowerOfTwo = 14
nnMutexPoolSizePowerOfTwo = 10
nodeTableShardsPowerOfTwo = 11
`;
const fail = (error) => postMessage({ fatal: String(error?.message ?? error) });
let module;

async function start(human) {
  const factory = (await import('../engine/katago.mjs')).default;
  let small = await readParts(SMALL);
  let large = human ? await readParts(HUMAN) : null;
  const args = ['analysis', '-config', '/engine.cfg', '-model', '/small.bin', '-quit-without-waiting'];
  if (large) args.push('-human-model', '/human.bin');
  let detail = '';
  module = await factory({
    arguments: args,
    preRun: [(m) => {
      m.FS.writeFile('/engine.cfg', CONFIG);
      m.FS.writeFile('/small.bin', small, { canOwn: true });
      if (large) m.FS.writeFile('/human.bin', large, { canOwn: true });
      small = large = null;
    }],
    print(line) {
      if (!line.startsWith('{')) return;
      if (module.FS.analyzePath('/small.bin').exists) { // both networks are in the engine now
        module.FS.unlink('/small.bin');
        if (human) module.FS.unlink('/human.bin');
      }
      postMessage({ line });
    },
    printErr(line) { if (/error|exception|failed|could not/i.test(line)) detail = line; },
    onAbort: fail,
    onExit: (code) => fail(detail || `engine stopped (${code})`),
  });
}

onmessage = ({ data }) => {
  if (data.start) start(data.start.human).then(() => postMessage({ started: true })).catch(fail);
  else module.ccall('katago_input', null, ['string'], [data.line]);
};
