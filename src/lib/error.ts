export interface ExtractedErrorInfo {
  message: string;
  code?: string;
  requestId?: string;
  details?: unknown;
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Extract structured error metadata from both the standardized API envelope
 * (`{ error: { code, message, requestId, details } }`) and legacy payloads
 * (`{ error: "..." }`, `{ message: "..." }`, `Error`, or plain strings).
 */
export function extractErrorInfo(
  payload: unknown,
  fallback = "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง",
): ExtractedErrorInfo {
  const direct = nonEmptyString(payload);
  if (direct) {
    return { message: direct };
  }

  if (payload instanceof Error) {
    const errRecord = payload as Error & {
      code?: unknown;
      requestId?: unknown;
      details?: unknown;
    };
    return {
      message: nonEmptyString(payload.message) ?? fallback,
      ...(nonEmptyString(errRecord.code)
        ? { code: nonEmptyString(errRecord.code) }
        : {}),
      ...(nonEmptyString(errRecord.requestId)
        ? { requestId: nonEmptyString(errRecord.requestId) }
        : {}),
      ...(errRecord.details !== undefined ? { details: errRecord.details } : {}),
    };
  }

  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;

    if (obj.error && typeof obj.error === "object") {
      const nested = obj.error as Record<string, unknown>;
      const message =
        nonEmptyString(nested.message) ??
        nonEmptyString(obj.message) ??
        fallback;
      const code = nonEmptyString(nested.code) ?? nonEmptyString(obj.code);
      const requestId =
        nonEmptyString(nested.requestId) ?? nonEmptyString(obj.requestId);
      return {
        message,
        ...(code ? { code } : {}),
        ...(requestId ? { requestId } : {}),
        ...(nested.details !== undefined ? { details: nested.details } : {}),
      };
    }

    const legacyError = nonEmptyString(obj.error);
    if (legacyError) {
      const code = nonEmptyString(obj.code);
      const requestId = nonEmptyString(obj.requestId);
      return {
        message: legacyError,
        ...(code ? { code } : {}),
        ...(requestId ? { requestId } : {}),
      };
    }

    const message = nonEmptyString(obj.message);
    if (message) {
      const code = nonEmptyString(obj.code);
      const requestId = nonEmptyString(obj.requestId);
      return {
        message,
        ...(code ? { code } : {}),
        ...(requestId ? { requestId } : {}),
      };
    }
  }

  return { message: fallback };
}

/** Extract a safe displayable error string from any error payload. */
export function extractErrorMessage(
  payload: unknown,
  fallback = "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง",
): string {
  return extractErrorInfo(payload, fallback).message;
}
