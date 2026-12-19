import { toast } from "#lib/toast";
import { extractErrorMessage } from "#lib/error";

export const NETWORK_PRESETS = [
  { bridge: "vmbr1", vlanTag: "15", label: "สำหรับคนขอใช้ VM/CT" },
  { bridge: "vmbr0", vlanTag: "1107", label: "10.107.0.0/20 (ของอาคาร)" },
  { bridge: "vmbr0", vlanTag: "1407", label: "10.107.16.0/24 (ภาควิชา ComSci)" },
] as const;

export function enhanceWithToast(
  successMessage: string | (() => string),
  errorFallback: string,
) {
  return () => {
    return async ({
      result,
      update,
    }: {
      result: { type: string; data?: Record<string, unknown> };
      update: () => Promise<void>;
    }) => {
      if (result.type === "success") {
        toast.success(
          typeof successMessage === "function"
            ? successMessage()
            : successMessage,
        );
      } else if (result.type === "failure") {
        toast.error(extractErrorMessage(result.data, errorFallback));
      } else if (result.type === "error") {
        toast.error(errorFallback);
      }
      await update();
    };
  };
}
