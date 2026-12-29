/* IRS Assurance Testing System, tax year 2026, scenario 14 (irs.gov/pub/irs-efile/ty26-1040-ats-scenario-14.pdf): every amount the IRS shows */
const E = require('../src/engine.js');
const r = E.compute({ status: 'S', state: 'NY', digital: false, immigYou: true, you: { first: 'John', last: 'Rosen', ssn: '400-00-1414', dob: '1990-01-01' },
  deps: [{ first: 'George', last: 'Rosen', ssn: '400-00-1401', rel: 'Son', dob: '2015-01-01', months: 12 }, { first: 'Abigail', last: 'Rosen', ssn: '400-00-1402', rel: 'Daughter', dob: '2017-01-01', months: 12 }],
  w2: [{ who: 'you', employer: 'Willow Farms', b1: 35000, b2: 2000, b3: 35000, b4: 2170, b5: 35000, b6: 508 }] }).F.f1040;
const want = { '1a': 35000, '1z': 35000, '9': 35000, '11a': 35000, '12e': 16100, '14': 16100, '15': 18900, '16': 2023, '18': 2023, '19': 2023, '22': 0, '24a': 0, '25a': 2000, '27a': 4971, '28': 2377, '32a': 7348, '32c': 7348, '33': 9348, '34': 9348, '35a': 9348 };
let bad = 0; for (const k in want) if ((r[k] || 0) !== want[k]) { bad++; console.log('line', k, 'app', r[k], 'IRS', want[k]); }
console.log('IRS scenario 14:', Object.keys(want).length, 'lines,', bad, 'mismatches'); process.exitCode = bad ? 1 : 0;

/* scenario 13, the lines this app covers. Farm profit goes in as a business (same Schedule SE math); the IRS example leaves 13b blank, so a carried loss and a non-active business zero it (an active one would get the $400 minimum of section 199A(i)). */
const q = E.compute({ status: 'MFJ', state: 'TX', immigYou: true, immigSp: true, you: { first: 'William', last: 'Birch', ssn: '400-00-1313', dob: '1964-01-01' }, sp: { first: 'Nancy', last: 'Birch', ssn: '400-00-1234', dob: '1960-01-01' },
  w2: [{ who: 'you', b1: 125000, b2: 20000, b3: 125000, b4: 7750, b5: 125000, b6: 1813, ot: 5000 }], div: [{ payer: 'x', ord: 1000 }], gains: { ltP: 56516, ltC: 0 }, sc: [{ who: 'you', gross: 10000, material: false }], qbiCarry: 90000, s1a: { cars: [{ vin: '1HGCM82633A000000', interest: 5000, newVeh: true, usAsm: true }] } }).F.f1040;
const w13 = { '1z': 125000, '3b': 1000, '7a': 56516, '8': 10000, '9': 192516, '10': 707, '11a': 191809, '12e': 33850, '13a': 13491, '15': 144468, '16': 16896, '23': 1413, '24a': 18309 };
let b2 = 0; for (const k in w13) if ((q[k] || 0) !== w13[k]) { b2++; console.log('line', k, 'app', q[k], 'IRS', w13[k]); }
console.log('IRS scenario 13:', Object.keys(w13).length, 'lines,', b2, 'mismatches'); if (b2) process.exitCode = 1;
