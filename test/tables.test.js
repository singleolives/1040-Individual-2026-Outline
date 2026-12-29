const E = require('../src/engine.js'), T = require('./irs-tables.json'); let bad = 0, n = 0;
const lim = 12;
for (const [lo, hi, s, j, m, h] of T.tax) for (const x of [lo, Math.floor((lo + hi) / 2), hi - 1]) for (const [st, v] of [['S', s], ['MFJ', j], ['QSS', j], ['MFS', m], ['HOH', h]]) { n++; const g = E.taxOn(x, st); if (g !== v && bad++ < lim) console.log('tax', x, st, 'got', g, 'IRS', v); }
console.log('tax table checks', n, 'mismatches', bad); let b2 = 0, n2 = 0; const L = [];
for (const r of T.eic) for (const x of [Math.max(1, r[0]), r[1] - 1]) for (let k = 0; k < 4; k++) for (const J of [0, 1]) { n2++; const v = r[2 + k + 4 * J], g = E.eicAt(x, k, !!J); if (g !== v) { b2++; L.push([x, k, J, g, v]); } }
console.log('EIC table checks', n2, 'mismatches', b2, JSON.stringify(L.slice(0, 40)));
process.exitCode = bad + b2 ? 1 : 0;
