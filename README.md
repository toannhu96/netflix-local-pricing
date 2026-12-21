# Check regional prices with Context.dev

A reproducible companion to the [Context.dev Price announcement](https://x.com/getcontextdev/status/2134404263556374593). The capture covers 10 public pages and 11 claims on 21 December 2026. Argentina and Türkiye share the Netflix request. The US serves as a reference market. The Vietnamese post also compares Argentina to Vietnam.

## Run it

Use Node.js 22.18 or later. No install or dependencies are required. In this directory, run any of the following commands.

```sh
node price.mjs netflix --offline
node price.mjs all --offline --json
node price.mjs --list
node price.mjs netflix
node price.mjs steam
sh four-markets.sh
```

The first two commands replay the saved observations without network access. The last three make live requests. The shell script uses curl and prints the full JSON response for four countries. With no arguments, the Node script queries Netflix. Use the explicit `all` option for all ten pages, including the adult subscription pricing page. Each request may take a while and can count against the API limit. Live results can change or come from the provider's cache.

For higher limits, set `CONTEXT_DEV_API_KEY` using your secret manager. The script only sends it to the fixed Price host in the Authorization header. For a temporary local run in zsh, the following prompt hides the value and keeps it out of your shell history.

```zsh
( read -rs 'CONTEXT_DEV_API_KEY?Context.dev key: ' && export CONTEXT_DEV_API_KEY && node price.mjs netflix )
```

## Minimal request

The [Price endpoint](https://price.context.dev/) accepts the target host and path after its own URL. Use the header to select locations. This shorter request works without a key within the public rate limits.

```sh
curl -fsS -H 'Accept: application/json' \
  -H 'X-Countries: pk,ar,vn,us' \
  https://price.context.dev/help.netflix.com/en/node/24926
```

The API headline for our 12-country run was the extra-member charge. Select by exact name and billing period instead. For example, in a Node.js module, use the following code.

```js
const res = await fetch('https://price.context.dev/help.netflix.com/en/node/24926', {
  headers: { Accept: 'application/json', 'X-Countries': 'pk,ar,vn,us' },
  redirect: 'error',
  signal: AbortSignal.timeout(160000)
})
if (!res.ok) throw new Error('Price returned HTTP ' + res.status)
const { data } = await res.json()
const plan = data?.plans?.find(p => p.plan === 'Standard' && p.period === 'month')
if (!plan) throw new Error('No Standard monthly plan in this response')
console.table(plan.prices)
```

## What the 11 checks found

All prices below are observed on the selected page, with estimated USD conversions using the FX note supplied by Price for 19 December 2026. The dates record when the responses were retrieved. The API may have reused earlier results. A single web page cannot establish universal pricing, account eligibility or final charges.

| Claim and example | Observed on 21 Dec 2026 | Interpretation |
|---|---|---|
| Israel · Pornhub Premium, monthly | IL and US $9.99 | The paid tier showed the same price. This says nothing about free content. |
| Argentina · Netflix Standard | AR $9.24, VN $10.07, US $19.99 | Sixth lowest of 12. The gap with Vietnam was about $0.83 per month. |
| Türkiye · Netflix Standard | TR $7.59, US $19.99 | Lower for this plan. Other streaming services were outside this check. |
| Vietnam · Ableton Live 12 Intro download | VN and US $79 | Same web price. |
| Malaysia · Duolingo 1,200 gems | MY, VN and US $4.99 | The public Apple web listing may use a default storefront. Local in-app checkout remains unverified. |
| Thailand · ibis Bangkok Riverside | TH missing, VN timed out, US $52 | No comparison. One room, two adults, 16–17 March 2027. Nonrefundable room without breakfast. |
| Philippines · Spotify Premium Individual | PH ₱169 ≈ $2.63, US $12.99 | Monthly price after any promotional period. The Vietnam conversion failed a quality check. |
| South Africa · Stardew Valley on Steam | ZA 95.40 ZAR ≈ $5.38, US $8.99 | About $3.61 lower for the game. Promotions can change. Vietnam was unavailable. |
| Ecuador · Paris Seine sightseeing cruise | EC, US and VN $19.57 | Same displayed listing. No date-specific booking or final total tested. |
| Pakistan · Atomic Habits ebook | PK unavailable, US $12.99 | The page was blocked for the PK check. No conclusion. |
| India · Delhi to Mumbai | IN and VN missing, US $72 | No comparison. One-way search on 16 March 2027, IndiGo Economy. No matching itinerary was established. |

## Evidence and limits

- [scenarios.json](scenarios.json) contains each target URL, country list, plan and billing period. Edit these for a new live comparison. Keep the originals with the offline captures. Dates on the hotel and flight URLs need updating for future trips.
- [snapshots.json](snapshots.json) preserves the selected plan, all returned amounts for that plan, country statuses, FX note and retrieval time. It is a reduced extract. [results.csv](results.csv) includes each requested country and the reason for any exclusion. Empty prices indicate missing data.
- The CLI sorts usable prices only, records ties, and declines to calculate a ratio with fewer than two valid observations. A missing or ambiguous plan is marked `no_match`. An explicit zero triggers verification. Positive amounts that convert to zero are excluded for review. Always check the plan and original pricing page.
- [Spotify Vietnam](https://www.spotify.com/vn-vi/premium/) listed 65,000₫ monthly after the promo. The response contained 65 VND and USD 0. The raw values remain in the evidence and the CLI excludes this row. [Spotify Philippines](https://www.spotify.com/ph-en/premium/) listed ₱169 monthly after the promo. [Spotify's account guidance](https://support.spotify.com/us/article/country-region-settings/) explains the payment-method requirement that may apply.
- The twelve Standard local amounts matched the corresponding Netflix country pages. Verify [PK](https://help.netflix.com/en/node/24926/pk), [IN](https://help.netflix.com/en/node/24926/in), [PH](https://help.netflix.com/en/node/24926/ph), [TR](https://help.netflix.com/en/node/24926/tr), [EC](https://help.netflix.com/en/node/24926/ec), [AR](https://help.netflix.com/en/node/24926/ar), [VN](https://help.netflix.com/en/node/24926/vn), [ZA](https://help.netflix.com/en/node/24926/za), [TH](https://help.netflix.com/en/node/24926/th), [MY](https://help.netflix.com/en/node/24926/my), [IL](https://help.netflix.com/en/node/24926/il) and [US](https://help.netflix.com/en/node/24926/us).
- No VPN, checkout or purchase was used. [Netflix's country policy](https://help.netflix.com/en/node/119024) ties account-country changes to moving. Local taxes may apply. The highest-to-lowest ratio in the chart uses the displayed rounded USD amounts.

## Tests

```sh
node --test --experimental-test-coverage --test-coverage-include=price.mjs price.test.mjs
```

The tests exercise the request format, error handling, plan selection, missing and suspect prices, ties, and offline command-line output. They make no live requests.
