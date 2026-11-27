# ExamWhen? design

Preserve the centered landing screen: warm dark neutrals, self-hosted Figtree, pale warm question mark, one gradient containing #541212, title-case semibold prompts, 12px control corners and a semester breadcrumb with a subtle back triangle. Existing Astryx themes, components and pointer motion remain in use. Reduced motion disables movement.

The original timetable is the shared reference, including card spacing, date/day columns, timer colons, mobile stacking, theme switch and existing elective dropdown. Intentional additions are the ExamWhen? header wordmark, minimal branch navigation, a small dynamic official-date label and a 44px chevron beside Your Schedule. Animate preparation rows with a short grid/opacity transition; never delay state changes for animation.

Printing uses the existing A4 schedule layout, large branch-specific heading, no countdown, preparation gaps, live footer or today marker. Retain unselected-paper guidance so a printout cannot imply a registered course that was never chosen.

Verification uses focused Node tests, production build, Astryx doctor, direct-route/browser-history checks, keyboard disclosure/selector checks, a 375px phone layout and a print-stylesheet fixture. UI UX Pro Max accessibility guidance and Impeccable craft/critique references inform the review. No new runtime dependencies.
