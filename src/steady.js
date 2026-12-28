/** An engine that is started when first needed, and once more when it stops
 * answering. A phone may shut the engine down while another app is open.
 * Waiting is counted in ticks, so time while the page sleeps does not count. */
export function steadyEngine(start, { patience = 15, tick = 1000 } = {}) {
  let running = null; // Promise<Engine>

  const life = () => (running ??= start());
  async function drop(broken) {
    if (running !== broken) return; // another question already did it
    running = null;
    await broken.then((engine) => engine.stop(), () => {});
  }
  function patient(promise) {
    return new Promise((ok, no) => {
      let ticks = 0;
      const timer = setInterval(() => { if (++ticks >= patience) { clearInterval(timer); no(new Error('no answer')); } }, tick);
      promise.then(ok, no).finally(() => clearInterval(timer));
    });
  }
  const ask = async (current, args) => patient((await current).analyze(...args));

  return {
    async analyze(...args) {
      const first = life();
      try { return await ask(first, args); } catch { await drop(first); }
      const second = life();
      try { return await ask(second, args); } catch (error) { await drop(second); throw error; }
    },
  };
}
