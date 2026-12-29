/* Federal Form 1040 engine, tax year 2026. Every figure below was read from the 2026 IRS form,
   instruction, tax table or Rev. Proc. 2025-32 named beside it. Plain JS: browser + node. */
(function (root) {
'use strict';
const MAR = s => s === 'MFJ' || s === 'QSS';
const P = {
  year: 2026,
  std: { S: 16100, MFS: 16100, MFJ: 32200, QSS: 32200, HOH: 24150 },
  stdAged: { S: 2050, HOH: 2050, MFJ: 1650, MFS: 1650, QSS: 1650 },
  rates: [.10, .12, .22, .24, .32, .35, .37],
  br: { S: [12400, 50400, 105700, 201775, 256225, 640600], MFJ: [24800, 100800, 211400, 403550, 512450, 768700],
        MFS: [12400, 50400, 105700, 201775, 256225, 384350], HOH: [17700, 67450, 105700, 201750, 256200, 640600] },
  cg0: { S: 49450, MFS: 49450, MFJ: 98900, QSS: 98900, HOH: 66200 },
  cg15: { S: 545500, MFS: 306850, MFJ: 613700, QSS: 613700, HOH: 579600 },
  ssBase: 184500, ssMax: 11439,
  eic: { earn: [8680, 13020, 18290, 18290], max: [664, 4427, 7316, 8231], rin: [.0765, .34, .40, .45], rout: [.0765, .1598, .2106, .2106],
         start: [10860, 23890, 23890, 23890], startJ: [18140, 31160, 31160, 31160], inv: 12200 }
};
P.br.QSS = P.br.MFJ;
const R = x => { x = +x || 0; return x < 0 ? -Math.floor(-x + .5 + 1e-7) : Math.floor(x + .5 + 1e-7); };
const N = x => { const v = typeof x === 'number' ? x : parseFloat(String(x == null ? '' : x).replace(/[$,\s]/g, '')); return isFinite(v) ? v : 0; };
const pos = x => Math.max(0, x);
const sum = (a, f) => (a || []).reduce((t, x) => t + N(f(x)), 0);
const r4 = x => Math.round(x * 1e6) / 1e6;

function rateTax(x, st) { let t = 0, lo = 0; const b = P.br[st]; for (let i = 0; i < 7; i++) { const hi = i < 6 ? b[i] : Infinity; if (x > lo) t += (Math.min(x, hi) - lo) * P.rates[i]; lo = hi; } return t; }
/* Under $100,000 the IRS requires the Tax Table (tax on the midpoint of the row); above it, the Tax Computation Worksheet. */
function taxOn(x, st) {
  x = R(x); if (x <= 0) return 0;
  if (x >= 100000) return R(rateTax(x, st));
  if (x < 5) return 0;
  let lo, hi; if (x < 15) { lo = 5; hi = 15; } else if (x < 25) { lo = 15; hi = 25; } else if (x < 3000) { lo = Math.floor(x / 25) * 25; hi = lo + 25; } else { lo = Math.floor(x / 50) * 50; hi = lo + 50; }
  return R(rateTax((lo + hi) / 2, st));
}
/* EIC Table: $50 rows, credit figured at the row midpoint. */
function eicAt(x, kids, joint) {
  x = R(x); if (x < 1) return 0; /* the row that contains a threshold gets the maximum */ const e = P.eic, k = Math.min(3, kids), st = (joint ? e.startJ : e.start)[k];
  const mid = Math.floor(x / 50) * 50 + 25;
  const end = st + e.max[k] / e.rout[k];
  const row = Math.floor(x / 50) * 50; let c = row + 50 > e.earn[k] ? e.max[k] : Math.min(e.max[k], mid * e.rin[k]);
  if (row >= st) c = Math.min(c, e.max[k] - (mid - st) * e.rout[k]);
  if (x >= end) return 0;
  // last partial row: IRS averages between row start and the completed phase-out amount
  const lo = Math.floor(x / 50) * 50; if (lo < end && lo + 50 > end) c = e.max[k] - ((lo + end) / 2 - st) * e.rout[k];
  if (c <= 0) return 0; return Math.max(0, R(c));
}
const iso = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : '';
const aged65 = p => !!iso(p && p.dob) && p.dob < '1962-01-02';
const bornBy = (p, d) => !!iso(p && p.dob) && p.dob <= d;

function deps(inp, ctx) {
  const childRel = /^(son|daughter|stepchild|foster child|brother|sister|half sibling|step sibling|grandchild|niece|nephew|descendant)/i;
  return (inp.deps || []).map(d => {
    const o = Object.assign({}, d), dob = iso(d.dob), rel = childRel.test(d.rel || '');
    const bornThisYear = dob >= '2026-01-01', half = bornThisYear || N(d.months) > 6;
    const u17 = dob >= '2010-01-01', u19 = dob >= '2008-01-01', u24 = dob >= '2003-01-01';
    const ageOK = u19 || (d.student && u24) || d.disabled;
    o.qc = rel && half && ageOK && !!dob; o.half = half;
    o.ctc = !ctx.isDep && o.qc && u17 && d.ssnValid !== false && d.citizen !== false && ctx.anySSN;
    o.odc = !ctx.isDep && !o.ctc && d.citizen !== false;
    if (!o.ctc && !o.qc && d.qrOK === false) o.odc = false;
    o.eic = rel && half && ageOK && !!dob && d.ssnValid !== false && d.inUS !== false;
    o.careOK = dob >= '2013-01-01' || dob > '' && +dob.slice(0, 4) === 2013 || d.disabled;
    return o;
  });
}

function schC(b) {
  const c = {}, e = b.exp || {}; const g = k => R(N(e[k]));
  c['1'] = R(N(b.gross)); c['2'] = R(N(b.returns)); c['3'] = c['1'] - c['2'];
  const k = b.cogs || {}; const has = ['beg', 'purch', 'labor', 'mat', 'oth', 'end'].some(x => N(k[x]));
  if (has) { c['35'] = R(N(k.beg)); c['36'] = R(N(k.purch)); c['37'] = R(N(k.labor)); c['38'] = R(N(k.mat)); c['39'] = R(N(k.oth)); c['40'] = c['35'] + c['36'] + c['37'] + c['38'] + c['39']; c['41'] = R(N(k.end)); c['42'] = c['40'] - c['41']; }
  c['4'] = c['42'] || 0; c['5'] = c['3'] - c['4']; c['6'] = R(N(b.otherInc)); c['7'] = c['5'] + c['6'];
  let t = 0; for (const l of ['8', '9', '10', '11', '12', '13', '14', '15', '16a', '16b', '17', '18', '19', '20a', '20b', '21', '22', '23', '24a', '25', '26', '27a']) { c[l] = g(l); t += c[l]; }
  c['24b'] = R(N(e.meals) * .5); t += c['24b'];
  const o = (b.other || []).filter(x => N(x.amt)); c['48'] = sum(o, x => R(N(x.amt))); c['27b'] = c['48']; t += c['27b'];
  c['28'] = t; c['29'] = c['7'] - t;
  c['30'] = Math.min(R(Math.min(300, N(b.homeSqft)) * 5), pos(c['29'])); c['31'] = c['29'] - c['30'];
  return c;
}

function run(inp, itemize) {
  const F = {}, issues = [], seen = {}; const iss = (lvl, code, msg) => { if (!seen[code]) { seen[code] = 1; issues.push({ lvl, code, msg }); } };
  const st = inp.status || 'S', J = st === 'MFJ', M = st === 'MFS';
  const you = inp.you || {}, sp = J ? (inp.sp || {}) : {}; const ppl = J ? ['you', 'sp'] : ['you']; const per = { you, sp };
  const w2 = (inp.w2 || []).filter(w => ppl.includes(w.who || 'you')), who = w => w.who || 'you';
  const anySSN = you.workSSN !== false || (J && sp.workSSN !== false);
  const D = deps(inp, { isDep: !!you.dependent || (J && !!sp.dependent), anySSN });
  const f = F.f1040 = {}, s1 = F.s1 = {}, s2 = F.s2 = {}, s3 = F.s3 = {};
  const A = inp.adj || {}, G = inp.gains || {}, I = inp.item || {}, X = inp.s1a || {}, Y = inp.pay || {}, O = inp.oth || {};

  /* ---------- wages; Form 2441 Part III (taxable dependent care benefits feed line 1e) ---------- */
  f['1a'] = R(sum(w2, w => w.b1)); f['1b'] = R(N(O.household));
  const seBiz = (inp.sc || []).filter(b => ppl.includes(b.who || 'you')).map(b => ({ b, who: b.who || 'you', c: schC(b) }));
  const SE = {}; let halfSE = 0, seTax = 0;
  for (const p of ppl) {
    const net = seBiz.filter(x => x.who === p).reduce((t, x) => t + x.c['31'], 0); const e = { net };
    if (net !== 0) {
      e['2'] = net; e['3'] = net; e['4a'] = net > 0 ? R(net * .9235) : net; e['4c'] = e['4a'];
      if (e['4c'] >= 400) {
        e['6'] = e['4c']; e['8a'] = R(sum(w2.filter(w => who(w) === p), w => N(w.b3) + N(w.b7)));
        if (e['8a'] < P.ssBase) { e['8d'] = e['8a']; e['9'] = pos(P.ssBase - e['8d']); e['10'] = R(Math.min(e['6'], e['9']) * .124); } else { e['9'] = 0; e['10'] = 0; }
        e['11'] = R(e['6'] * .029); e['12'] = e['10'] + e['11']; e['13'] = R(e['12'] * .5); e.file = true; seTax += e['12']; halfSE += e['13'];
      }
    }
    e.half = e['13'] || 0; SE[p] = e;
  }
  F.se = SE; F.sc = seBiz;
  const wageOf = p => sum(w2.filter(w => who(w) === p), w => w.b1) + (p === 'you' ? N(O.household) : 0);
  const earnOf = p => R(wageOf(p)) + SE[p].net - SE[p].half;
  const careIn = inp.care || {}; const b10 = R(sum(w2, w => w.b10)); const care = F.f2441 = {}; let careTaxable = 0;
  const cp = D.filter(d => N(d.careExp) > 0 && d.careOK), nCare = cp.length, careExp = R(sum(cp, d => d.careExp));
  const deemed = p => N(careIn[p === 'you' ? 'deemYou' : 'deemSp']) * (nCare >= 2 ? 500 : 250);
  const cEarn = p => pos(earnOf(p)) + deemed(p);
  const mfsCareOK = !M || (inp.mfs || {}).apart;
  if (b10 > 0) {
    care['12'] = b10; care['13'] = 0; care['14'] = 0; care['15'] = b10; care['16'] = careExp; care['17'] = Math.min(b10, careExp); care['18'] = cEarn('you');
    care['19'] = J ? cEarn('sp') : care['18']; care['20'] = pos(Math.min(care['17'], care['18'], care['19'])); care['21'] = M && !mfsCareOK ? 3750 : 7500;
    care['22'] = 0; care['23'] = b10; care['24'] = 0; care['25'] = Math.min(care['20'], care['21']); care['26'] = pos(b10 - care['25']); careTaxable = care['26'];
    if (M && !mfsCareOK) iss('stop', 'care-mfs', 'Dependent-care benefits on a married-filing-separately return need your spouse’s earned income (Form 2441 line 19). This app does not handle that case.');
  }
  f['1e'] = careTaxable; f['1z'] = f['1a'] + f['1b'] + f['1e'];

  /* ---------- interest, dividends, retirement ---------- */
  const int = inp.int || [], div = inp.div || [], rr = (inp.r || []).filter(r => ppl.includes(r.who || 'you'));
  f['2a'] = R(sum(int, x => x.exempt) + sum(div, x => x.exempt)); f['2b'] = R(sum(int, x => x.amt)); f['3a'] = R(sum(div, x => x.qual)); f['3b'] = R(sum(div, x => x.ord));
  if (f['3a'] > f['3b']) iss('stop', 'qual>ord', 'Qualified dividends (1099-DIV box 1b) cannot be more than ordinary dividends (box 1a). Check your 1099-DIV entries.');
  const ira = rr.filter(r => r.ira), pen = rr.filter(r => !r.ira); const rTax = r => (r.kind === 'rollover' || r.kind === 'qcd') ? N(r.taxable) : N(r.taxable);
  f['4a'] = R(sum(ira, r => r.gross)); f['4b'] = R(sum(ira, rTax)); f['5a'] = R(sum(pen, r => r.gross)); f['5b'] = R(sum(pen, rTax));
  rr.forEach(r => { if (N(r.taxable) > N(r.gross)) iss('stop', '1099r', 'A 1099-R has a taxable amount larger than its gross distribution. Check boxes 1 and 2a.'); });
  if (f['4a'] === f['4b']) f['4a'] = 0; if (f['5a'] === f['5b']) f['5a'] = 0; // instructions: fully taxable -> only the b line
  f._roll = ira.some(r => r.kind === 'rollover'); f._qcd = ira.some(r => r.kind === 'qcd'); f._rollP = pen.some(r => r.kind === 'rollover');

  /* ---------- Schedule D ---------- */
  const d = F.sd = {}; const cgd = R(sum(div, x => x.capgain));
  const pr = (l, p, c, a) => { const P1 = R(N(p)), C = R(N(c)), Aj = R(N(a)); if (P1 || C || Aj) { d[l + 'd'] = P1; d[l + 'e'] = C; if (Aj) d[l + 'g'] = Aj; d[l + 'h'] = P1 - C + Aj; } return d[l + 'h'] || 0; };
  const stg = pr('1a', G.stP, G.stC) + pr('2', G.st2P, G.st2C, G.st2A), ltg = pr('8a', G.ltP, G.ltC) + pr('9', G.lt2P, G.lt2C, G.lt2A);
  const other8949 = ['st2P', 'st2C', 'lt2P', 'lt2C'].some(k => N(G[k]));
  d['6'] = R(N(G.stCarry)); d['14'] = R(N(G.ltCarry)); d['7'] = stg - d['6']; d['13'] = cgd; d['15'] = ltg + cgd - d['14']; d['16'] = d['7'] + d['15'];
  const needD = ['1ad', '1ae', '2d', '2e', '8ad', '8ae', '9d', '9e'].some(k => d[k]) || d['6'] || d['14']; d.file = !!needD;
  const capLim = M ? 1500 : 3000; let netCG = 0;
  if (needD) { if (d['16'] < 0) { d['21'] = Math.min(-d['16'], capLim); f['7a'] = -d['21']; } else f['7a'] = d['16']; netCG = d['15'] > 0 && d['16'] > 0 ? Math.min(d['15'], d['16']) : 0; }
  else { f['7a'] = cgd; netCG = cgd; f._noD = cgd > 0; }
  if (other8949) iss('check', '8949', 'You entered sales whose basis was not reported to the IRS or that need an adjustment. Those must also be listed one by one on Form 8949, which you need to complete and attach. The totals are on Schedule D lines 2 and 9.');

  /* ---------- Schedule 1 part I ---------- */
  const rf = inp.refund || {}; let refTax = 0;
  if (N(rf.amt) > 0 && rf.itemized) {
    const s25 = { S: 15750, MFS: 15750, MFJ: 31500, QSS: 31500, HOH: 23625 }[rf.status || st] + N(rf.boxes) * ((rf.status || st) === 'S' || (rf.status || st) === 'HOH' ? 2000 : 1600);
    const lost = pos(N(rf.salt5d) - N(rf.salt5e)); refTax = R(pos(Math.min(pos(N(rf.amt) - lost), pos(N(rf.sch17) - s25))));
    iss('check', 'refund', 'Your taxable state refund (Schedule 1 line 1) uses the 2025 State and Local Income Tax Refund Worksheet. If in 2025 you deducted sales tax, owed AMT, or had unused credits, use IRS Pub. 525 instead.');
  }
  s1['1'] = refTax; s1['3'] = seBiz.reduce((t, x) => t + x.c['31'], 0); s1['7'] = R(N(O.unemp));
  s1['8b'] = R(N(O.gambling)); s1['8g'] = R(N(O.akpfd)); s1['8h'] = R(N(O.jury)); s1['8i'] = R(N(O.prizes)); s1['8r'] = R(N(O.scholar)); s1['8z'] = R(N(O.misc)); s1.desc8z = O.miscDesc || '';

  /* ---------- Form 8889 per person ---------- */
  let hsaDed = 0, hsaTax = 0; F.hsa = {};
  for (const p of ppl) {
    const h = (inp.hsa || {})[p]; if (!h || !h.on) continue; const x = {}, fam = h.cov === 'family', mo = Math.min(12, N(h.months) || 12), a55 = bornBy(per[p], '1971-12-31');
    const married = J || M; x.fam = fam; x['2'] = R(N(h.contrib)); const cat = a55 ? R(1000 * mo / 12) : 0; const base = R((fam ? 8750 : 4400) * mo / 12), split = married && fam;
    x['3'] = base + (split ? 0 : cat); x['4'] = 0; x['5'] = x['3']; x['6'] = x['5']; x['7'] = split ? cat : 0; x['8'] = x['6'] + x['7'];
    x['9'] = R(sum(w2.filter(w => who(w) === p), w => w.hsa)); x['10'] = 0; x['11'] = x['9']; x['12'] = pos(x['8'] - x['11']); x['13'] = Math.min(x['2'], x['12']);
    if (x['2'] > x['13'] || x['11'] > x['8']) iss('stop', 'hsa-excess-' + p, 'HSA contributions are over the 2026 limit (' + x['8'].toLocaleString() + ' for this person). Excess contributions need Form 5329 unless withdrawn by the due date. This app does not prepare Form 5329.');
    x['14a'] = R(N(h.dist)); x['14b'] = 0; x['14c'] = x['14a']; x['15'] = Math.min(x['14c'], R(N(h.medical))); x['16'] = pos(x['14c'] - x['15']);
    x.exempt20 = aged65(per[p]) || !!h.disabled; x['17b'] = x['16'] && !x.exempt20 ? R(x['16'] * .2) : 0;
    hsaDed += x['13']; hsaTax += x['17b']; s1['8f'] = (s1['8f'] || 0) + x['16']; F.hsa[p] = x;
  }
  if (F.hsa.you && F.hsa.sp && (F.hsa.you.fam || F.hsa.sp.fam)) iss('check', 'hsa-both', 'You and your spouse both have HSAs and at least one has family coverage. Together you share one family limit of $8,750 (plus a catch-up for each spouse 55 or older). Form 8889 line 6 must show how you split it; review it before filing.');
  s1['9'] = ['8b', '8f', '8g', '8h', '8i', '8r', '8z'].reduce((t, k) => t + (s1[k] || 0), 0); s1['10'] = s1['1'] + s1['3'] + s1['7'] + s1['9']; f['8'] = s1['10'];

  /* ---------- adjustments ---------- */
  s1['11'] = Math.min(350, R(N(A.eduYou))) + (J ? Math.min(350, R(N(A.eduSp))) : 0); s1['13'] = hsaDed; s1['15'] = halfSE;
  s1['16'] = 0; s1['17'] = 0; const seRet = {}, seHI = {};
  for (const p of ppl) {
    const net = pos(SE[p].net - SE[p].half); const k = p === 'you' ? 'You' : 'Sp';
    seRet[p] = Math.min(R(N(A['sep' + k])), net); s1['16'] += seRet[p]; if (N(A['sep' + k]) > seRet[p]) iss('stop', 'sep' + p, 'Self-employed retirement contributions are more than net self-employment earnings after the deduction for half of SE tax.');
    if (N(A['sep' + k])) iss('check', 'sep', 'Your self-employed retirement contribution is taken as you entered it. Check it against the SEP/SIMPLE/solo 401(k) limits in IRS Pub. 560.');
    seHI[p] = Math.min(R(N(A['sehi' + k])), pos(net - seRet[p])); s1['17'] += seHI[p];
  }
  s1['18'] = R(N(A.earlyWd) + sum(int, x => x.penalty)); s1['19a'] = R(N(A.alimony)); s1['24a'] = Math.min(R(N(A.juryPaid)), s1['8h']); s1['25'] = s1['24a'];

  const nonSS = f['1z'] + f['2b'] + f['3b'] + f['4b'] + f['5b'] + f['7a'] + f['8'];
  const fixAdj = s1['11'] + s1['13'] + s1['15'] + s1['16'] + s1['17'] + s1['18'] + s1['19a'] + s1['25'];
  const ssa = (inp.ssa || []).filter(x => ppl.includes(x.who || 'you')); const ssB = R(sum(ssa, x => x.benefits)), mfsYr = M && (inp.mfs || {}).apartYear;
  function taxSS(iraDed) {
    if (ssB <= 0) return 0; const l1 = ssB, l2 = R(l1 * .5), l3 = nonSS, l4 = f['2a'], l5 = l2 + l3 + l4, l6 = fixAdj + iraDed; if (l6 >= l5) return 0;
    const l7 = l5 - l6; let l16; if (M && !mfsYr) l16 = R(l7 * .85); else { const l8 = J ? 32000 : 25000; if (l8 >= l7) return 0; const l9 = l7 - l8, l10 = J ? 12000 : 9000, l11 = pos(l9 - l10), l12 = Math.min(l9, l10), l13 = R(l12 / 2), l14 = Math.min(l2, l13); l16 = l14 + R(l11 * .85); }
    return Math.min(l16, R(l1 * .85));
  }
  /* IRA deduction: Pub. 590-A order (tax SS without the IRA deduction, then limit the deduction by that MAGI) */
  const cov = {}; for (const p of ppl) cov[p] = w2.some(w => who(w) === p && w.plan) || seRet[p] > 0;
  let iraDed = 0; F.ira = {}; const iraIn = { you: N(A.iraYou), sp: J ? N(A.iraSp) : 0 }, roth = { you: N(A.rothYou), sp: J ? N(A.rothSp) : 0 };
  if (iraIn.you || iraIn.sp || roth.you || roth.sp) {
    const magi = nonSS + taxSS(0) - fixAdj; const comp = p => pos(R(wageOf(p)) + pos(SE[p].net - SE[p].half - seRet[p])); const jc = J ? comp('you') + comp('sp') : comp('you'); let used = 0;
    for (const p of (J && comp('sp') > comp('you') ? ['sp', 'you'] : ppl)) {
      const lim = bornBy(per[p], '1976-12-31') ? 8600 : 7500; const cap = Math.min(lim, pos(J ? jc - used : comp(p)));
      const tot = iraIn[p] + roth[p]; if (tot > cap + .5) iss('stop', 'ira-excess-' + p, 'IRA contributions (' + Math.round(tot).toLocaleString() + ') are over the 2026 limit for this person (' + Math.round(cap).toLocaleString() + ', the smaller of the dollar limit and taxable pay). Excess contributions need Form 5329.');
      used += Math.min(tot, cap); let c = Math.min(iraIn[p], cap), ded = c; const oth = p === 'you' ? 'sp' : 'you';
      const single = !J && !(M && !mfsYr); let lo, hi, on = false;
      if (cov[p]) { on = true; if (J) { lo = 129000; hi = 149000; } else if (st === 'QSS') { lo = 129000; hi = 149000; } else if (single) { lo = 81000; hi = 91000; } else { lo = 0; hi = 10000; } }
      else if (J && cov[oth]) { on = true; lo = 242000; hi = 252000; }
      else if (M && !mfsYr && (inp.mfs || {}).spCovered) { on = true; lo = 0; hi = 10000; }
      if (on) { if (magi >= hi) ded = 0; else if (magi > lo) { let l = (hi - magi) * lim / (hi - lo); l = Math.ceil(r4(l) / 10) * 10; if (l < 200) l = 200; ded = Math.min(c, l); } }
      ded = R(ded); F.ira[p] = { contrib: c, ded, lim }; iraDed += ded; if (c - ded > .5) iss('stop', '8606-' + p, 'Part of a traditional IRA contribution ($' + Math.round(c - ded).toLocaleString() + ') is not deductible because of income and workplace-plan coverage. You must report it on Form 8606, which this app does not prepare.');
      if (roth[p]) { const [a, b] = J || st === 'QSS' ? [242000, 252000] : (M && !mfsYr) ? [0, 10000] : [153000, 168000]; if (magi > a) iss('check', 'roth', 'Your income is in or above the 2026 Roth IRA phase-out range (starts at $' + a.toLocaleString() + '). Check how much you were allowed to contribute in IRS Pub. 590-A.'); }
    }
  }
  s1['20'] = iraDed; f['6a'] = ssB; f['6b'] = taxSS(iraDed); f._mfsApart = mfsYr;
  f['9'] = f['1z'] + f['2b'] + f['3b'] + f['4b'] + f['5b'] + f['6b'] + f['7a'] + f['8'];
  let sli = Math.min(2500, R(N(A.student))); const canSLI = !M && !you.dependent && !(J && sp.dependent);
  if (sli && canSLI) { const m = f['9'] - fixAdj - iraDed, a = J ? 175000 : 85000, w = J ? 30000 : 15000; if (m > a) sli = R(sli - sli * Math.min(1, Math.floor((m - a) / w * 1000 + .5) / 1000)); } else sli = 0;
  s1['21'] = sli; s1['26'] = fixAdj + iraDed + sli; f['10'] = s1['26']; f['11a'] = f['9'] - f['10']; const AGI = f['11b'] = f['11a'];

  /* ---------- standard deduction ---------- */
  const isDep = !!you.dependent || (J && !!sp.dependent); let boxes = (aged65(you) ? 1 : 0) + (you.blind ? 1 : 0); if (J) boxes += (aged65(sp) ? 1 : 0) + (sp.blind ? 1 : 0);
  let std = P.std[st]; if (isDep) { const e = ppl.reduce((t, p) => t + earnOf(p), 0) + s1['8r'] - 0; std = Math.min(std, Math.max(1350, e + 450)); }
  std += boxes * P.stdAged[st]; const forced = M && (inp.mfs || {}).spItemizes; if (forced) std = 0;

  /* ---------- Schedule A ---------- */
  const a = F.sa = {}; a['1'] = R(N(I.medical)); a['2'] = AGI; a['3'] = R(pos(AGI) * .075); a['4'] = pos(a['1'] - a['3']);
  const stWh = sum(w2, w => N(w.b17) + N(w.b19)) + sum(rr, r => r.stw) + sum(int, r => r.stw) + sum(div, r => r.stw); a.sales = !!I.useSales; a['5a'] = R(I.useSales ? N(I.sales) : stWh + N(I.stEst) + N(I.stPrior));
  a['5b'] = R(N(I.realEst)); a['5c'] = R(N(I.persProp)); a['5d'] = a['5a'] + a['5b'] + a['5c'];
  const h = M ? .5 : 1; let cap = 40400 * h; if (AGI > 505000 * h) cap = Math.max(10000 * h, cap - .3 * (AGI - 505000 * h)); a['5e'] = R(Math.min(a['5d'], cap)); a['6'] = 0; a['7'] = a['5e'];
  a['8a'] = R(N(I.mort)); a['8b'] = R(N(I.mortNo1098)); a['8c'] = R(N(I.points)); let mip = R(N(I.mip)); if (mip) { const lo = 100000 * h; if (AGI > lo) { const step = 1000 * h; const fr = Math.min(1, Math.ceil((AGI - lo) / step) * step / (10000 * h)); mip = R(mip * (1 - fr)); } } a['8d'] = mip;
  a['8e'] = a['8a'] + a['8b'] + a['8c'] + a['8d']; a['9'] = Math.min(R(N(I.invInt)), 1e9); a['10'] = a['8e'] + a['9'];
  a['11'] = R(N(I.cash)); a['12'] = R(N(I.noncash)); a['14'] = R(N(I.charCarry)); a['15'] = pos(a['11'] + a['12'] + a['14'] - R(pos(AGI) * .005)); a['16'] = 0;
  a['17a'] = R(Math.min(N(I.gambLoss) * .9, s1['8b'])); a['17z'] = a['17a'];
  const aTot = a['4'] + a['7'] + a['10'] + a['15'] + a['16'] + a['17z'];
  if (N(I.mortDebt) > (M ? 375000 : 750000)) iss('check', 'mortlimit', 'Your mortgage balance is over $750,000 ($375,000 if separate). Interest may be limited (see IRS Pub. 936); enter only the deductible part.');
  if (itemize && a['12'] > 500) iss('stop', '8283', 'Non-cash gifts over $500 require Form 8283, which this app does not prepare.');
  if (itemize && (a['11'] > .6 * AGI || a['12'] > .2 * AGI || a['11'] + a['12'] + a['14'] > .6 * AGI)) iss('stop', 'charlimit', 'Your charitable gifts are large compared with your income, so the yearly percentage limits in IRS Pub. 526 may cap them and create a carryover. This app does not figure those limits.');
  if (itemize && a['9']) iss('stop', '4952', 'Investment interest usually requires Form 4952 and may be limited to investment income. This app does not prepare it.');

  /* ---------- Schedule 1-A ---------- */
  const q = F.s1a = {}; q['1'] = AGI; q['3'] = AGI; const joint2 = J ? 2 : 1; const ssnOK = p => per[p].workSSN !== false;
  const tipRows = w2.filter(w => N(w.tips) > 0 && ssnOK(who(w))), otRows = w2.filter(w => N(w.ot) > 0 && ssnOK(who(w)));
  q.tipRows = tipRows.map(w => ({ name: w.employer, ein: w.ein, amt: R(N(w.tips)) })); q.otRows = otRows.map(w => ({ name: w.employer, ein: w.ein, amt: R(N(w.ot)) }));
  q['5'] = sum(q.tipRows, x => x.amt); q.seTips = [];
  seBiz.forEach(x => { const tp = R(N(x.b.tips)); if (!tp || !ssnOK(x.who)) return; const same = seBiz.filter(y => y.who === x.who && y.c['31'] > 0), tot = same.reduce((t, y) => t + y.c['31'], 0), sh = tot > 0 ? pos(x.c['31']) / tot : 0;
    const ded = R((SE[x.who].half + seHI[x.who] + seRet[x.who]) * sh), v = pos(x.c['31'] - ded); const z = { name: x.b.name || x.b.business, ein: x.b.ein, net: x.c['31'], ded, v, tin: x.b.tipTIN, tips: tp, amt: Math.min(v, tp) }; q.seTips.push(z); x.tipDed = z.amt; });
  q['7'] = sum(q.seTips, x => x.amt); q['8'] = q['5'] + q['7']; q['9'] = Math.min(25000, q['8']); const hi = 150000 * joint2;
  q['10'] = AGI; q['11'] = hi; q['12'] = pos(AGI - hi); q['13'] = Math.floor(q['12'] / 1000); q['14'] = q['13'] * 100; q['15'] = pos(q['9'] - q['14']);
  q['17'] = sum(q.otRows, x => x.amt); q['19'] = 0; q['20'] = q['17']; q['21'] = Math.min(12500 * joint2, q['20']); q['22'] = AGI; q['23'] = hi; q['24'] = q['12']; q['25'] = q['13']; q['26'] = q['14']; q['27'] = pos(q['21'] - q['26']);
  const cars = (X.cars || []).filter(c => N(c.interest) > 0); q.cars = cars; const carOK = cars.filter(c => c.newVeh && c.usAsm && (c.vin || '').trim().length === 17);
  if (carOK.length < cars.length) iss('check', 'car', 'A car loan was left out of the car-loan interest deduction: the vehicle must be new to you as first owner, have final assembly in the U.S., and a 17-character VIN must be reported (IRC §163(h)(4)).');
  q.cars = carOK; q['29'] = R(sum(carOK, c => c.interest)); q['30'] = Math.min(10000, q['29']); q['31'] = AGI; q['32'] = 100000 * joint2; q['33'] = pos(AGI - q['32']); q['34'] = Math.ceil(q['33'] / 1000); q['35'] = q['34'] * 200; q['36'] = pos(q['30'] - q['35']);
  q['37'] = AGI; q['38'] = 75000 * joint2; q['39'] = pos(AGI - q['38']); q['40'] = R(q['39'] * .06); q['41'] = pos(6000 - q['40']);
  q['42a'] = aged65(you) && ssnOK('you') ? q['41'] : 0; q['42b'] = J && aged65(sp) && ssnOK('sp') ? q['41'] : 0; q['43'] = q['42a'] + q['42b'];
  if (M) { if (q['8'] || q['20'] || aged65(you)) iss('check', '1a-mfs', 'Married filing separately: the deductions for tips, overtime and seniors are not allowed unless you file jointly.'); for (const k of ['15', '27', '43', '42a', '42b', '5', '7', '8', '9', '17', '20', '21']) q[k] = 0; q.tipRows = []; q.otRows = []; q.seTips = []; seBiz.forEach(x => { x.tipDed = 0; }); }
  q['44'] = q['15'] + q['27'] + q['36'] + q['43']; f['13a'] = q['44']; q.file = q['44'] > 0;
  if (q['15']) iss('check', 'tips', 'Tips count only if your job is on the IRS list of tipped occupations and the tips were voluntary. Mandatory service charges do not qualify.');

  f['12f'] = 0; let deduction = std;
  /* ---------- Form 8995, needs taxable income before QBI ---------- */
  const qb = F.f8995 = {}; qb.rows = seBiz.filter(x => x.b.qbi !== false).map(x => { const same = seBiz.filter(y => y.who === x.who && y.c['31'] > 0), tot = same.reduce((t, y) => t + y.c['31'], 0), sh = tot > 0 && x.c['31'] > 0 ? x.c['31'] / tot : 0; const tShare = q['8'] > 0 ? (x.tipDed || 0) * q['15'] / q['8'] : 0;
    return { active: x.b.material !== false, name: x.b.name || x.b.business, tin: x.b.ein || per[x.who].ssn, qbi: R(x.c['31'] - (SE[x.who].half + seHI[x.who] + seRet[x.who]) * sh - tShare) }; });
  const reit = R(sum(div, x => x.reit)); qb['2'] = sum(qb.rows, x => x.qbi); qb['3'] = R(N(inp.qbiCarry)); qb['4'] = pos(qb['2'] - qb['3']); qb['5'] = R(qb['4'] * .2); qb['6'] = reit; qb['7'] = 0; qb['8'] = reit; qb['9'] = R(reit * .2); qb['10'] = qb['5'] + qb['9'];
  const char12f = itemize ? 0 : (isDep ? R(Math.min(N(I.cash), 1000 * joint2)) : R(Math.min(N(I.cash), 1000 * joint2)));
  if (!itemize) f['12f'] = char12f;
  const beforeQ = pos(AGI - (itemize ? aTot : std) - f['12f'] - f['13a']); // §68 limit is ignored when figuring this
  qb['11'] = beforeQ; qb['12'] = pos(netCG) + f['3a']; qb['13'] = pos(qb['11'] - qb['12']); qb['14'] = R(qb['13'] * .2); qb['15'] = Math.min(qb['10'], qb['14']);
  qb['16'] = sum(qb.rows.filter(x => x.active), x => x.qbi) >= 1000 ? 400 : 0; qb['17'] = Math.max(qb['15'], qb['16']); qb['18'] = Math.min(0, qb['2'] - qb['3']); qb['19'] = 0; const useQ = qb.rows.length > 0 || reit > 0 || qb['3'] > 0;
  if (!useQ) { qb['17'] = 0; } qb.file = useQ && (qb['17'] > 0 || qb['18'] < 0);
  const qThr = J ? 403500 : M ? 201775 : 201750; if (useQ && beforeQ > qThr && qb['10'] > 0) iss('stop', '8995A', 'Your taxable income is above the Form 8995 limit ($' + qThr.toLocaleString() + '), so the business income deduction must be figured on Form 8995-A with wage, property and service-business limits. The amount shown here may be too high.');
  f['13b'] = Math.min(qb['17'], beforeQ);
  /* itemized deduction limit, IRC §68 as amended (5.4% = 2/37) */
  const lThr = J || st === 'QSS' ? 768700 : M ? 384350 : 640600; let lim = 0; const inc68 = AGI - f['13a'] - f['13b'];
  if (inc68 > lThr) { lim = R(.054 * Math.min(aTot, inc68 - lThr)); if (itemize && lim) iss('check', '68', 'The new high-income limit on itemized deductions reduced yours by $' + lim.toLocaleString() + '. Review the Itemized Deductions Worksheet and the matching Form 6251 instructions.'); }
  a['18'] = pos(aTot - lim); a.limited = inc68 > lThr; a.yes18 = inc68 > 384350; a.elect = itemize && a['18'] < std;
  deduction = itemize ? a['18'] : std; f['12e'] = deduction; a.file = itemize; f['14'] = f['12e'] + f['12f'] + f['13a'] + f['13b']; const TI = f['15'] = pos(AGI - f['14']);

  /* ---------- line 16 tax ---------- */
  const w = F.qd = {}; const pref = f['3a'] + pos(netCG); let tax;
  if (pref > 0 && TI > 0) {
    w['1'] = TI; w['2'] = f['3a']; w['3'] = pos(netCG); w['4'] = pref; w['5'] = pos(TI - pref); w['6'] = P.cg0[st]; w['7'] = Math.min(TI, w['6']); w['8'] = Math.min(w['5'], w['7']); w['9'] = w['7'] - w['8']; w['10'] = Math.min(TI, pref); w['11'] = w['9']; w['12'] = w['10'] - w['11'];
    w['13'] = P.cg15[st]; w['14'] = Math.min(TI, w['13']); w['15'] = w['5'] + w['9']; w['16'] = pos(w['14'] - w['15']); w['17'] = Math.min(w['12'], w['16']); w['18'] = r4(w['17'] * .15); w['19'] = w['9'] + w['17']; w['20'] = w['10'] - w['19']; w['21'] = r4(w['20'] * .2); w['22'] = taxOn(w['5'], st);
    w['23'] = R(w['18'] + w['21'] + w['22']); w['24'] = taxOn(TI, st); w['25'] = Math.min(w['23'], w['24']); tax = w['25'];
  } else { tax = taxOn(TI, st); w['5'] = TI; w['4'] = pref; }
  f['16'] = tax;

  /* ---------- foreign tax credit without Form 1116 ---------- */
  const ftax = sum(int, x => x.ftax) + sum(div, x => x.ftax); let ftc = 0; if (ftax > 0) { if (ftax <= (J ? 600 : 300)) ftc = Math.min(R(ftax), tax); else iss('stop', '1116', 'Foreign tax over $300 ($600 joint) needs Form 1116, which this app does not prepare. No foreign tax credit was included.'); }

  /* ---------- Form 6251 ---------- */
  const m = F.f6251 = {}; m['1a'] = f['14'] - q['43']; m['1b'] = AGI - m['1a']; m['2a'] = itemize ? a['7'] : f['12e']; m['2b'] = s1['1']; m['2g'] = R(N(inp.pab)); m['4'] = m['1b'] + m['2a'] - m['2b'] + m['2g'];
  const ex = J || st === 'QSS' ? 140200 : M ? 70100 : 90100, ph = J || st === 'QSS' ? 1000000 : 500000; m['5'] = R(pos(ex - .5 * pos(m['4'] - ph))); m['6'] = pos(m['4'] - m['5']);
  if (M && m['4'] > 640200) iss('stop', 'amt-mfs', 'Married filing separately with alternative minimum taxable income over $640,200 needs a special add-back on Form 6251 line 4 that this app does not figure.');
  const bk = M ? 122250 : 244500, sb = M ? 2445 : 4890, t26 = x => x <= bk ? R(x * .26) : R(x * .28 - sb);
  if (m['6'] <= 0) { m['6'] = 0; m['7'] = 0; m['9'] = 0; }
  else if (pref > 0) {
    m['12'] = m['6']; m['13'] = pref; m['14'] = 0; m['15'] = m['13']; m['16'] = Math.min(m['12'], m['15']); m['17'] = m['12'] - m['16']; m['18'] = t26(m['17']); m['19'] = P.cg0[st]; m['20'] = w['5']; m['21'] = pos(m['19'] - m['20']); m['22'] = Math.min(m['12'], m['13']); m['23'] = Math.min(m['21'], m['22']); m['24'] = m['22'] - m['23'];
    m['25'] = P.cg15[st]; m['26'] = m['21']; m['27'] = w['5']; m['28'] = m['26'] + m['27']; m['29'] = pos(m['25'] - m['28']); m['30'] = Math.min(m['24'], m['29']); m['31'] = R(m['30'] * .15); m['32'] = m['23'] + m['30'];
    if (m['32'] !== m['12']) { m['33'] = m['22'] - m['32']; m['34'] = R(m['33'] * .2); } m['38'] = m['18'] + m['31'] + (m['34'] || 0); m['39'] = t26(m['12']); m['40'] = Math.min(m['38'], m['39']); m['7'] = m['40']; m.p3 = true; m['9'] = m['7'] - ftc;
  } else { m['7'] = t26(m['6']); m['9'] = m['7'] - ftc; }
  if (m['9'] > 0) m['8'] = ftc; m['10'] = pos(f['16'] - ftc); m['11'] = pos(m['9'] - m['10']); s2['2'] = m['11']; s2['1z'] = 0; s2['3'] = m['11']; f['17'] = s2['3']; f['18'] = f['16'] + f['17']; m.file = m['11'] > 0;

  /* ---------- nonrefundable credits, in the order the credit limit worksheets require ---------- */
  s3['1'] = ftc; const L18 = f['18'];
  if (nCare && mfsCareOK && !you.dependent) {
    care.persons = cp; let l3 = Math.min(careExp, nCare >= 2 ? 6000 : 3000);
    if (b10 > 0) { care['27'] = nCare >= 2 ? 6000 : 3000; care['28'] = care['24'] + care['25']; care['29'] = pos(care['27'] - care['28']); care['30'] = pos(careExp - care['28']); care['31'] = Math.min(care['29'], care['30']); l3 = care['31']; }
    care['3'] = l3; care['4'] = cEarn('you'); care['5'] = J ? cEarn('sp') : care['4']; care['6'] = pos(Math.min(l3, care['4'], care['5'])); care['7'] = AGI; let rt;
    if (AGI <= 15000) rt = 50; else if (AGI <= 43000) rt = 50 - Math.ceil((AGI - 15000) / 2000); else { const s = J ? 150000 : 75000, dv = J ? 4000 : 2000; rt = Math.max(20, 35 - Math.ceil(pos(AGI - s) / dv)); }
    if (AGI > 15000 && AGI <= 43000) rt = Math.max(35, rt); care['8'] = rt / 100; care['9a'] = R(care['6'] * rt / 100); care['9b'] = 0; care['9c'] = care['9a']; care['10'] = pos(L18 - ftc); care['11'] = Math.min(care['9c'], care['10']); s3['2'] = care['11']; care.file = care['11'] > 0 || b10 > 0; care.deemed = deemed('you') + deemed('sp') > 0;
  } else { care.file = b10 > 0; s3['2'] = 0; if (nCare && M) iss('check', 'care-mfs2', 'Married filing separately usually cannot claim the child and dependent care credit unless you lived apart for the last 6 months of 2026.'); }
  const E = F.f8863 = {}; E.students = []; let c1 = 0, c10 = 0;
  const eduBlock = M || isDep || !anySSN;
  for (const s of (inp.edu || [])) {
    const t = R(N(s.exp)); if (t <= 0) continue; const z = { s }; z.aotc = s.half !== false && s.half && !s.prior4 && !s.done4 && !s.felony; if (s.credit === 'LLC') z.aotc = false;
    if (z.aotc) { z['27'] = Math.min(4000, t); z['28'] = pos(z['27'] - 2000); z['29'] = R(z['28'] * .25); z['30'] = z['28'] ? 2000 + z['29'] : z['27']; c1 += z['30']; } else { z['31'] = t; c10 += t; } E.students.push(z);
  }
  if (E.students.length && eduBlock) { iss('check', 'edu', 'Education credits are not allowed if you file separately, can be claimed as a dependent, or lack an SSN valid for work.'); E.students = []; c1 = c10 = 0; }
  f['29'] = 0; s3['3'] = 0;
  if (E.students.length) {
    const top = J ? 180000 : 90000, w2_ = J ? 20000 : 10000; const l4 = pos(top - AGI), dec = l4 >= w2_ ? 1 : Math.floor(l4 / w2_ * 1000 + .5) / 1000;
    if (c1) { Object.assign(E, { '1': c1, '2': top, '3': AGI, '4': l4 }); if (l4 > 0) { E['5'] = w2_; E['6'] = dec; E['7'] = R(c1 * dec); if (inp.eduNoRefund) { E['8'] = 0; E.box7 = true; } else E['8'] = R(E['7'] * .4); E['9'] = E['7'] - E['8']; f['29'] = E['8']; } }
    if (c10) { Object.assign(E, { '10': c10, '11': Math.min(10000, c10), '13': top, '14': AGI, '15': l4, '16': w2_ }); E['12'] = R(E['11'] * .2); if (l4 > 0) { E['17'] = dec; E['18'] = R(E['12'] * dec); } else E['18'] = 0; } else { E['10'] = 0; E['18'] = 0; }
    E['19'] = Math.min((E['18'] || 0) + (E['9'] || 0), pos(L18 - ftc - s3['2'])); s3['3'] = E['19']; E.file = E['19'] > 0 || f['29'] > 0;
    iss('check', 'edu2', 'Education expenses must be reduced by tax-free scholarships, 529 withdrawals and grants before you enter them (Form 8863 instructions).');
  }
  const v = F.f8880 = {}; let l6 = 0; const cl = { you: 'a', sp: 'b' };
  for (const p of ppl) {
    const x = per[p], el = !x.student && !x.dependent && !!iso(x.dob) && x.dob < '2009-01-02'; if (!el) continue; const c = cl[p]; v['1' + c] = R(iraIn[p] + roth[p]); v['2' + c] = R(sum(w2.filter(w => who(w) === p), w => w.defer)); v['3' + c] = v['1' + c] + v['2' + c]; v['4' + c] = R(N(A[p === 'you' ? 'distYou' : 'distSp'])); if (J) { v['4' + c] = R(N(A.distYou) + N(A.distSp)); } v['5' + c] = pos(v['3' + c] - v['4' + c]); v['6' + c] = Math.min(2000, v['5' + c]); l6 += v['6' + c];
  }
  v['7'] = l6; v['8'] = AGI; const tier = J ? [48500, 52500, 80500] : st === 'HOH' ? [36375, 39375, 60375] : [24250, 26250, 40250]; v['9'] = AGI <= tier[0] ? .5 : AGI <= tier[1] ? .2 : AGI <= tier[2] ? .1 : 0; v['10'] = R(l6 * v['9']); v['11'] = pos(L18 - ftc - s3['2'] - s3['3']); v['12'] = Math.min(v['10'], v['11']); s3['4'] = v['12']; v.file = v['12'] > 0;
  s3['7'] = 0; s3['8'] = s3['1'] + s3['2'] + s3['3'] + s3['4']; f['20'] = s3['8'];
  const t8 = F.s8812 = {}; const nC = D.filter(x => x.ctc).length, nO = D.filter(x => x.odc).length; t8['1'] = AGI; t8['2d'] = 0; t8['3'] = AGI; t8['4'] = nC; t8['5'] = nC * 2200; t8['6'] = nO; t8['7'] = nO * 500; t8['8'] = t8['5'] + t8['7']; t8['9'] = J ? 400000 : 200000; t8['10'] = Math.ceil(pos(AGI - t8['9']) / 1000) * 1000; t8['11'] = R(t8['10'] * .05); t8.yes12 = t8['8'] > t8['11']; t8['12'] = pos(t8['8'] - t8['11']); t8['13'] = pos(L18 - s3['8']); t8['14'] = Math.min(t8['12'], t8['13']); f['19'] = t8['14']; t8.file = nC + nO > 0 && t8.yes12;
  f['21'] = f['19'] + f['20']; f['22'] = pos(L18 - f['21']);

  /* ---------- other taxes ---------- */
  s2['4'] = seTax; const early = rr.filter(r => r.kind === 'early'); s2['5'] = R(sum(early, r => r.taxable) * .1); if (s2['5']) iss('check', '5329', 'A 10% additional tax was added for an early retirement withdrawal (IRC §72(t)). If you qualify for an exception (disability, medical, first home, birth, etc.) or it came from a SIMPLE IRA in its first 2 years, you need Form 5329, which this app does not prepare.');
  const z = F.f8959 = {}; const thr = J ? 250000 : M ? 125000 : 200000; z['1'] = R(sum(w2, w => w.b5)); z['4'] = z['1']; z['5'] = thr; z['6'] = pos(z['4'] - thr); z['7'] = R(z['6'] * .009); z['12'] = z['7']; z['13'] = ppl.reduce((t, p) => t + (SE[p]['6'] || 0), 0); z['18'] = 0; /* 2026 numbering: lines 8-11 are railroad only */
  if (z['13'] > 0) { z['14'] = thr; z['15'] = z['4']; z['16'] = pos(thr - z['15']); z['17'] = pos(z['13'] - z['16']); z['18'] = R(z['17'] * .009); } z['19'] = R(sum(w2, w => w.b6)); z['20'] = z['1']; z['21'] = R(z['20'] * .0145); z['22'] = pos(z['19'] - z['21']); z['24'] = z['22'];
  z.file = z['12'] + z['18'] > 0 || w2.some(w => N(w.b5) > 200000); if (!z.file) { z['22'] = 0; z['24'] = 0; } s2['11'] = z['18']; s2['17b'] = z['12'];
  const ni = F.f8960 = {}; ni['1'] = f['2b']; ni['2'] = f['3b']; ni['5a'] = f['7a']; ni['5d'] = f['7a']; ni['8'] = f['2b'] + f['3b'] + f['7a']; ni['9d'] = 0; ni['11'] = 0; ni['12'] = pos(ni['8']); ni['13'] = AGI; ni['14'] = J || st === 'QSS' ? 250000 : M ? 125000 : 200000; ni['15'] = pos(AGI - ni['14']); ni['16'] = Math.min(ni['12'], ni['15']); ni['17'] = R(ni['16'] * .038); ni.file = ni['17'] > 0; s2['6'] = ni['17'];
  if (ni.file) iss('check', '8960', 'Net investment income tax was figured without deducting state income tax tied to investment income (Form 8960 line 9b). Claiming that could lower it.');
  s2['13c'] = hsaTax; s2['14'] = hsaTax; s2['15'] = s2['4'] + s2['5'] + s2['6'] + s2['11'] + s2['14']; s2['16c'] = 0; s2['17d'] = s2['17b']; s2['20'] = s2['17d']; s2['21'] = s2['15'] + s2['20']; f['23'] = s2['21']; f['24a'] = f['22'] + f['23']; f['24c'] = f['24a'];

  /* ---------- payments ---------- */
  f['25a'] = R(sum(w2, w => w.b2)); f['25b'] = R(sum(int, x => x.fw) + sum(div, x => x.fw) + sum(rr, x => x.fw) + sum(ssa, x => x.fw) + N(O.unempW) + N(O.other1099W)); f['25c'] = z['24'] + R(N(O.gamblingW)); f['25d'] = f['25a'] + f['25b'] + f['25c']; f['26'] = R(N(Y.est) + N(Y.prior));
  let exc = 0; for (const p of ppl) { const mine = w2.filter(w => who(w) === p && N(w.b4) > 0), t = sum(mine, w => w.b4); if (mine.some(w => N(w.b4) > P.ssMax + 1)) iss('stop', 'ss-over', 'One employer withheld more than $11,439 of Social Security tax. That employer must refund it; it cannot be claimed on the 1040.'); if (mine.length > 1) exc += pos(sum(mine, w => Math.min(N(w.b4), P.ssMax)) - P.ssMax); } s3['11'] = R(exc); s3['10'] = R(N(Y.ext)); s3['15'] = s3['10'] + s3['11']; f['31'] = s3['15'];

  /* ---------- EIC ---------- */
  const e = F.eic = { kids: D.filter(x => x.eic).slice(0, 3) }; const nk = Math.min(3, D.filter(x => x.eic).length); const eInc = f['1z'] + ppl.reduce((t, p) => t + SE[p].net - SE[p].half, 0); e.earned = eInc; const invI = f['2a'] + f['2b'] + f['3b'] + pos(f['7a']); e.inv = invI; let eOK = true, why = '';
  const no = t => { if (eOK) { eOK = false; why = t; } };
  if (isDep) no('you can be claimed as a dependent'); if (you.workSSN === false || (J && sp.workSSN === false)) no('everyone on the return needs an SSN valid for work'); if (M && !((inp.mfs || {}).apart && nk > 0)) no('you are filing separately'); if (invI > P.eic.inv) no('investment income is over $12,200'); if (inp.usHome === false && nk === 0) no('your main home was not in the U.S. for more than half the year'); if (eInc < 1) no('there is no earned income'); if (inp.noEIC) no('you chose not to claim it');
  if (nk === 0) { const ok = p => iso(p.dob) && p.dob < '2002-01-02' && p.dob > '1962-01-01'; if (!(ok(you) || (J && ok(sp)))) no('without a qualifying child, you (or your spouse) must be 25 to 64'); }
  let eic = 0; if (eOK) { const base = eicAt(eInc, nk, J); eic = base; const phs = (J ? P.eic.startJ : P.eic.start)[nk]; if (AGI !== eInc && AGI >= phs) eic = Math.min(base, eicAt(AGI, nk, J)); } e.amount = eic; e.why = why; f['27a'] = eic; e.file = eic > 0 && nk > 0;

  /* ---------- ACTC ---------- */
  f['28'] = 0; if (nC && t8['12'] > t8['14'] && !inp.noACTC) {
    t8['16a'] = t8['12'] - t8['14']; t8['16b'] = nC * 1700; t8['17'] = Math.min(t8['16a'], t8['16b']); t8['18a'] = pos(eInc); t8.yes19 = t8['18a'] > 2500; if (t8.yes19) t8['19'] = t8['18a'] - 2500; t8['20'] = R((t8['19'] || 0) * .15);
    if (t8['16b'] >= 5100 && t8['20'] < t8['17']) { t8['21'] = R(sum(w2, w => N(w.b4) + N(w.b6)) + z['7'] - z['22'] + z['18'] / 2); t8['22'] = s1['15']; t8['23'] = t8['21'] + t8['22']; t8['24'] = f['27a'] + s3['11']; t8['25'] = pos(t8['23'] - t8['24']); t8['26'] = Math.max(t8['20'], t8['25']); t8['27'] = Math.min(t8['17'], t8['26']); } else t8['27'] = Math.min(t8['17'], t8['20']); f['28'] = t8['27'];
  }
  if (!t8.file) f['28'] = 0;
  f['32a'] = f['27a'] + f['28'] + f['29'] + f['31']; const n3a = f['27a'] + f['28'] + f['29'] > 0; const t3 = F.s3a = { file: n3a, refundable: f['32a'] - f['31'], limit: pos(f['24a'] - s2['20']) }; t3.excess = pos(t3.refundable - t3.limit);
  f['32b'] = 0; if (n3a) { if (inp.immig === false) { f['32b'] = t3.excess; iss('stop', '3a', 'You answered that not everyone filing is a U.S. citizen, national or qualified alien. New Schedule 3-A can limit refundable credits. This app reduced them to the amount of tax they offset; have this checked with the final Schedule 3-A instructions.'); } else iss('stop', '3a', 'Because you claim a refundable credit (EIC, additional child tax credit or refundable education credit), new Schedule 3-A must be attached. The IRS had released only a draft without fillable boxes when this app was built. Download the final Schedule 3-A at irs.gov/forms-pubs, complete it and attach it.'); }
  f['32c'] = f['32a'] - f['32b']; f['33'] = f['25d'] + f['26'] + f['32c']; f['34'] = pos(f['33'] - f['24c']); f['37'] = pos(f['24c'] - f['33']); f['36'] = Math.min(R(N(Y.apply)), f['34']); f['35a'] = f['34'] - f['36'];

  /* ---------- flags ---------- */
  if (itemize) iss('check', 'draftA', 'Schedule A for 2026 was still an IRS draft when this app was built. The filled copy is a worksheet marked DRAFT: copy the numbers to the final form from irs.gov before filing.');
  if (qb.file) iss('check', 'draft8995', 'Form 8995 for 2026 was still an IRS draft when this app was built. The filled copy is a worksheet marked DRAFT: copy the numbers to the final form from irs.gov before filing.');
  const unearned = f['2b'] + f['3b'] + pos(f['7a']) + f['4b'] + f['5b'] + f['6b'] + s1['7']; const y18 = iso(you.dob) >= '2009-01-02', y24 = iso(you.dob) >= '2003-01-02'; if (unearned > 2700 && (y18 || (y24 && you.student && you.dependent))) iss('stop', '8615', 'Unearned income over $2,700 for someone under 18 (or a full-time student under 24) can be taxed at the parents’ rate on Form 8615, which this app does not prepare.');
  if (f['37'] >= 1000) iss('check', 'penalty', 'You owe $1,000 or more. You may owe an underpayment penalty (Form 2210) unless you paid at least 90% of this year’s tax or 100% of last year’s (110% if last year’s AGI was over $150,000). It is not included here.');
  seBiz.forEach(x => { if (x.c['31'] < 0) iss('check', 'closs', 'A business shows a loss. The app assumes all your investment is at risk and you materially participated. If not, Form 6198 or 8582 applies.'); if (x.c['13']) iss('check', '4562', 'You entered depreciation. Form 4562 may have to be attached; this app does not prepare it.'); if (x.c['9']) iss('check', 'car9', 'You entered business vehicle costs. Schedule C Part IV (miles and written records) must be complete.'); });
  if (st === 'S' && D.some(x => x.half)) iss('check', 'hoh?', 'You chose Single but a dependent lived with you more than half the year. If you paid over half the cost of keeping up the home, you likely qualify as Head of household, which usually lowers your tax (IRC §2(b)).');
  if (st === 'HOH' && !D.some(x => x.half) && !inp.hohChild) iss('stop', 'hoh', 'Head of household needs a qualifying person who lived with you more than half the year (a dependent parent can live elsewhere). None was entered.');
  if (st === 'QSS' && !D.some(x => x.qc)) iss('stop', 'qss', 'Qualifying surviving spouse needs a dependent child who lived with you all year, and a spouse who died in 2024 or 2025.');
  if (isDep && (inp.deps || []).length) iss('stop', 'depdep', 'Someone who can be claimed as a dependent cannot claim dependents.');
  if ((inp.deps || []).length > 4) iss('stop', 'deps4', 'The 1040 has room for 4 dependents. Yours are all counted in the math, but you must attach a statement listing the others.');
  D.forEach(x => { if (!x.dob) iss('stop', 'dep-dob', 'A dependent is missing a date of birth.'); else if (!x.qc) iss('check', 'dep-qr', (x.first || 'A dependent') + ' is not a “qualifying child” by age, relationship or residency, so they must pass the qualifying-relative tests: gross income under $5,300 and you paid over half their support (IRC §152(d)).'); });
  if (!iso(you.dob) || (J && !iso(sp.dob))) iss('stop', 'dob', 'A date of birth is missing. Age changes the standard deduction, senior deduction and credits.');
  const U = inp.unsupported || {}; const ul = { rental: 'Rental, royalty, partnership, S corporation or trust income (Schedule E / K-1)', farm: 'Farm income (Schedule F)', market: 'Health insurance from HealthCare.gov or a state marketplace (Form 8962)', home: 'Sale of a home or other real estate', iso: 'Incentive stock options (Form 6251)', foreign: 'Foreign earned income (Form 2555) or a foreign employer', adopt: 'Adoption expenses (Form 8839)', basis: 'After-tax money in a traditional IRA, or a Roth conversion (Form 8606)', nol: 'A net operating loss carried from another year', tipsun: 'Tips you did not report to your employer (Form 4137)', nra: 'You (or your spouse) were a nonresident or dual-status alien', house: 'You paid a nanny, housekeeper or other household worker $3,000 or more (Schedule H)', collect: 'Sale of collectibles or depreciated real estate (28% or 25% gain rates)' };
  for (const k in ul) if (U[k]) iss('stop', 'u-' + k, ul[k] + ' is not handled by this app. The return below leaves it out, so it is incomplete.');
  return { F, issues, D, itemized: itemize, agi: AGI, ti: TI, net: f['34'] - f['37'], stdAmt: std, itemAmt: a['18'], forced, halfSE, seHI, seRet, nk, nC, stWh, netCG: pos(netCG), ltg: d['15'], stg: d['7'] };
}

/* Figure the whole return both ways and keep the better one (IRC §63(e)); separate filers must match (§63(c)(6)). */
function compute(inp) {
  const A = run(inp, false), B = run(inp, true); let pick = B.net > A.net ? B : A; if (B.forced) pick = B; if (inp.force === 'item') pick = B; if (inp.force === 'std' && !B.forced) pick = A;
  pick.alt = pick === A ? B : A; pick.stdNet = A.net; pick.itemNet = B.net; pick.stdAmt = A.stdAmt; pick.itemAmt = B.F.sa['18']; delete pick.alt.alt;
  pick.issues.sort((x, y) => (x.lvl === 'stop' ? 0 : 1) - (y.lvl === 'stop' ? 0 : 1)); return pick;
}
const api = { compute, run, taxOn, rateTax, eicAt, P, R, N, aged65 };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Fed = api;
})(typeof window !== 'undefined' ? window : globalThis);
