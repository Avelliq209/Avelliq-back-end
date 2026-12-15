import { Injectable, type MessageEvent, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  filter,
  map,
  merge,
  type Observable,
  ReplaySubject,
  Subject,
  takeUntil,
  timer,
} from 'rxjs';

import type { EnvironmentVariables } from '../config/environment';
import type { MessageDto } from './dto/conversation.dto';

/** Keeps proxies from closing a quiet connection. */
const HEARTBEAT_MS = 25_000;
const MINUTE_MS = 60_000;

export type ConversationEvent =
  | { type: 'message'; contactId: string; message: MessageDto }
  /** `readerId` has read the conversation up to `readAt`. */
  | { type: 'read'; contactId: string; readerId: string; readAt: string };

interface Delivery {
  userId: string;
  event: ConversationEvent;
}

/**
 * Pushes conversation changes to connected browsers. Deliveries stay inside this process, so running
 * more than one API instance needs a shared broker behind `publish`.
 */
@Injectable()
export class ConversationEventsService implements OnModuleDestroy {
  private readonly deliveries = new Subject<Delivery>();
  /** Replayed, so a browser that reconnects while the API is stopping is let go at once. */
  private readonly shutdown = new ReplaySubject<void>(1);
  private readonly streamLifetimeMs: number;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.streamLifetimeMs =
      config.get('JWT_ACCESS_TTL_MINUTES', { infer: true }) * MINUTE_MS;
  }

  publish(userId: string, event: ConversationEvent): void {
    this.deliveries.next({ userId, event });
  }

  /**
   * Ends after an access token's lifetime. The browser then reconnects and is authenticated again,
   * so a signed-out session cannot keep listening.
   */
  stream(userId: string): Observable<MessageEvent> {
    const events = this.deliveries.pipe(
      filter((delivery) => delivery.userId === userId),
      map(({ event }): MessageEvent => ({ type: event.type, data: event })),
    );
    // The first beat is immediate: it flushes the headers, which is when the browser counts as connected.
    const heartbeats = timer(0, HEARTBEAT_MS).pipe(
      map((): MessageEvent => ({ type: 'heartbeat', data: {} })),
    );

    return merge(events, heartbeats).pipe(
      takeUntil(timer(this.streamLifetimeMs)),
      takeUntil(this.shutdown),
    );
  }

  /** Open streams would otherwise hold up a graceful shutdown. */
  onModuleDestroy(): void {
    this.shutdown.next();
  }
}
