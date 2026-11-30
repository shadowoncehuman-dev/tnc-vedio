import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { isTelegramWebApp } from "@/lib/telegram";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "tnc-pwa-install-dismissed";

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isWebkit = /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isWebkit;
}

export default function PwaInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [iosMode, setIosMode] = useState(false);

  useEffect(() => {
    if (isTelegramWebApp() || isStandalone() || localStorage.getItem(DISMISS_KEY)) return;

    const handler = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
      setIosMode(false);
      setVisible(true);
    };
    const installed = () => setVisible(false);

    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", installed);

    let iosTimer: number | undefined;
    if (isIosSafari()) {
      iosTimer = window.setTimeout(() => {
        setIosMode(true);
        setVisible(true);
      }, 4000);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installed);
      if (iosTimer) window.clearTimeout(iosTimer);
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setVisible(false);
  };

  return (
    <div
      className="fixed inset-x-3 bottom-20 z-[90] mx-auto max-w-md rounded-2xl border border-blue-100 bg-white p-4 shadow-xl md:bottom-6"
      role="dialog"
      aria-label="Install app"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          {iosMode ? <Share size={20} /> : <Download size={20} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-gray-900">Install TNC Nursing</p>
          {iosMode ? (
            <p className="mt-0.5 text-xs leading-5 text-gray-500">
              Tap the <Share size={12} className="inline -mt-0.5" /> Share button, then choose{" "}
              <span className="font-semibold text-gray-700">“Add to Home Screen”</span> to install the app.
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-gray-500">Add the app to your home screen for faster, offline-ready study.</p>
          )}
          <div className="mt-3 flex gap-2">
            {!iosMode && promptEvent && (
              <button
                type="button"
                onClick={() => {
                  void promptEvent.prompt();
                  setVisible(false);
                }}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Install
              </button>
            )}
            <button type="button" onClick={dismiss} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600">
              {iosMode ? "Got it" : "Not now"}
            </button>
          </div>
        </div>
        <button type="button" onClick={dismiss} aria-label="Dismiss install prompt" className="text-gray-400 hover:text-gray-700">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
