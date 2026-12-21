import { evictDurableObject, runInDurableObject } from "cloudflare:test";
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

// Await every observer before sending the next command. This also detects a
// missing broadcast without relying on sleeps or assumptions about latency.
function receive(ws: WebSocket) {
	return new Promise<unknown>((resolve) => {
		ws.addEventListener("message", (event) => resolve(JSON.parse(String(event.data))), {
			once: true,
		});
	});
}

async function exchange(ws: WebSocket, msg: object, ...others: Array<WebSocket>) {
	const replies = [ws, ...others].map(receive);
	ws.send(JSON.stringify(msg));
	const [reply, ...observed] = await Promise.all(replies);
	for (const event of observed) {
		expect(event).toEqual(reply);
	}
	return reply;
}

async function visit(room: string, name: string, ...others: Array<WebSocket>) {
	const res = await exports.default.fetch(base + "/v1/rooms/" + room, {
		headers: { Origin: origin, Upgrade: "websocket" },
	});
	expect(res.status).toBe(101);
	const ws = res.webSocket;
	if (!ws) {
		throw new Error("Missing socket");
	}
	ws.accept();
	const joins = others.map(receive);
	const welcome = await exchange(ws, {
		type: "join",
		name,
		avatar: "lina",
		color: "#58dcc7",
		major: "校".repeat(40),
	});
	expect(welcome).toMatchObject({ type: "welcome", self: { name } });
	for (const joined of await Promise.all(joins)) {
		expect(joined).toMatchObject({ type: "join", player: { name } });
	}
	return { ws, welcome };
}

const reserve = (kind: string, mate?: string) => ({ type: "festival", op: "join", kind, mate });

function activity(event: unknown) {
	if (!event || typeof event !== "object" || !("entry" in event)) {
		throw new Error("Missing festival activity");
	}
	return event.entry;
}

it("keeps bench companions and invitations in their room across hibernation and reconnects", async () => {
	const room = "b01db01db01d";
	const { ws: a } = await visit(room, "河畔");
	const { ws: b } = await visit(room, "松林", a);
	const seatA = { kind: "bench", mate: "mei", slot: 0, plus: 1 };
	const seatB = { kind: "bench", mate: "iris", slot: 2, plus: 3 };
	expect(await exchange(a, reserve("bench", "mei"), b)).toMatchObject({ entry: seatA });
	expect(await exchange(b, reserve("bench", "mei"))).toEqual({ type: "error", code: "busy" });
	expect(await exchange(b, reserve("bench", "iris"), a)).toMatchObject({ entry: seatB });
	expect(await exchange(a, { type: "festival", op: "invite" }, b)).toMatchObject({
		type: "festivalInvite",
		kind: "bench",
	});

	const other = await visit("beadbeadbead", "河畔");
	expect(other.welcome).toMatchObject({ players: [], activities: [] });
	expect(await exchange(other.ws, reserve("bench", "mei"))).toMatchObject({ entry: seatA });
	await evictDurableObject(exports.CampusRoom.getByName(room));
	const late = await visit(room, "小叶", a, b);
	expect(late.welcome).toMatchObject({
		activities: expect.arrayContaining([
			expect.objectContaining(seatA),
			expect.objectContaining(seatB),
		]),
	});
	expect(await exchange(late.ws, reserve("bench"))).toEqual({ type: "error", code: "occupied" });
	expect(await exchange(late.ws, { type: "tour", guide: "mei", destination: "core" })).toEqual({
		type: "error",
		code: "inActivity",
	});
	const departures = [receive(b), receive(late.ws)];
	a.close(1000);
	const [one, two] = await Promise.all(departures);
	expect(one).toEqual(two);
	expect(one).toMatchObject({ type: "leave" });
	const back = await visit(room, "河畔", b, late.ws);
	expect(back.welcome).toMatchObject({ activities: [seatB] });
	expect(await exchange(back.ws, reserve("bench", "mei"), b, late.ws)).toMatchObject({
		entry: seatA,
	});
	const leave = { type: "festival", op: "leave", manual: true };
	expect(await exchange(back.ws, leave, b, late.ws)).toMatchObject({ entry: null });
	expect(await exchange(late.ws, reserve("bench", "mei"), b, back.ws)).toMatchObject({
		entry: seatA,
	});
	for (const socket of [other.ws, back.ws, b, late.ws]) {
		socket.close(1000);
	}
});

it("restores queued coffee orders and the shared photo countdown", async () => {
	const room = "c0ffeec0ffee";
	const { ws: a } = await visit(room, "Alicia");
	const { ws: b } = await visit(room, "Bo", a);
	const order = { ...reserve("coffee", "nora"), flavour: "maple" };
	const first = await exchange(a, order, b);
	const second = await exchange(b, { ...reserve("coffee"), flavour: "ice" }, a);
	expect(first).toMatchObject({
		entry: {
			mate: "nora",
			flavour: "maple",
			pickup: expect.any(Number),
			second: expect.any(Number),
		},
	});
	expect(second).toMatchObject({
		entry: { slot: 2, flavour: "ice" },
	});
	await evictDurableObject(exports.CampusRoom.getByName(room));
	const c = await visit(room, "Chen", a, b);
	expect(c.welcome).toMatchObject({
		activities: expect.arrayContaining([activity(first), activity(second)]),
	});
	await exchange(a, reserve("photo", "nora"), b, c.ws);
	await exchange(b, reserve("photo"), a, c.ws);
	const photo = await exchange(a, { type: "festival", op: "shutter" }, b, c.ws);
	expect(photo).toMatchObject({ type: "festival", entry: { shot: expect.any(Number) } });
	await evictDurableObject(exports.CampusRoom.getByName(room));
	const d = await visit(room, "Diego", a, b, c.ws);
	expect(d.welcome).toMatchObject({
		activities: expect.arrayContaining([activity(photo)]),
	});
	expect(await exchange(b, { type: "festival", op: "shutter" })).toEqual({
		type: "error",
		code: "rate",
	});
	for (const socket of [a, b, c.ws, d.ws]) {
		socket.close(1000);
	}
});

it("keeps a full race in socket attachments and resumes all twenty visitors", async () => {
	const room = "acad00000020";
	const visitors: Array<WebSocket> = [];
	for (let i = 0; i < 20; i++) {
		const { ws } = await visit(room, "校友" + i);
		visitors.push(ws);
		const mate = i === 0 ? "mei" : i === 1 ? "eli" : undefined;
		expect(await exchange(ws, reserve("run", mate))).toMatchObject({
			entry: { kind: "run", slot: i < 2 ? 2 * i : i + 2 },
		});
	}
	const stub = exports.CampusRoom.getByName(room);
	await evictDurableObject(stub);
	const sizes = await runInDurableObject(stub, (_instance, state) =>
		state.getWebSockets().map((ws) => {
			const data: unknown = ws.deserializeAttachment();
			return new TextEncoder().encode(JSON.stringify(data)).byteLength;
		}),
	);
	expect(sizes).toHaveLength(20);
	expect(Math.max(...sizes)).toBeLessThan(2048);
	const last = visitors[19];
	expect(await exchange(last, reserve("run"))).toEqual({ type: "error", code: "already" });
	const chat = { type: "chat", text: "我们在终点见！" };
	expect(await exchange(last, chat, ...visitors.slice(0, 19))).toMatchObject(chat);
	for (const ws of visitors) {
		ws.close(1000);
	}
});
