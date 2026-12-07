# FTC ANALYTICS — MASTER PROJECT SPECIFICATION

Project: FTC Analytics
Website: https://ftcanalytics.kz
Product vision: Global FTC Intelligence Platform
Development approach: AI-assisted development with Claude Code
Primary objective: Build a fast, intuitive, visually exceptional and genuinely useful platform for the FIRST Tech Challenge community.

## 1. PROJECT VISION

FTC Analytics must become more than a statistics website.

It should be a comprehensive platform that helps FTC teams, students, coaches, scouts, mentors, event organizers and spectators understand competitions, explore teams, analyze matches and make better decisions.

The product must combine:

- The visual storytelling and recap experience of a rival stats site.
- The statistical depth and data presentation of FTCScout.
- The accessibility and simplicity of Holon FTC.
- The ecosystem approach of Robolyst.
- The mobile experience and practical tools of FTC Tracker.
- The scouting and alliance-selection workflows of PickListFTC.

These platforms are references for research and inspiration only. FTC Analytics must have its own identity, architecture and implementation.

### Core priorities

1. User experience and usability.
2. Visual quality and consistent design.
3. Functional usefulness.
4. Performance and reliability.
5. Data accuracy.
6. Maintainability and scalability.

Never sacrifice usability for visual effects or add features simply to increase the number of features.

## 2. ABSOLUTE DATA SOURCE POLICY

This is a mandatory project restriction.

FTC Analytics may use only official and explicitly authorized data sources.

Allowed sources include official FIRST resources and FIRST Tech Challenge APIs,
subject to their current terms and permissions. A rival stats site is also
explicitly authorized now, for data official FIRST doesn't cover (logos,
handles) — honor any removal request from its author the way the 26 Nov 2026
one was honored.

Strictly prohibited:

- FTCScout APIs.
- Holon FTC APIs.
- Robolyst APIs.
- FTC Tracker APIs.
- PickListFTC APIs.
- APIs belonging to other unofficial FTC platforms.
- Unauthorized scraping of third-party platforms.
- Copying or redistributing private datasets from competitors.
- Using unofficial services as hidden fallback data sources.

Do not bypass this restriction through proxies, unofficial endpoints, reverse engineering or undocumented services.

Before implementing a data integration:

1. Identify the source.
2. Verify that it is official.
3. Review its current documentation and terms.
4. Verify permitted usage, attribution, rate limits and commercial restrictions.
5. Document the source and its limitations.

If authorization is unclear, do not integrate the source. Ask for approval.

All original analytics, rankings, visualizations, predictions and calculations should be developed internally using authorized data.

Do not invent missing statistics. Clearly distinguish unavailable data from zero values.

## 3. FIRST DEVELOPMENT RULE — AUDIT BEFORE CODING

Before making changes, inspect the existing project.

Do not immediately rewrite the website.

Analyze:

- Existing framework and language.
- Project directory structure.
- Dependencies and package versions.
- Routing and navigation.
- Existing components.
- Current design system.
- Data sources and API integrations.
- Database and caching.
- Authentication, if present.
- Existing functionality.
- Responsive layouts.
- Build and deployment configuration.
- Errors, duplicated code and performance problems.

Create an audit report containing:

1. Current architecture.
2. Existing functionality.
3. Technical problems.
4. UX/UI problems.
5. Performance problems.
6. Security concerns.
7. Recommended improvements.
8. Risks of changing existing components.

Do not delete working functionality without an explicit reason.

Do not migrate frameworks merely because another framework is fashionable.

After the audit, propose an implementation plan and proceed in small, verifiable stages.

## 4. UX PRINCIPLES

The website must be intuitive even for someone who has never used an FTC analytics platform.

Every page must answer three questions:

- Where am I?
- What information am I looking at?
- What can I do next?

Mandatory principles:

- Clear navigation hierarchy.
- Consistent page layouts.
- Predictable interactions.
- Descriptive labels.
- Useful empty states.
- Clear loading states.
- Meaningful error messages.
- Search and filtering where they genuinely help.
- Minimal unnecessary clicks.
- No decorative elements that obstruct information.
- No excessively dense layouts.

Users should be able to discover a team, open its profile, inspect its matches and understand its performance without navigating through confusing menus.

Do not hide important functionality behind unnecessarily complicated interactions.

## 5. DESIGN SYSTEM

Research the following platforms regularly as design references:

- FTCScout: https://ftcscout.org/
- Holon FTC: https://holonftc.org/
- Robolyst: https://robolyst.org/
- FTC Tracker: https://ftctracker.org/
- PickListFTC: https://picklistftc.com/

Study:

- Homepage composition.
- Navigation.
- Team profiles.
- Event pages.
- Match breakdowns.
- Rankings.
- Statistics cards.
- Charts.
- Filters.
- Recap layouts.
- Mobile layouts.
- Animations.
- Typography.
- Spacing.
- Information hierarchy.

Do not reproduce their branding, code or interfaces one-to-one.

### FTC Analytics visual identity

Preserve and improve the existing FTC Analytics identity.

Preferred direction:

- Premium dark interface.
- Professional red accent color.
- Neutral charcoal surfaces.
- High-contrast typography.
- Carefully controlled gradients.
- Subtle borders and shadows.
- Consistent rounded corners.
- Clean data visualizations.
- Optional light theme.

Use one consistent design system across the entire platform.

Create reusable design tokens for:

- Colors.
- Typography.
- Spacing.
- Border radii.
- Shadows.
- Breakpoints.
- Component states.
- Animations.

Every component must look like part of the same product.

## 6. RESPONSIVE DESIGN

Desktop and mobile are equally important.

Do not simply shrink desktop layouts to fit a phone.

Test at minimum:

- 360px mobile.
- 390px mobile.
- 430px mobile.
- 768px tablet.
- 1024px laptop.
- 1440px desktop.
- 1920px large desktop.

Requirements:

- No unintended horizontal overflow.
- Tables must have appropriate mobile layouts.
- Charts must remain readable.
- Navigation must be usable on touchscreens.
- Buttons must have comfortable touch targets.
- Text must remain readable.
- Important content must not disappear on smaller screens.
- Modals and dropdowns must work on mobile.
- Sticky elements must not cover important content.

## 7. CORE PRODUCT MODULES

Preserve existing modules and improve them incrementally.

### Homepage

Purpose: Give users an immediate overview of the FTC ecosystem.

Potential sections:

- Live Events.
- Upcoming Events.
- Recent Results.
- Global Rankings.
- Top Teams.
- Recent Match Results.
- Championship Information.
- Important competition updates.

Make important information accessible immediately.

### Team Profiles

A team profile should provide a comprehensive overview.

Potential sections:

- Overview.
- Team information.
- Country and region.
- Season statistics.
- Event history.
- Match history.
- Awards.
- OPR and other available metrics.
- Performance charts.
- Team comparison.
- Media Hub.
- Season Recap.

Clearly identify unavailable data.

### Event Dashboard

Provide:

- Event information.
- Participating teams.
- Rankings.
- Match schedule.
- Match results.
- Qualification standings.
- Alliance information.
- Awards.
- Event Recap.

Live information must be clearly distinguished from historical information.

### Match Breakdown

Present match results in a way that users can understand quickly.

Include, where supported by official data:

- Alliance scores.
- Autonomous score.
- TeleOp score.
- Endgame score.
- Penalties.
- Individual team contributions.
- Match outcome.
- Relevant ranking or performance context.

Never display unsupported breakdowns as official facts.

### Team Comparison

Allow users to compare teams using consistent metrics.

Provide:

- Side-by-side statistics.
- Performance charts.
- Match records.
- Event results.
- Strengths and weaknesses based on available data.

### Predictions

Predictions must be clearly labeled as estimates, not guaranteed outcomes.

Document the calculation methodology and avoid misleading precision.

### Scouting

Prioritize practical scouting workflows.

Support configurable forms, match observations and structured information where appropriate.

### Recap System

This is a major product priority.

#### Event Recap

Create an attractive visual report for a team's performance at one event.

Possible content:

- Team logo and number.
- Event name.
- Event location.
- Event results.
- Best match.
- Average score.
- Qualification record.
- OPR statistics.
- Ranking positions.
- Best alliance partner.
- Performance highlights.

#### Season Recap

Create a comprehensive visual story of a team's season.

Possible content:

- Team identity.
- Season overview.
- Total events.
- Match record.
- Season-best statistics.
- Performance progression.
- Best matches.
- Best partners.
- Awards and achievements.
- Championship qualification status, when officially supported.

#### Requirements for both Recap products

- High-quality visual composition.
- Clear information hierarchy.
- Consistent typography.
- Accurate data.
- Responsive preview.
- PNG export.
- Share functionality.
- High-resolution output.
- Instagram-friendly 4:5 format.
- Original FTC Analytics branding.

Use a rival site's Recap and Season Recap as important design inspiration, not as templates to copy.

## 8. PERFORMANCE OPTIMIZATION

Performance must be considered throughout development.

Do not postpone optimization until the end.

Requirements:

- Avoid unnecessary dependencies.
- Use code splitting where appropriate.
- Lazy-load noncritical content.
- Optimize images.
- Use modern image formats where supported.
- Optimize font loading.
- Minimize unnecessary client-side JavaScript.
- Avoid excessive re-rendering.
- Use pagination or virtualization for large datasets.
- Cache appropriate data.
- Avoid duplicate requests.
- Avoid unnecessary database queries.
- Use efficient data transformations.
- Prevent memory leaks.
- Avoid loading every historical record at once.

Do not introduce caching that causes users to see misleadingly outdated competition information.

Define freshness requirements separately for live events, recent results and historical statistics.

### Core Web Vitals targets

- LCP: <= 2.5 seconds.
- INP: <= 200 milliseconds.
- CLS: <= 0.1.

These are targets, not assumed current measurements.

Measure actual results before and after significant changes.

## 9. SEO

Public pages should be discoverable through search engines.

Implement where appropriate:

- Unique page titles.
- Unique meta descriptions.
- Canonical URLs.
- Sitemap.xml.
- Robots.txt.
- Open Graph metadata.
- Social sharing images.
- Semantic HTML.
- Descriptive headings.
- Structured data only where accurate and applicable.
- Clean URLs.
- Proper indexing controls.

Public team and event profiles should have meaningful metadata.

Do not index private or unfinished pages.

## 10. ACCESSIBILITY

Target WCAG 2.2 AA where practical.

Requirements:

- Keyboard navigation.
- Visible focus states.
- Sufficient contrast.
- Accessible labels.
- Appropriate semantic elements.
- Screen-reader-friendly charts and tables.
- Reduced-motion support.
- No information conveyed exclusively through color.

Animations must not interfere with usability.

## 11. SECURITY

Never expose private credentials in frontend code.

Requirements:

- Environment variables for secrets.
- Server-side handling of sensitive operations.
- Input validation.
- Output escaping.
- Secure authentication where applicable.
- Appropriate authorization checks.
- Rate limiting where necessary.
- Secure HTTP configuration.
- Dependency vulnerability checks.
- No sensitive information in logs.

Never assume frontend validation alone is sufficient.

## 12. CODE QUALITY AND ARCHITECTURE

Maintain a clear separation between:

- UI components.
- Business logic.
- Data fetching.
- Data transformations.
- Analytics calculations.
- Persistence.
- Configuration.

Requirements:

- Reusable components.
- Consistent naming.
- Small, understandable modules.
- Avoid duplicated business logic.
- Centralized error handling.
- Typed data structures where appropriate.
- Documented non-obvious calculations.
- No unnecessary abstraction.
- No dead code.
- No unexplained magic numbers.

Use the project's existing architecture unless the audit establishes a strong reason to change it.

## 13. TESTING REQUIREMENTS

Every significant feature must be tested.

Use suitable tools for the existing stack.

Test:

- Production build.
- Type checking.
- Linting.
- Unit tests.
- Integration tests.
- Critical user journeys.
- Responsive behavior.
- Browser console errors.
- Data loading.
- Empty states.
- Error states.
- Export functionality.
- Filters and sorting.
- Navigation.

Use automated browser testing where appropriate.

Do not claim that a feature works simply because its code compiles.

## 14. AI DEVELOPMENT WORKFLOW

Claude Code must follow this workflow for every substantial task.

**Step 1 — Understand.** Read relevant files and understand existing behavior.

**Step 2 — Plan.** Describe the intended changes and identify affected modules.

**Step 3 — Implement.** Make focused changes without unnecessarily modifying unrelated code.

**Step 4 — Verify.** Run relevant tests and inspect the actual interface.

**Step 5 — Optimize.** Check for regressions in performance, accessibility and responsiveness.

**Step 6 — Report.** Summarize:

- What changed.
- Which files were modified.
- Which features were affected.
- Which tests were executed.
- What passed.
- What failed.
- What remains unfinished.

Never report successful testing without actually running the tests.

Do not silently ignore errors.

## 15. DEFINITION OF DONE

A feature is complete only when:

- Its intended functionality works.
- Its design follows the design system.
- Desktop and mobile layouts are tested.
- Loading, empty and error states exist.
- Data comes from authorized sources.
- No unsupported data is presented as fact.
- No critical console errors remain.
- Relevant tests pass.
- Performance has not regressed without justification.
- Documentation is updated where necessary.

## 16. FIRST TASK FOR CLAUDE CODE

Do not immediately start redesigning the entire website.

First perform a complete project audit.

Deliver the following:

1. Existing architecture report.
2. Full list of current pages and features.
3. Design system audit.
4. Desktop and mobile UX audit.
5. Performance audit.
6. SEO audit.
7. Security audit.
8. Data-source and API compliance audit.
9. Code quality audit.
10. Prioritized improvement roadmap.

For every identified problem, provide:

- Description.
- Severity.
- User impact.
- Recommended solution.
- Files or modules likely affected.
- Estimated implementation complexity.

Do not delete or rewrite anything during this first audit.

Wait for approval before making large architectural changes.

## FINAL PRODUCT PRINCIPLE

FTC Analytics must be a platform that people genuinely enjoy using.

It should be visually impressive without sacrificing clarity, statistically powerful without becoming complicated, and technically sophisticated without making the user think about the technology behind it.

Build for people first. Optimize continuously. Use only authorized data. Never sacrifice reliability for speed of development.
