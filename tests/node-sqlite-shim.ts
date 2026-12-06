// Vite/Vitest can strip the `node:` prefix for very new builtins and fail to
// resolve `sqlite`. Loading it through createRequire keeps native resolution.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const sqlite = require("node:sqlite") as typeof import("node:sqlite");

export const DatabaseSync = sqlite.DatabaseSync;
export type DatabaseSync = InstanceType<typeof sqlite.DatabaseSync>;
