import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { scenarios, query, pick, summarize } from './price.mjs';

const item = scenarios.netflix;
const us = { amount: 20, currency: 'USD', usd: 20 };
const testPlan = (prices, period = 'month') => ({ plan: 'Standard', period, prices });
const payload = {
  code: 200, data: {
    plans: [testPlan({us}, 'year'), testPlan({us, pk: { amount: 800, currency:'PKR', usd: 3 }})],
    countries: [{country:'vn',status:'unavailable',reason:'timed_out'}], fxNote:'FX note'
  }
};
const run = (...args) => execFileSync(process.execPath, ['price.mjs', ...args],
  {cwd: import.meta.dirname, encoding:'utf8', env:{}});

test('requests the published API path, omits missing auth, uses all 12 countries', async () => {
  const res = await query(item, undefined, async (url, options) => {
    assert.equal(url, 'https://price.context.dev/help.netflix.com/en/node/24926');
    assert.equal(options.headers.Accept, 'application/json');
    assert.equal(options.headers['X-Countries'], 'us,il,ar,tr,vn,my,th,ph,za,ec,pk,in');
    assert.ok(!('Authorization' in options.headers));
    assert.equal(options.redirect,'error');
    return Response.json(payload);
  });
  assert.equal(res.fxNote, 'FX note');
  assert.equal(res.plans.length, 2);
});
test('authorization is sent only as a header and failures omit server text', async () => {
  for (const status of [401,429,500]) {
    await assert.rejects(query(item,'dummy',async (url, opts) => {
      assert.equal(opts.headers.Authorization, 'Bearer dummy');
      assert.ok(!url.includes('dummy'));
      return new Response('dummy', {status});
    }), err => err.message.includes(String(status)) && !err.message.includes('dummy'));
  }
});
test('reject invalid schema, API errors, network errors and invalid JSON',async () => {
  for (const fn of [async()=>Response.json({}),async()=>Response.json({...payload,code:403}),
    async()=>new Response('<html>'), async()=>{throw new Error('dummy')}]) {
    await assert.rejects(query(item, 'dummy', fn), err => !err.message.includes('dummy'));
  }
});
test('country and URL boundaries', async () => {
  for (const patch of [{countries:'US,us'}, {countries:'us,us'}, {countries:'all'},
    {url:'https://test@other.com/x'},{url:'http://help.netflix.com'}]) {
    await assert.rejects(query({...item,...patch},'',async()=>Response.json(payload)));
  }
});
test('match period and plan exactly, retain missing rows and sort converted prices', () => {
  const report = pick(item,payload.data);
  assert.equal(report.rows.length,12);
  assert.equal(report.rows[0].country,'pk');
  assert.equal(report.rows.find(r=>r.country==='vn').issue,'timed_out');
  assert.equal(report.rows.find(r=>r.country==='th').issue,'no_match');
  assert.equal(summarize(report).ratio,6.67);
  assert.equal(pick(item,{plans:[]}).rows[0].issue,'no_match');
});
test('missing, rounded zero, and bad values never rank as cheap', () => {
  const data={plans:[testPlan({us,vn:{amount:65,currency:'VND',usd:0},ar:{...us,usd:null},
    tr:{...us,usd:-1},ph:{...us,currency:'?'}, pk:{...us,amount:0,usd:0},in:{...us,amount:'10'}})]};
  const report=pick(item,data);
  assert.equal(summarize(report).ratio,null);
  assert.equal(report.rows.filter(r=>!r.issue).length,1);
  assert.equal(report.rows.find(r=>r.country==='pk').issue,'verify_zero');
  assert.equal(report.rows.find(r=>r.country==='vn').issue,'review');
});
test('ties are explicit and never produce an arbitrary winner', () => {
  const summary=summarize(pick(item,{plans:[testPlan({us,ar:us})]}));
  assert.equal(summary.ratio,1);
  assert.deepEqual(summary.lowest,['us','ar']);
});
test('offline CLI reproduces the published result without a key', () => {
  const text=run('netflix','--offline');
  assert.match(text,/6.92/);
  assert.match(text,/14,999 ARS/);
  assert.match(text,/19 Dec 2026/);
  assert.doesNotMatch(text,/Extra member/);
});
test('offline batch contains every example and preserves unresolved probes', () => {
  const reports=JSON.parse(run('all','--offline','--json'));
  assert.equal(reports.length,10);
  assert.ok(reports.find(x=>x.id==='spotify').rows.some(r=>r.country==='vn'&&r.issue==='review'));
  assert.match(run('--list'),/hotel/);
  assert.match(run('hotel','--offline'),/no_price_found/);
  assert.match(run('tour','--offline'),/19\.57/);
});
test('unknown commands have nonzero exit status', () => {
  for (const args of [['typo'],['--bogus'],['constructor'],['netflix','app']]) {
    const result=spawnSync(process.execPath,['price.mjs',...args],{cwd:import.meta.dirname});
    assert.equal(result.status,1);
  }
});
