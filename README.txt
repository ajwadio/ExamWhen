ExamWhen? — VTU import and monitoring

Local site
  npm ci
  npm test
  npm run build
  npm run test:web
  npm run preview

Netlify uses npm run build and publishes dist/. Its URL environment variable
supplies the canonical domain for static timetable pages and sitemap.xml. To
build a manual deployment with sitemap, set SITE_URL to your production origin.
Upload the whole dist folder. It contains the KTU, VTU, and Anna route pages,
the published timetable directory, picker JSON, shared assets, and _redirects.
A static server must serve directory index files. The published schedule and
source links are visible while the interactive timetable loads, and remain
available if its JavaScript or data request fails.

Homepage footer
  Set githubUrl in homepage.mjs to the public repository or maintainer profile.
  Set issueUrl to a verified public issue tracker or reporting form.
  Alternatively, for Netlify hosting, enable Form detection in Netlify, set
  netlifyIssueForm to true in homepage.mjs, and rebuild/redeploy. Reports then
  arrive in the Netlify Forms dashboard as examwhen-issue. With neither option
  configured, the report page explains that this deployment cannot receive reports.

Initial import
The published 22 Oct 2026 notice (posted 23 Oct) supplies the base B.E./B.Tech.
S7 scope. The signed 4 Nov revision (posted 5 Nov) supersedes all five S7
sessions in that scope. The revision has separate 2022 and 2021 columns. Only
2022 Scheme A has branch mappings in this import. The 18 Nov multi-semester
notice is a draft. See vtu-coverage.txt for source links and limits.

scripts/vtu_backfill.py regenerates the initial JSON from the visually reviewed
revision and the official scheme PDFs listed in its PROGRAMMES table. Supply a
directory with vtu-revised.download and vtu-cat-<catalogue-name>.pdf files.
The revision's SHA-256 must match the reviewed scan. The script is specific to
this historical backfill. Update scripts/vtu-catalogue.json with reviewed
official courses when extending future automated mappings.

Local monitor
  python -m pip install -r scripts/vtu-requirements.txt
  python scripts/test_vtu_monitor.py
  python scripts/vtu_monitor.py --archive-pages 3 --no-ai

The monitor reads .env when present. It accepts GEMINI_API_KEY and GEMINI_MODEL
(default gemini-3.5-flash-lite). The real key belongs in a local .env or a
GitHub Actions secret. .env.example contains configuration names only. Use
--no-ai to review results without a model call. Files under .vtu-work are local
state and candidate reports. Unresolved or structurally unsafe rows remain
pending for a reviewer. Drafts are tracked separately from publishable data.

GitHub
Commit the source to the intended ExamWhen repository and review the initial
import PR. After the workflow is on that repository's default branch, add a
repository Actions secret named GEMINI_API_KEY. The workflow also runs without
it and reports scans requiring transcription. Allow GitHub Actions to create
pull requests in the repository's Actions workflow permissions. The two
branches are vtu-monitor-state (durable state only) and
automation/vtu-timetable-review (one open review PR at a time). Enable Actions
failure notifications in GitHub so failed jobs are visible off-device.

The monitor runs around every six hours. Use Actions > Monitor university timetables
> Run workflow to rerun or increase archive depth. Compare the last successful
workflow run or state timestamp with the schedule if monitoring looks stale.
A run warns when its previous successful check was over 24 hours ago. GitHub
can disable scheduled workflows on inactive public repos and may delay runs.

Review the source, proposedByBranch, candidateDatasets and differences under
review/vtu/ before publishing. A changed PDF hash alone does not prove it
supersedes a timetable. Verify scope and dates manually, update publication
metadata and promote approved datasets to public/data with catalogue entries.
A review packet by itself has no effect on the public site. Prior source
hashes and review files remain auditable via repository history. Maintain
programme and elective catalogues from official schemes as coverage grows.

VTU semester and backlog availability
  public/data/vtu/cycles.json sets the default cycle and its regular-semester
  grid. Add the verified scope for a future cycle there. Buttons activate
  only when the build finds approved, applicable timetable records.

  The existing monitor hashes and tracks drafts and on-demand notices without
  transcribing them into a common schedule. It keeps arrear, makeup, regular
  and other row scopes distinct and sends new candidate records to the same
  review pull request. To extend the verified mapping, add catalogue entries
  for the actual scheme and semester. An entry can set branch explicitly when
  the same branch already has a mapping under another catalogue key.

  To publish a backlog timetable, verify the official dates, eligible cohort,
  course codes, and source PDF before adding a separate arrear dataset and
  route to public/data/vtu/index.json. Use cycle.examTypes and selectionMode
  to identify the published scope, retain the official notice/PDF URLs and
  hash, set verification.status to verified-listed-papers, and set
  publication.status to approved with classification final or revised.
  A build then enables Backlogs for that cycle. The existing S7 datasets retain
  their original verified revision metadata.

KTU
The same GitHub Actions workflow runs one independent job per university.
KTU uses ktu-monitor-state and automation/ktu-timetable-review. VTU keeps its
existing state and review branches. The same GEMINI_API_KEY works for both jobs.

Run the live KTU check locally with:
  python scripts/vtu_monitor.py --university ktu --no-ai
KTU's current public listings require browser verification and return a JS
shell to plain HTTP clients. The KTU job reports source-unavailable and keeps
processing any known, accessible official attachments. Add verified official
notice/attachment links to scripts/ktu-notices.json if KTU provides them.
Use entries with id, title, url and pdfs. Keep the list on KTU-owned hosts.

To process a copy obtained through the official portal, put it in a local
intake directory with notices.json. The manifest is an array of entries with
id, title, file (a PDF basename), and optionally url, pdfs and officialDate.
Run:
  python scripts/vtu_monitor.py --university ktu --ktu-intake DIRECTORY --no-ai
Omit --no-ai for difficult/scanned official PDFs when Gemini is needed. The
monitor saves review packets under .ktu-work/review. Approved scheme-specific
branch and elective mappings are reused for the matching scope.
A new semester or unknown course requires a reviewed official course mapping.
Partial revisions are reported without implicitly removing papers. A local
intake run does not advance the live discovery success timestamp.

Keep candidate drafts under review/. After checking the original source,
promote approved branch JSON into public/data/ktu/2024/s1 (or s3/s5), mark
publication.status as approved and classification as final or revised, and
include the confirmed source and cycle. Build regenerates the KTU route
index. S1 becomes selectable as soon as an eligible approved branch is
deployed. A draft or a supplementary-only dataset does not make it selectable.
Source PDF links prefer verified official URLs and can point to approved
archived copies where a public original attachment URL is unavailable.

KTU regular and supply coverage for November 2026
  public/data/ktu/cycles.json sets the current regular-semester grid.
  The archived 2019 Scheme S7 and 2024 Scheme S3 sources support both exam
  types. Reproduce the reviewed backfill with node scripts/ktu-backfill.mjs.
  Its S7 transcription and programme evidence are in scripts/ktu-reviewed-s7.json.
  See ktu-source-review.txt for coverage and provenance limits.

  Publish confirmed supply records as full-time B.Tech with selectionMode
  supplementary and a cycle-specific path. Preserve the source SHA-256 and
  detailed-timetable document kind, and set verification.status to
  verified-listed-papers. Approval and rebuilding activates the corresponding
  Supply Exams semester. Programme and cycle scope stay explicit in review
  packets. Registration and calendar notices are tracked without extraction.
  Postponements go through source review before any published schedule changes.

Anna University
The Anna University picker covers non-autonomous affiliated B.E./B.Tech.
full-time students. The November/December 2026 regular picker offers S1 and
S3 (R2025) and S5 and S7 (R2021) for eight priority programmes. These lists
contain verified theory papers. R2021 S7 also includes searchable Open
Electives II–IV based on the programme's curriculum and published exam list.
Check the hall ticket for professional electives, college offerings and
internship-specific S7/S8 schedules. Choose Arrears &
hall-ticket papers for mixed official lists and their even-semester papers.
The regular picker opens the timetable directly when only one verified option
applies. Multiple matching schedules use an inline regulation or scheme
selector. The picker groups approved routes by exam cycle, mode, semester and
branch. KTU can index additional published scheme folders without UI changes.

Registered-paper lists initially show every published paper. Remove papers outside your hall
ticket with the row's X. Undo restores a removed row, and Restore all papers
clears the saved removals for that timetable. The combined official PDF lists can
include arrears, elective papers and papers from other registration paths.

Local manual run:
  python scripts/vtu_monitor.py --university anna --no-ai
Anna University is temporarily disabled in the public site and scheduled
workflow. Its source data and local monitor are retained. Anna reads the
aucoe.annauniv.edu affiliated timetable and notifications, checks robots rules
and tracks PDF hashes. Anna uses anna-monitor-state and
automation/anna-timetable-review. A failed source check does not advance the
last-success time. Hosted GitHub verification requires the destination repo.

For a difficult changed PDF, install scripts/anna-requirements.txt and use
the existing GEMINI_API_KEY. Anna's SDK fallback defaults to
gemini-3.5-flash-lite; an expressly authorized fallback can be configured
with ANNA_GEMINI_FALLBACK_MODEL. Model output stays review-only.

Reproduce the reviewed import with scripts/anna_backfill.py. The input folder
contains doc-0.pdf (R2025), doc-1.pdf (R2021), doc-2.pdf (R2017), doc-3.pdf
(official UG additions), programme-<code>.pdf for the eight R2025 curricula,
and curriculum-links.json mapping programme codes to their official URLs.
Use the coverage report and validate the official links before regeneration.
After the initial Anna backfill, scripts/anna_regular_2021.py adds the verified
R2021 S5/S7 theory routes from the reviewed R2021 examination PDF and the eight
official curriculum PDFs. The curriculum input directory contains one PDF per
branch slug and links.json mapping those slugs to their official CAC URLs.
Never build confirmed public data directly from a monitoring proposal.
Use the same approval workflow to promote reviewed JSON and index entries.

The production bundle now uses shared Vite assets so hundreds of static pages
can share the same JavaScript and CSS. Deploy the whole dist directory,
including assets/, data/, sources/ and _redirects. Netlify supplies URL for
canonical URLs and sitemap, or set SITE_URL for a manual production build.
