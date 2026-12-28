import { fromGtp } from '../../src/engine.js';

/** 'E5 D7' -> Black E5, White D7 */
export const line = (text) => text.split(' ').map((g, i) => ({ color: 'BW'[i % 2], point: fromGtp(g) }));
