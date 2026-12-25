# MuleGuard UI/UX Audit and Incremental Redesign Plan

## Current frontend audit

- **Shell:** `src/components/Layout.tsx` contains the grouped sidebar, mobile slide-in behavior, title bar, and app content outlet. It has no global search, notifications, breadcrumbs, collapse control, or theme preference.
- **Routes:** `/`, `/transactions`, `/network`, `/risk`, `/investigation`, `/models`, `/reports`, and `/login` are already in `src/App.tsx`. All existing routes will remain accessible.
- **Authentication/state:** `src/context/AuthContext.tsx` owns the JWT-backed session and profile. Page data and filters are local React state. `src/services/api.ts` owns the Axios client and bearer token interceptor.
- **Visualization:** Recharts is used by the dashboard/model pages; Cytoscape.js drives the network canvas. Framer Motion animates route transitions.
- **Reusable UI:** `StatCard.tsx` and `StateViews.tsx` provide metric, loading, error, empty, and risk-category patterns.
- **Responsive behavior:** Existing pages use Tailwind responsive grids and the shell has a mobile sidebar. Dense data tables and graph controls need clearer small-screen layouts.
- **Data contract note:** The investigation screen expects a dossier object (account, score, summaries, timeline, counterparties). The API originally returned only the narrative from `/accounts/{id}/explain`; that response now includes the fields already consumed by the page while retaining the original narrative fields.
- **Test tooling:** `frontend/package.json` has a production `build` script but no frontend test script. TypeScript/Vite build is the available frontend regression gate.

## Implementation sequence

1. Establish shared design tokens and polish the application shell with collapse/mobile navigation, breadcrumbs, global account search, a real notification drawer, profile actions, and a persisted light/dark switch.
2. Refine the dashboard around only returned API metrics, recent activity, risk distribution, and a prioritized account queue.
3. Improve graph controls and detail presentation without replacing Cytoscape or changing graph APIs.
4. Tighten risk, model, investigation, and report screens around current API data; make unavailable metrics explicit rather than filling gaps with estimates.
5. Add scenario and case workspaces only where the current API can support real actions; preserve the existing investigation and report routes.
6. Run the frontend production build and backend API regression tests, then verify routes/API responses locally. No production deployment is part of this redesign.
