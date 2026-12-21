import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

const base = "https://example.com";
const origin = "https://felixjiashengfu.github.io";
it("offers a status check without exposing room data", async () => {
	const res = await exports.default.fetch(base + "/health");
	expect(await res.json()).toEqual({ service: "utsc-campus-live", version: 1 });
});
it("rejects cross-site, malformed and non-websocket requests", async () => {
	const path = base + "/v1/rooms/campus";
	expect(
		(await exports.default.fetch(path, { headers: { Origin: "https://unrelated.invalid" } }))
			.status,
	).toBe(403);
	expect((await exports.default.fetch(path, { headers: { Origin: origin } })).status).toBe(426);
	expect((await exports.default.fetch(path + "?profile=ignored")).status).toBe(404);
	expect((await exports.default.fetch(path + "-2")).status).toBe(404);
});
it("joins a real room using a socket and returns only public fields", async () => {
	const res = await exports.default.fetch(base + "/v1/rooms/abc123abc123", {
		headers: { Origin: origin, Upgrade: "websocket" },
	});
	expect(res.status).toBe(101);
	const ws = res.webSocket;
	if (!ws) {
		throw new Error("Missing socket");
	}
	ws.accept();
	const first = new Promise<MessageEvent>((resolve) => {
		ws.addEventListener("message", resolve, { once: true });
	});
	ws.send(
		JSON.stringify({
			type: "join",
			name: "Visitor",
			color: "#58dcc7",
			avatar: "mei",
			testSecret: "omit",
		}),
	);
	const event = await first;
	expect(String(event.data)).toContain("welcome");
	expect(String(event.data)).not.toContain("omit");
	expect(String(event.data)).toContain('"stage"');
	const next = () =>
		new Promise<string>((resolve) => {
			ws.addEventListener("message", (e) => resolve(String(e.data)), { once: true });
		});
	const board = next();
	ws.send(JSON.stringify({ type: "tour", guide: "mei", destination: "core" }));
	expect(await board).toContain('"destination":"core"');
	const leave = next();
	ws.send(JSON.stringify({ type: "unboard" }));
	expect(await leave).toContain('"walks":[]');
	ws.close(1000);
});
