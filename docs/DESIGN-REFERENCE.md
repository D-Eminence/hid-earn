# Design inspection

Inspected `C:\Users\USER\Documents\ecommerce for afri` before application code was written. Enumerated the source tree, including admin, seller, shop and developer portals, shared UI, shell, guides, state modules, public assets, build configuration and documentation. Generated output, dependencies and the backup copy were excluded from source review. No reference files were modified or copied wholesale.

The reference uses React 19, TypeScript, Vite 6, Tailwind 4, Lucide, and a custom client router/state system. Key reviewed files were `src/index.css`, `src/components/shell/PortalShell.tsx`, `src/components/ui.tsx`, `src/portals/admin/Overview.tsx`, and `src/pages/LoginPage.tsx`.

Adapted patterns:

- Cool grey `#f5f7fa` canvas and white cards grouped inside subtle grey trays; fine `#eaecf0` borders.
- Desktop sidebar (reference: 272px, collapsible to 76px), compact icon navigation, blue active backgrounds, workspace label and account section. This app uses 256px at ordinary desktop widths and 272px on large screens; mobile uses a modal navigation drawer below 1024px.
- A 72px reference header, generous page gutters, compact overlines, and ordered sections: heading, overview cards, charts, operational actions, activity.
- Four-pixel spacing grid, approximately 20px card padding, 24–32px section gaps; 8–10px controls, 12–16px cards and 20px overlays.
- Restrained shadows, outlined secondary buttons, semantic status badges, responsive scrollable data tables and reusable forms.
- Reference breakpoints: `sm` 640px, `md` 768px, `lg` 1024px. The new app adds focused 420px and 1200px adjustments for form and content density.

Identity changes: Health ID `#1F4FD8` replaces the reference blue, locally bundled Inter replaces Figtree, and Forum is used on the login brand statement. No decorative imagery, gradients, demo accounts or synthetic chart baselines were carried over. Dashboard series use persisted facility and commission dates only.

The user-specified React Router, TanStack Query, Recharts and Supabase replace the reference's local routing and mock data systems. UI patterns were adapted rather than importing the unrelated commerce state model.
