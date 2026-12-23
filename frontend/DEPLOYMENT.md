# NoteAdda on Vercel

The NoteAdda project tracks the main branch of arpandutta05/NoteAdda.
Keep Root Directory set to `frontend` and the framework preset set to Vite.
The repository root has a separate package manifest for local tooling.
Only the frontend package installs Vite and includes the hosted API and routing rules.

After a push, check that the production deployment is Ready for the pushed commit
and that https://noteadda.vercel.app/api/health returns `{"ready":true}`.
See the repository README for production environment variables.
