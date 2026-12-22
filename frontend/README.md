# ImpactLens frontend

React + TypeScript + Vite. Custom CSS design system (powder blue and butter yellow).

```bash
cd frontend
npm.cmd ci
npm.cmd run dev      # http://localhost:5173, proxies /api to http://localhost:8000
npm.cmd run build    # type-check + production build
```

Start the backend first (`uvicorn app.main:app --reload` in `backend/`).

The landing page can load the fictional sample via `/api/sample` then `/api/analyze`, or open the upload flow for a CSV. Types in `src/types.ts` mirror the backend response.
