# ExamWhen? launch runbook

## Readiness on 3 December 2026

The local build produces 104 approved timetables and 109 indexable pages. It already generated a static timetable and could emit a sitemap and canonicals when given an origin. The launch changes add a production-origin check, robots.txt, a static 404, page-specific social previews, WebSite and WebPage JSON-LD, and an audit of the complete catalogue. The homepage footer links to All timetables. Individual pages link to their semester’s section, show their source status, and share the direct canonical URL. The build copies approved datasets and the source PDFs those datasets reference.

The registrar delegates `examwhen.info` to Cloudflare nameservers. The Workers configuration is ready locally. Check zone activation in the dashboard before connecting the domain. Live HTTPS, search indexing, rankings and field Core Web Vitals remain unverified.

### Implementation files

- Build and audit in [prerender](../scripts/prerender.mjs), [site-origin validation](../scripts/site-origin.mjs), [production audit](../scripts/verify-site.mjs), [Vite config](../vite.config.js) and [static-build tests](../web-build.test.mjs).
- Shared timetable identity and sharing in [timetable-data.mjs](../timetable-data.mjs), [src.jsx](../src.jsx), [timetable-entry.jsx](../timetable-entry.jsx) and [style.css](../style.css). The homepage footer link lives in [homepage.mjs](../homepage.mjs).
- The public template and assets are [index.html](../index.html), [published fallback CSS](../public/published.css), [Cloudflare headers](../public/_headers), [favicon](../public/favicon.png) and [share card](../public/share-card.png). The old SPA rewrite was removed.
- The [Wrangler configuration](../wrangler.json) deploys the built directory as Worker Static Assets. Wrangler is pinned in the npm lockfile as a development dependency.
- The [monitor workflow](../.github/workflows/timetable-monitor.yml) reports incomplete access and the last successful check. The [README](../README.txt) links to deployment and manual intake.

### Local verification and performance

The Node 24.22.3 production and branch-preview builds passed. The JavaScript, static build, SEO audit and 18 Python monitor tests passed. Astryx Doctor reported zero failures and three existing diagnostics. The local Vite production server returned 200 for representative timetables, robots.txt and sitemap.xml, and 404 for unknown routes and disabled university data. The production origin check rejected both a missing origin and a preview hostname.

Wrangler’s local runtime confirmed 200 responses for the homepage, direct timetables, sitemap, CSS, JavaScript, JSON and an archived PDF. It also confirmed custom 404s, 307 redirects for index aliases, and noindex headers on simulated `workers.dev` production and preview hostnames. Mobile Edge verified the countdown, paper removal and Undo, and a timetable without JavaScript. The deployment dry run passed.

Headless Edge tested light and dark themes, a narrow mobile viewport, keyboard scheme changes, breadcrumb and browser navigation, the IST countdown, hide and Undo, refresh, print, share and clipboard fallbacks, elective persistence and a complete schedule without JavaScript. VTU backlog behaviour was exercised with a fixture because the public catalogue has no approved backlog route. The contextual report POST was intercepted in the browser and did not deliver email.

One cold local lab load per route in headless Edge on Windows used a 390×844 viewport, 4× CPU slowdown, 150 ms latency and 1.6 Mbps download. The figures are observations from that local setup.

| Route | LCP before → after | CLS before → after |
|---|---:|---:|
| Home | 2.32 s → 2.25 s | .026 → .014 |
| KTU semester picker | 2.28 s → 2.66 s | .025 → .014 |
| KTU S4 branch picker | 2.26 s → 2.68 s | .025 → .016 |
| KTU S5 IT regular | .51 s → .55 s | .204 → .000 |
| KTU S4 IT Supply | .48 s → .50 s | .218 → .001 |
| VTU S7 CSE regular | .50 s → .49 s | .234 → .001 |
| Directory | .43 s → .46 s | .000 → .000 |

Static styles now keep fallback content in place while the component reset loads. The existing Latin Figtree font is a separate cacheable WOFF2 file. In the local runs no page requested a PDF on load, the directory transferred about 7.2 KB, and the timetable sample transferred roughly 357 KB during full enhancement. The interactive pickers still merit mobile testing on the deployed site. Use PageSpeed Insights after launch for field data when available. This local test did not measure INP.

### Timetable evidence

- KTU S3/S5 use the archived 7 November detailed notices. Source hashes and page ranges were verified for all 96 approved KTU routes, and printed course codes were checked on the cited pages for 313 detailed route-paper entries. The 16 November calendar supplies dates and session designations for all 56 slot-mapped Supply routes, including 2024 S1, S2 and S4. See [curriculum, timings and exceptions](../ktu-supplementary-review.md). The live KTU monitor returned browser-verification-required. Check official announcements manually before launch, especially S1 and approaching Supply exams. Registration notices are tracked separately from schedule evidence. [KTU revised calendar](https://objectstorage.ap-hyderabad-1.oraclecloud.com/n/axpwhs6wi8wr/b/ktunotes-files/o/notifications/2026/11/ug-programmes-revised-examination-calendar-november-2026-to--1794827477.pdf)
- The eight VTU 2022 Scheme S7 routes retain the 4 November revision. The final circular signed 30 November and posted 1 December includes 2022 Scheme semesters III–VI and other exam schedules. It contains no 2022 Scheme S7 replacement. Public backlog routes require separate eligibility and source review. [VTU S7 revision](https://vtu.ac.in/wp-content/uploads/2026/11/RTT_UG_VII_D26J27_04_11_2026.pdf) · [1 December notice and attachment](https://vtu.ac.in/en/2026/12/42178/)

Preserve completed schedules at their established URLs. A materially different exam cycle, scheme or mode gets its own approved URL. Cycle-less KTU routes keep their original exam identity. The directory labels each exam type, scheme and term, and individual timetables display an archive label for cycles outside the university’s configured current cycle.

## Cloudflare Workers setup

| Field | Value |
|---|---|
| Service | Workers Static Assets, Free, Git integration |
| Worker name | `examwhen` |
| Repository | `ajwadio/ExamWhen` |
| Production branch | `main` |
| Root directory | Repository root (leave at the default) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Preview command, if enabled | `npx wrangler preview` |
| Asset directory | `./dist`, set in `wrangler.json` |
| Build variable | `NODE_VERSION=24.22.3` in Production and any enabled Preview build settings |
| Production variable | `SITE_URL=https://examwhen.info` |
| Preview variable | Leave `SITE_URL` unset. The build also ignores it on non-production branches. |
| Runtime variables | None |

The npm lockfile supplies dependencies. Workers Builds injects `WORKERS_CI=1` and `WORKERS_CI_BRANCH`, which enforce the production origin on `main`. Other Workers Builds emit HTML with `noindex` and omit the production sitemap, canonical, Open Graph URLs and structured data. The build regenerates the approved KTU catalogue, bundles the frontend, prerenders HTML and audits the output. It needs no Python runtime, Gemini key or university portal access. [Build variables](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#environment-variables) · [Node settings](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)

Static asset requests are free and unlimited on Workers Free. The build contains 270 public files and its largest file is about 1.43 MiB. The Free limits are 20,000 files per version, 25 MiB per file, 3,000 build minutes per month, one concurrent build per account and a 20-minute build timeout. Domain renewal is separate. Wrangler serves the files directly without an application Worker script, storage service or runtime bindings. [Static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Asset limits](https://developers.cloudflare.com/workers/platform/limits/#static-assets) · [Build limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)

### Steps that require your account

1. In Cloudflare, confirm the `examwhen.info` zone is **Active**. Keep DNS records used for mail or other services.
2. Once the migration reaches GitHub `main`, open **Workers & Pages → Create application → GitHub**. Authorize access to `ajwadio/ExamWhen` and choose the repository. Enter the settings above and select **Save and Deploy**. Add the production variables under **Settings → Build → Build variables and secrets**. If the first build started before the variables were saved, retry it from the Worker’s build history. Verify the first successful build at the assigned `workers.dev` URL. [Connect a new Worker](https://developers.cloudflare.com/workers/ci-cd/builds/#connect-a-new-worker)
3. In **Settings → Build → Branch control**, set `main` as the production branch and leave **Enable Preview Builds** off initially to avoid builds from monitor and automation branches. If you later enable previews, use the preview command and build variables above. Use the generated `workers.dev` preview URLs, which also receive Cloudflare’s `X-Robots-Tag: noindex` header. [Branch controls](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/) · [Worker Previews](https://developers.cloudflare.com/workers/previews/)
4. In the deployed Worker, select **Settings → Domains & Routes → Add → Custom Domain** and enter `examwhen.info`. Cloudflare provisions the DNS record and TLS certificate. Wait for HTTPS to work before submitting the sitemap. Enable **Always Use HTTPS** in the zone if needed and check the HTTP redirect. If DNS already has a conflicting record, confirm what uses it before replacing it. [Worker Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
5. Verify that pages on the apex lack a blanket `noindex` and that the temporary `workers.dev` hostname sends `X-Robots-Tag: noindex`. After the apex works, you can change `workers_dev` to `false` in `wrangler.json` and redeploy to disable the temporary production hostname. Keep `preview_urls` enabled if you use previews. For an optional `www` hostname, use a permanent redirect that keeps the path and query string. [Static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/#prevent-your-workersdev-urls-showing-in-search-results) · [Preview URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)

### Verify the deployment

```powershell
curl.exe -I https://examwhen.info/ktu/2024/s5/it/
curl.exe -I https://examwhen.info/this-timetable-does-not-exist/
curl.exe -I https://examwhen.info/timetables/index.html
curl.exe -fsS https://examwhen.info/robots.txt
curl.exe -fsS https://examwhen.info/sitemap.xml
```

Expect 200 for a timetable, 404 for a missing route and 307 to `/timetables/` for the index-file alias. Verify that the raw HTML contains subject rows, IST timestamps, source links and a canonical matching the sitemap. Open a source PDF from a timetable. Test light and dark mode, sharing and no-JavaScript rendering on a phone. Use a mocked report submission unless real delivery is authorized. Test preview and production headers separately. HTML and current data revalidate. Only fingerprinted assets get one-year immutable browser caching. Avoid a zone-wide Cache Everything rule. [Worker HTML routing](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/) · [Static asset caching](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

Workers Static Assets serves the full PDF for a byte-range request. The archived source PDFs are small enough to serve directly. [Range requests](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/#range-requests)

### Reproduce locally

```powershell
npm ci
$env:SITE_URL = 'https://examwhen.info'
npm run build -- --production
npm test
npm run test:web
node scripts/verify-site.mjs
npx wrangler deploy --dry-run
npx wrangler dev --local --ip 127.0.0.1
```

## Search setup and priority pages

1. In [Google Search Console](https://search.google.com/search-console/), add a **Domain** property for `examwhen.info`. Copy the provided TXT value into **Cloudflare → DNS → Records → Add record** with type TXT and name `@`. Save it, click **Verify** in Search Console and keep the TXT record. [Google ownership verification](https://support.google.com/webmasters/answer/9008080)
2. In **Sitemaps**, submit `https://examwhen.info/sitemap.xml`. For the homepage, directory and a few priority timetables, use **URL Inspection → Test live URL**. Choose **Request indexing** after verifying the rendered page. Use the sitemap for the rest. [Google sitemap report](https://support.google.com/webmasters/answer/7451001) · [URL Inspection](https://support.google.com/webmasters/answer/9012289)
3. In [Bing Webmaster Tools](https://www.bing.com/webmasters/), import the verified Google property if offered. Otherwise follow Bing’s DNS verification prompt. Submit the same sitemap and check one timetable with **URL Inspection**. [Bing inspection](https://www.bing.com/webmasters/help/url-inspection-55a30305)
4. Brave can discover the same crawlable pages. Brave’s official help describes its [Submit URL page](https://search.brave.com/submit-url) for re-fetching and delisting. Normal discovery and the sitemap are sufficient for launch. [Brave crawler guidance](https://search.brave.com/help/brave-search-crawler)

| Student search | Canonical URL after launch |
|---|---|
| ExamWhen KTU or VTU schedules | [Homepage](https://examwhen.info/) · [All timetables](https://examwhen.info/timetables/) |
| KTU S5 IT regular November 2026 | [2024 Scheme S5 IT](https://examwhen.info/ktu/2024/s5/it/) |
| KTU S3 CSE regular November 2026 | [2024 Scheme S3 CSE](https://examwhen.info/ktu/2024/s3/cse/) |
| KTU S1 IT Supply December 2026 | [2024 Scheme S1 IT](https://examwhen.info/ktu/2024/s1/it/december-2026-supplementary/) |
| KTU S4 Supply January 2027 | [S4 timetable directory](https://examwhen.info/timetables/#ktu-s4) · [2024 Scheme S4 IT](https://examwhen.info/ktu/2024/s4/it/january-2027-supplementary/) |
| KTU 2019 Scheme Supply | [S5 IT](https://examwhen.info/ktu/2019/s5/it/january-2027-supplementary/) · [S6 IT](https://examwhen.info/ktu/2019/s6/it/december-2026-supplementary/) |
| VTU S7 CSE December 2026 | [2022 Scheme S7 CSE](https://examwhen.info/vtu/2022/s7/cse/2026-dec-2027-jan-regular/) |

The catalogue lacks a standalone 2024 Scheme S1 regular route, a KTU S8 Supply route and a public VTU Backlogs route. The directory can guide these visitors to verified schedules while more data is reviewed. Search and AI search read the same timetable HTML. The robots file permits search crawlers, including OAI-SearchBot, and disallows GPTBot. Check Cloudflare managed bot and robots settings after activation to preserve that policy. [Google AI features](https://developers.google.com/search/docs/appearance/ai-features) · [OpenAI crawler roles](https://developers.openai.com/api/docs/bots)

## After launch

- **Weekly** Check Search Console’s indexing, sitemap and performance reports. Compare queries, impressions, clicks, CTR and position by timetable page. High impressions with low CTR can point to titles or descriptions worth refining. Add coverage when a real search intent has a verified schedule. Share direct links with relevant class groups and student associations.
- **After a timetable revision** Review the Actions job summary, candidate data and official PDF. Use the [manual intake instructions](../README.txt) if the KTU listing requires browser verification. Promote only approved data. After the approved commit reaches `main`, wait for Workers Builds and check the public timetable and sitemap. A failed build leaves the prior deployment in place.
- **Optional IndexNow** Once the production domain and deployment-success signal are verified, host the matching public verification key file on the apex. Compare the previous deployed catalogue with the newly deployed one. POST only new, changed, moved or removed approved canonical URLs with the host and key. Inspect responses and respect rate limits. This release makes no submissions and has no key. [IndexNow protocol](https://www.indexnow.org/documentation)
- **Optional analytics** Before activation, update Privacy to describe Cloudflare Web Analytics. Open **Web Analytics → Add a site**, select the proxied `examwhen.info` hostname, and verify that the analytics beacon loads. Use visits, page views, paths, referrers, devices and available Web Vitals. Use Search Console for Google search traffic. [Cloudflare Web Analytics setup](https://developers.cloudflare.com/web-analytics/get-started/)
- **Free tools** Search Console and the live HTTP checks are essential. [PageSpeed Insights](https://pagespeed.web.dev/) provides lab and available field data. [Rich Results Test](https://search.google.com/test/rich-results) and [Schema Markup Validator](https://validator.schema.org/) check supported Google markup and general schema. [Bing Webmaster Tools](https://www.bing.com/webmasters/) covers secondary indexing. [Screaming Frog](https://www.screamingfrog.co.uk/seo-spider/) and [Ahrefs Webmaster Tools](https://ahrefs.com/webmaster-tools) are optional within their free allowances. [Google Trends](https://trends.google.com/) can compare wording when enough data is available.
