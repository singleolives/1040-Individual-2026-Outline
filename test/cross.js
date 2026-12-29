/* writes the same made-up households for this app and for PolicyEngine-US, one per state */
const E = require('../src/engine.js'), ST = require('../src/states.js'); const fs = require('fs');
const w = (who, b, x) => Object.assign({ who, employer: 'E', b1: b, b2: 0, b3: Math.min(b, 184500), b4: Math.round(Math.min(b, 184500) * .062), b5: b, b6: Math.round(b * .0145) }, x);
const kid = (n, y) => ({ first: 'K' + n, last: 'T', ssn: '1', rel: 'Son', dob: y + '-06-15', months: 12 });
const C = {
  A: { status: 'S', you: { dob: '1986-06-01' }, w2: [w('you', 60000)] },
  B: { status: 'MFJ', you: { dob: '1986-06-01' }, sp: { dob: '1986-06-01' }, deps: [kid(1, 2016), kid(2, 2021)], w2: [w('you', 75000), w('sp', 45000)] },
  C: { status: 'HOH', you: { dob: '1990-06-01' }, deps: [kid(1, 2018)], w2: [w('you', 30000)] },
  D: { status: 'S', you: { dob: '1996-06-01' }, w2: [w('you', 15000)] },
  E: { status: 'S', you: { dob: '1976-06-01' }, w2: [w('you', 250000)], gains: { ltP: 50000, ltC: 0 } },
  F: { status: 'MFJ', you: { dob: '1954-06-01' }, sp: { dob: '1954-06-01' }, ssa: [{ who: 'you', benefits: 36000 }], r: [{ who: 'you', gross: 40000, taxable: 40000, kind: 'normal', pt: 'db' }], int: [{ amt: 5000 }] },
  G: { status: 'MFJ', you: { dob: '1976-06-01' }, sp: { dob: '1976-06-01' }, w2: [w('you', 600000)] },
  H: { status: 'S', you: { dob: '1980-06-01' }, sc: [{ gross: 80000 }] },
  I: { status: 'MFJ', you: { dob: '1976-06-01' }, sp: { dob: '1976-06-01' }, w2: [w('you', 200000)], item: { realEst: 12000, mort: 20000, cash: 10000 } }
};
const out = {}; for (const k in C) { const r = E.compute(C[k]); const f = r.F.f1040; out[k] = { agi: f['11a'], ti: f['15'], tax: f['24c'] - f['32c'], eic: f['27a'], ctc: f['19'] + f['28'], st: {} }; for (const s in ST.NAMES) { const e = ST.estimate(s, C[k], r); out[k].st[s] = [e.net, e.tax, (e.refundable || []).map(x => x.join(':')).join(',')]; } }
fs.writeFileSync(process.argv[2], JSON.stringify({ cases: C, out }));
