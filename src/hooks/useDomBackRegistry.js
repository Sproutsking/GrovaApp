import { useEffect } from "react";
import { useBackNavigation } from "../contexts/BackNavigationContext";

// Observe opt-in backdrops and accessible modal dialogs so app Back uses each
// surface's existing close behavior instead of navigating away underneath it.
export default function useDomBackRegistry() {
  const { register } = useBackNavigation();

  useEffect(() => {
    if (typeof window === "undefined" || !document.body) return;

    const registered = new WeakMap();
    const unregisterByElement = new Map();
    const backCloseSelector = "[data-back-close], [role='dialog'][aria-modal='true']";

    function tryRegister(el) {
      if (!el || registered.has(el)) return;
      registered.set(el, true);

      const unregister = register(() => {
        if (!document.body.contains(el)) return false;
        if (el.hasAttribute("data-back-close")) {
          el.click();
          return true;
        }

        const closeButton = Array.from(
          el.querySelectorAll("button, [role='button'], input[type='button'], input[type='submit']"),
        ).find((button) => {
          const label = [
            button.getAttribute("aria-label"),
            button.getAttribute("title"),
            button.textContent,
            button.value,
          ].filter(Boolean).join(" ");
          return /\b(close|dismiss|cancel)\b/i.test(label);
        });

        if (closeButton) {
          closeButton.click();
          return true;
        }

        const escapeEvent = new KeyboardEvent("keydown", {
          key: "Escape",
          code: "Escape",
          bubbles: true,
          cancelable: true,
        });
        el.dispatchEvent(escapeEvent);
        return escapeEvent.defaultPrevented || !document.body.contains(el);
      });

      unregisterByElement.set(el, unregister);
    }

    const obs = new MutationObserver((lists) => {
      for (const [el, unregister] of unregisterByElement) {
        if (document.body.contains(el)) continue;
        unregister();
        unregisterByElement.delete(el);
      }

      for (const m of lists) {
        for (const node of m.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(backCloseSelector)) tryRegister(node);
          const matches = node.querySelectorAll ? node.querySelectorAll(backCloseSelector) : [];
          matches.forEach((el) => tryRegister(el));
        }
      }
    });

    obs.observe(document.body, { childList: true, subtree: true });

    document.querySelectorAll(backCloseSelector).forEach((el) => tryRegister(el));

    return () => {
      obs.disconnect();
      unregisterByElement.forEach((unregister) => unregister());
      unregisterByElement.clear();
    };
  }, [register]);
}
