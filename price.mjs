// Node.js 22.18+ • no dependencies. Run: node price.mjs netflix --offline
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
export const scenarios = read('scenarios.json');

function checkInput({url, countries}) {
  const page = new URL(url);
  const codes = countries.split(',');
  if (page.protocol !== 'https:' || page.username || page.password || page.port || page.hash)
    throw new Error('Use a public HTTPS pricing page without credentials or fragments.');
  if (codes.length > 14 || new Set(codes).size !== codes.length ||
      codes.some(code => !/^[a-z]{2}$/.test(code)))
    throw new Error('This demo accepts 1 to 14 distinct lowercase country codes.');
  return 'https://price.context.dev/' + page.host + page.pathname + page.search;
}

export async function query(item, apiKey, request = fetch) {
  const url = checkInput(item);
  const headers = {
    Accept: 'application/json',
    'X-Countries': item.countries,
    ...(apiKey ? {Authorization: 'Bearer ' + apiKey} : {})
  };
  let response;
  try {
    response = await request(url, {headers, redirect:'error', signal:AbortSignal.timeout(160_000)});
  } catch {
    throw new Error('Could not reach Price. Check the connection or use --offline.');
  }
  if (!response.ok) throw new Error('Price HTTP ' + response.status + '. Check your key or rate limit.');
  const body = await response.json().catch(() => null);
  if (body?.code !== 200 || !Array.isArray(body.data?.plans) || !Array.isArray(body.data.countries))
    throw new Error('Unexpected Price response. Expected data.plans and data.countries.');
  return {...body.data, retrievedAt:new Date().toISOString()};
}

const isPositive = n => Number.isFinite(n) && n > 0;
function row(country, value, state) {
  if (state?.status === 'unavailable' || !value) {
    const reason = state?.reason;
    return {country, issue: typeof reason === 'string' && /^[a-z_]{1,60}$/.test(reason) ? reason : 'no_match'};
  }
  const {amount, currency, usd} = value;
  // Never interpret a rounded USD zero, an absent price or an explicit zero as free.
  if (amount === 0 && usd === 0) return {country, issue:'verify_zero'};
  if (!isPositive(amount) || !isPositive(usd) || typeof currency !== 'string' ||
      !/^[A-Z]{3}$/.test(currency) || (currency === 'USD' && amount !== usd))
    return {country, issue:'review'};
  return {country, amount, currency, usd};
}

export function pick(item, data) {
  const {url, plan, period, countries} = item;
  const matches = data.plans.filter(p => p?.plan === plan && p.period === period);
  const prices = matches.length === 1 ? matches[0].prices : null;
  const rows = countries.split(',').map(cc =>
    row(cc, prices?.[cc], data.countries?.find(s => s?.country === cc))
  ).toSorted((a,b) => (a.usd ?? Infinity) - (b.usd ?? Infinity));
  const fxNote = typeof data.fxNote === 'string' ? data.fxNote.replace(/[\p{C}]/gu,'').slice(0,180) : '';
  return {url, plan, period, retrievedAt:data.retrievedAt, fxNote, rows};
}

export function summarize({rows}) {
  const ranked = rows.filter(r => !r.issue);
  if (ranked.length < 2) return {lowest:[],ratio:null};
  const min = ranked[0].usd;
  const lowest = ranked.filter(r=>r.usd === min).map(r=>r.country);
  return {lowest,ratio:Number((ranked.at(-1).usd / min).toFixed(2))};
}

function printReport(report) {
  const {id,plan,period,url,retrievedAt,rows,ratio,fxNote} = report;
  console.log('\n' + id + ' | ' + plan + ' | ' + period + ' | ' + retrievedAt);
  console.log(url);
  for (const r of rows) {
    const price = r.issue ? 'N/A  ' + r.issue :
      r.amount.toLocaleString('en-US') + ' ' + r.currency + '  ~ $' + r.usd.toFixed(2);
    console.log(r.country.toUpperCase() + '  ' + price);
  }
  console.log(ratio === null ? 'Insufficient comparable prices.' : 'Highest / lowest shown: ' + ratio + 'x');
  console.log(fxNote, 'Listed prices only. Verify the offer and checkout separately.');
}

async function main(args) {
  const ids = Object.keys(scenarios);
  const names = args.filter(a=>!['--json','--offline','--list'].includes(a));
  const selected = names[0] ?? 'netflix';
  if (names.length > 1 || (selected !== 'all' && !ids.includes(selected)))
    throw new Error('Usage: node price.mjs [name|all] [--offline] [--json] or --list');
  if (args.includes('--list')) return console.log(ids.join('\n'));
  const saved = args.includes('--offline') ? read('snapshots.json') : null;
  const results = [];
  for (const id of selected === 'all' ? ids : [selected]) {
    const item = scenarios[id];
    try {
      const data = saved ? saved[id] : await query(item, process.env.CONTEXT_DEV_API_KEY);
      if (data.url !== item.url) throw new Error('Unexpected source URL.');
      const report = pick(item,data);
      const result = {id,...report,...summarize(report)};
      results.push(result);
      if (!args.includes('--json')) printReport(result);
    } catch (err) {
      console.error(id + ' | ' + err.message);
      process.exitCode = 1;
    }
  }
  if (args.includes('--json')) console.log(JSON.stringify(results,null,2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main(process.argv.slice(2)).catch(err => {console.error(err.message);process.exitCode=1;});
