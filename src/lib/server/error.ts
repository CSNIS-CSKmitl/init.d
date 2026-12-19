import { randomUUID } from "node:crypto";
import { isHttpError, json, type RequestEvent } from "@sveltejs/kit";
import type { HandleServerError } from "@sveltejs/kit/hooks";

export const SERVICE_NAME = "init.d";

export interface AppErrorOptions {
  status?: number;
  details?: unknown;
  cause?: unknown;
  expose?: boolean;
}

/** Application error carrying an HTTP status, stable error code, and safe public exposure flag. */
export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;
  public readonly expose: boolean;

  constructor(
    code: string,
    message: string,
    statusOrOptions: number | AppErrorOptions = 500,
  ) {
    const opts: AppErrorOptions =
      typeof statusOrOptions === "number"
        ? { status: statusOrOptions }
        : statusOrOptions;
    const status = opts.status ?? 500;
    super(message, opts.cause !== undefined ? { cause: opts.cause } : undefined);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = opts.details;
    this.expose = opts.expose ?? status < 500;
  }
}

/** Generate a unique per-request correlation ID. */
export function generateRequestId(): string {
  return `req_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export interface ErrorLogMeta {
  service?: string;
  requestId?: string;
  code?: string;
  status?: number;
  path?: string;
  method?: string;
  userId?: string;
  [key: string]: unknown;
}

function serializeError(error: unknown): unknown {
  if (error instanceof Error) {
    const serialized: Record<string, unknown> = {
      name: error.name,
      message: error.message,
    };
    if (error instanceof AppError) {
      serialized.code = error.code;
      serialized.status = error.status;
    }
    if (error.stack) {
      serialized.stack = error.stack;
    }
    if (error.cause !== undefined) {
      serialized.cause = serializeError(error.cause);
    }
    return serialized;
  }
  return error;
}

/** Write a structured, secret-free server error log entry. */
export function logError(
  context: string,
  error: unknown,
  meta: ErrorLogMeta = {},
): void {
  const { service = SERVICE_NAME, requestId, code, status, path, method, userId, ...extra } = meta;
  console.error(`[${service}] ${context}`, {
    ...(requestId ? { requestId } : {}),
    ...(code ? { code } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(method ? { method } : {}),
    ...(path ? { path } : {}),
    ...(userId ? { userId } : {}),
    ...extra,
    error: serializeError(error),
  });
}

export function defaultErrorCode(status: number): string {
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 422:
      return "UNPROCESSABLE_ENTITY";
    case 429:
      return "RATE_LIMITED";
    case 502:
      return "BAD_GATEWAY";
    case 503:
      return "SERVICE_UNAVAILABLE";
    case 504:
      return "GATEWAY_TIMEOUT";
    default:
      return status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR";
  }
}

type EventLike = Pick<RequestEvent, "locals" | "url" | "request">;

export interface JsonErrorOptions {
  status?: number;
  code?: string;
  message: string;
  requestId?: string;
  event?: EventLike;
  details?: unknown;
  headers?: HeadersInit;
  error?: unknown;
  logContext?: string;
}

/** Build a standardized JSON error Response with `x-request-id`. */
export function jsonErrorResponse(options: JsonErrorOptions): Response;
export function jsonErrorResponse(
  event: EventLike,
  options: Omit<JsonErrorOptions, "event">,
): Response;
export function jsonErrorResponse(
  eventOrOptions: EventLike | JsonErrorOptions,
  maybeOptions?: Omit<JsonErrorOptions, "event">,
): Response {
  const options: JsonErrorOptions =
    maybeOptions !== undefined
      ? { ...maybeOptions, event: eventOrOptions as EventLike }
      : (eventOrOptions as JsonErrorOptions);

  const event = options.event;
  const status =
    options.status ??
    (options.error instanceof AppError ? options.error.status : 500);
  const code =
    options.code ??
    (options.error instanceof AppError
      ? options.error.code
      : defaultErrorCode(status));
  const requestId =
    options.requestId || event?.locals?.requestId || generateRequestId();
  if (event?.locals && !event.locals.requestId) {
    event.locals.requestId = requestId;
  }

  const details =
    options.details !== undefined
      ? options.details
      : options.error instanceof AppError
        ? options.error.details
        : undefined;

  if (options.error !== undefined) {
    logError(options.logContext ?? "API request failed", options.error, {
      service: SERVICE_NAME,
      requestId,
      code,
      status,
      method: event?.request?.method,
      path: event?.url?.pathname,
      userId: event?.locals?.user?.id,
    });
  }

  const headers = new Headers(options.headers);
  headers.set("x-request-id", requestId);

  return json(
    {
      error: {
        code,
        message: options.message,
        requestId,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status, headers },
  );
}

/** Create a SvelteKit `handleError` hook that logs safely and returns `App.Error`. */
export function createHandleError(
  serviceName = SERVICE_NAME,
): HandleServerError {
  return ({ error, event, kind }) => {
    const requestId = event.locals.requestId || generateRequestId();
    event.locals.requestId = requestId;

    const status =
      error instanceof AppError
        ? error.status
        : isHttpError(error)
          ? error.status
          : kind === "framework" || kind === "validation"
            ? error.status
            : typeof (error as { status?: unknown })?.status === "number"
              ? Number((error as { status: number }).status)
              : 500;
    const message =
      kind === "framework" || kind === "validation" || kind === "app"
        ? error.message
        : error instanceof Error
          ? error.message
          : "";

    let code = defaultErrorCode(status);
    let userMessage =
      status === 404
        ? "The requested page or resource was not found."
        : "An unexpected error occurred. Please try again later.";

    if (error instanceof AppError) {
      code = error.code;
      if (error.expose) {
        userMessage = error.message;
      }
      if (status >= 500 || !error.expose) {
        logError("Unhandled application error", error, {
          service: serviceName,
          requestId,
          code,
          status,
          method: event.request.method,
          path: event.url.pathname,
          userId: event.locals.user?.id,
        });
      }
    } else if (status >= 500) {
      logError("Unhandled server error", error, {
        service: serviceName,
        requestId,
        code,
        status,
        method: event.request.method,
        path: event.url.pathname,
        userId: event.locals.user?.id,
      });
    } else if (status !== 404) {
      console.warn(`[${serviceName}] Request error`, {
        requestId,
        code,
        status,
        method: event.request.method,
        path: event.url.pathname,
        message,
      });
    }

    return {
      message: userMessage,
      code,
      requestId,
    };
  };
}
