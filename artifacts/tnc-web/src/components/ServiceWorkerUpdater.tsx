import { useEffect, useRef } from "react";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";

export default function ServiceWorkerUpdater() {
  const shownRef = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
    const base = import.meta.env.BASE_URL ?? "/";

    const notifyUpdate = (registration: ServiceWorkerRegistration) => {
      if (shownRef.current) return;
      shownRef.current = true;
      toast({
        title: "Update available",
        description: "A newer version of TNC Nursing is ready.",
        duration: 1000 * 60 * 5,
        action: (
          <ToastAction
            altText="Reload to update"
            onClick={() => {
              registration.waiting?.postMessage({ type: "SKIP_WAITING" });
              window.location.reload();
            }}
          >
            Refresh
          </ToastAction>
        ),
      });
    };

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register(`${base}sw.js`, { scope: base });
        if (registration.waiting) notifyUpdate(registration);

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              notifyUpdate(registration);
            }
          });
        });

        window.setInterval(() => {
          void registration.update().catch(() => undefined);
        }, 60 * 60 * 1000);
      } catch {
        // Service worker registration is best-effort.
      }
    };

    void register();

    let reloading = false;
    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  return null;
}
