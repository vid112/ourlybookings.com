import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { PrismaService } from "../../prisma/prisma.service";

type Ticket = { audience: string; origin: string; expires: number };

@Injectable()
export class NotificationsService {
  private readonly tickets = new Map<string, Ticket>();

  private readonly subscribers = new Map<string, Set<() => void>>();

  publish(audience: string) {
    for (const refresh of this.subscribers.get(audience) ?? []) refresh();
  }

  constructor(private readonly prisma: PrismaService) {}

  issue(audience: string, origin: string) {
    const now = Date.now();
    for (const [key, ticket] of this.tickets) {
      if (ticket.expires <= now) this.tickets.delete(key);
    }
    if (this.tickets.size >= 1000) throw new ServiceUnavailableException("Try again shortly");
    const ticket = randomUUID();
    this.tickets.set(ticket, { audience, origin, expires: now + 30_000 });
    return { ticket };
  }

  attach(server: Server) {
    const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
    server.on("upgrade", (request, socket, head) => {
      socket.on("error", () => socket.destroy());
      const path = request.url?.split("?")[0];
      const [protocol, token] = (request.headers["sec-websocket-protocol"] ?? "").split(",").map((value) => value.trim());
      const ticket = this.tickets.get(token);
      if (path !== "/api/v1/notifications/live" || protocol !== "notifications"
        || !ticket || ticket.expires <= Date.now() || ticket.origin !== request.headers.origin) {
        socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
        return;
      }
      this.tickets.delete(token);
      sockets.handleUpgrade(request, socket, head, (client) => this.stream(client, ticket.audience));
    });
  }

  private stream(client: WebSocket, audience: string) {
    let lastPayload: string | undefined;
    let loading = false;
    let dirty = false;
    const refresh = async () => {
      if (client.readyState !== WebSocket.OPEN) return;
      if (loading) {
        dirty = true;
        return;
      }
      loading = true;
      dirty = false;
      try {
        const notifications = await this.prisma.notification.findMany({
          where: { audience },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
          select: { id: true, title: true, message: true, href: true, createdAt: true },
        });
        const payload = JSON.stringify(notifications);
        if (payload !== lastPayload && client.readyState === WebSocket.OPEN) {
          lastPayload = payload;
          client.send(payload);
        }
      } catch {
        client.close(1011, "Notifications unavailable");
      } finally {
        loading = false;
        if (dirty) void refresh();
      }
    };
    const listeners = this.subscribers.get(audience) ?? new Set<() => void>();
    listeners.add(refresh);
    this.subscribers.set(audience, listeners);
    const interval = setInterval(() => void refresh(), 4000);
    const expiry = setTimeout(() => client.terminate(), 5 * 60_000);
    client.on("message", () => client.close(1008, "Receive only"));
    client.on("error", () => client.terminate());
    client.once("close", () => {
      clearInterval(interval);
      clearTimeout(expiry);
      listeners.delete(refresh);
      if (!listeners.size) this.subscribers.delete(audience);
    });
    void refresh();
  }
}
