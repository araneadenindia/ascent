import { createApp } from "../server/index.mjs";

// Reuse the single Express app instance across warm serverless invocations.
// Note: On Vercel, DB defaults to /tmp/ascent_events.sqlite (ephemeral across cold starts).
// For permanent financial ledger durability, host server/index.mjs on a persistent Node server or attach Postgres/Firestore.
const { app } = createApp();

export default app;
