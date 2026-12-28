/** An engine that is started when first needed, and once more when it stops
 * answering. A phone may shut the engine down while another app is open.
 * Waiting is counted in ticks, so time while the page sleeps does not count.
 * `start` gets a signal that aborts when its engine is no longer wanted. */
export function steadyEngine(start, { patience = 15, startPatience = 90, tick = 1000 } = {}) {
  let running = null; // { engine: Promise<Engine>, abort }

  function patient(promise, limit) {
    return new Promise((ok, no) => {
      let ticks = 0;
      const timer = setInterval(() => { if (++ticks >= limit) { clearInterval(timer); no(new Error('no answer')); } }, tick);
      promise.then(ok, no).finally(() => clearInterval(timer));
    });
  }
  function life() {
    if (!running) {
      const control = new AbortController();
      running = { engine: patient(start(control.signal), startPatience), abort: () => control.abort() };
    }
    return running;
  }
  function drop(broken) {
    if (running !== broken) return; // another question already did it
    running = null;
    broken.engine.catch(() => {});
    broken.abort();
  }
  const ask = async ({ engine }, args) => patient((await engine).analyze(...args), patience);

  return {
    async analyze(...args) {
      const first = life();
      try { return await ask(first, args); } catch { drop(first); }
      const second = life();
      try { return await ask(second, args); } catch (error) { drop(second); throw error; }
    },
  };
}
