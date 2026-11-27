# ExamWhen?

KTU 2024 Scheme semester/branch picker connected to one reusable examination timeline. Preserve branch order CSE, ECE, ME, CE, EEE, ML, AD, IT. S3 and S5 have eight independently loaded JSON datasets each; S1 remains unavailable pending an official timetable.

Reuse the existing Astryx timetable and elective Selector. Preserve its dark theme, mobile layout, countdown, print layout and footer. Use native History routing and fetch only the requested dataset. Netlify receives the entire dist folder, including data and the SPA fallback.

Exam facts come from the supplied approved scans. Curriculum references establish shared-course applicability only. Keep publication, revision and website verification timestamps distinct. Never guess missing papers or sessions. Choices are saved per semester and branch, validated against current options, and never override explicit URL identity.

Preparation rows are calculated from calendar dates and collapsed on entry. Their chevron supports keyboard operation, aria-expanded and reduced motion. SWAYAM is a separate existing personal S5 IT notice with an unconfirmed date, rather than a KTU paper.
