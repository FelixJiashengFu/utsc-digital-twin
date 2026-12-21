import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "utsc-campus-live",
		compatibilityDate: "2026-12-16",
		entrypoint,
		workersDev: true,
		observability: { enabled: false },
		exports: { CampusRoom: exports.durableObject({ storage: "sqlite" }) },
		env: {
			HANDSHAKES: bindings.rateLimit({ namespace: "824912", simple: { limit: 45, period: 60 } }),
		},
	},
});
