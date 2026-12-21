import { DurableObject } from "cloudflare:workers";
import { createRoom } from "../../src/live-protocol.js";

const site = "https://felixjiashengfu.github.io";
const loopback = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?$/;
const route = /^\/v1\/rooms\/(campus|[a-f0-9]{12})$/;
const helloWindow = 15_000;
type Attachment = {
	session: NonNullable<ReturnType<ReturnType<typeof createRoom>["snapshot"]>>;
	deadline: number;
};

// The protocol revalidates individual fields on restore.
function isAttachment(value: unknown): value is Attachment {
	return (
		typeof value === "object" &&
		value !== null &&
		"deadline" in value &&
		typeof value.deadline === "number" &&
		Number.isFinite(value.deadline) &&
		"session" in value &&
		typeof value.session === "object" &&
		value.session !== null &&
		"player" in value.session &&
		"until" in value.session
	);
}

function attachment(ws: WebSocket): Attachment | null {
	const value: unknown = ws.deserializeAttachment();
	return isAttachment(value) ? value : null;
}

export default {
	async fetch(req, env, ctx) {
		const url = new URL(req.url);
		if (req.method === "GET" && url.pathname === "/health") {
			return Response.json(
				{ service: "utsc-campus-live", version: 1 },
				{
					headers: { "Cache-Control": "no-store" },
				},
			);
		}
		const name = route.exec(url.pathname)?.[1];
		if (!name || url.search) {
			return new Response(null, { status: 404 });
		}
		const source = req.headers.get("Origin") || "";
		if (source !== site && !loopback.test(source)) {
			return new Response(null, { status: 403 });
		}
		if (req.method !== "GET" || req.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
			return new Response(null, { status: 426 });
		}
		const check = await env.HANDSHAKES.limit({
			key: req.headers.get("CF-Connecting-IP") || "local",
		});
		if (!check.success) {
			return new Response(null, { status: 429 });
		}
		return ctx.exports.CampusRoom.getByName(name).fetch(req);
	},
} satisfies ExportedHandler<Env>;

// The only session state is a small attachment on each connected socket.
// It survives hibernation, but there is no stored profile or message archive.
export class CampusRoom extends DurableObject<Env> {
	private readonly room = createRoom();
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		ctx.setWebSocketAutoResponse(
			new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'),
		);
		for (const ws of ctx.getWebSockets()) {
			const saved = attachment(ws);
			if (!saved || !this.room.restore(ws, saved.session)) {
				ws.close(4000, "expired");
			}
		}
	}

	override async fetch(): Promise<Response> {
		const pair = new WebSocketPair();
		const server = pair[1];
		this.ctx.acceptWebSocket(server);
		if (this.room.connect(server)) {
			const deadline = Date.now() + helloWindow;
			server.serializeAttachment({ session: this.room.snapshot(server), deadline });
			if ((await this.ctx.storage.getAlarm()) === null) {
				await this.ctx.storage.setAlarm(deadline);
			}
		}
		return new Response(null, { status: 101, webSocket: pair[0] });
	}

	// Only a change to the shared walk or greeting needs a new snapshot on
	// every connected socket. Ordinary movement updates just its sender.
	private saveRoom() {
		for (const peer of this.ctx.getWebSockets()) {
			const saved = attachment(peer);
			const session = this.room.snapshot(peer);
			if (saved && session) {
				peer.serializeAttachment({ session, deadline: saved.deadline });
			}
		}
	}

	override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
		const saved = attachment(ws);
		if (!saved) {
			return;
		}
		const revision = this.room.revision;
		this.room.message(ws, message);
		if (revision !== this.room.revision) {
			this.saveRoom();
			return;
		}
		const session = this.room.snapshot(ws);
		ws.serializeAttachment(session ? { session, deadline: saved.deadline } : null);
	}

	override webSocketClose(ws: WebSocket) {
		const revision = this.room.revision;
		this.room.disconnect(ws);
		if (revision !== this.room.revision) {
			this.saveRoom();
		}
	}

	override webSocketError(ws: WebSocket) {
		this.webSocketClose(ws);
		ws.close(1011, "socket");
	}

	override async alarm() {
		let next = Infinity;
		for (const ws of this.ctx.getWebSockets()) {
			const saved = attachment(ws);
			if (!saved || saved.session?.player) {
				continue;
			}
			if (saved.deadline <= Date.now()) {
				this.room.disconnect(ws);
				ws.close(4000, "timeout");
			} else {
				next = Math.min(next, saved.deadline);
			}
		}
		if (Number.isFinite(next)) {
			await this.ctx.storage.setAlarm(next);
		}
	}
}
