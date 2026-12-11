import React, { useEffect, useRef } from "react";

const FeedSeenObserver = ({ itemKey, viewerId, isActive, onSeen, children, className, style }) => {
  const elementRef = useRef(null);
  const seenRef = useRef(false);

  useEffect(() => {
    seenRef.current = false;
  }, [itemKey, viewerId]);

  useEffect(() => {
    const element = elementRef.current;
    if (
      !element
      || !itemKey
      || !isActive
      || seenRef.current
      || typeof IntersectionObserver !== "function"
    ) return undefined;

    let timer = null;
    let intersecting = false;
    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const maybeStartTimer = () => {
      if (!intersecting || document.visibilityState === "hidden" || timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        if (!intersecting || document.visibilityState === "hidden" || seenRef.current) return;
        seenRef.current = true;
        onSeen?.(itemKey);
        observer.disconnect();
      }, 1000);
    };
    let observer;
    observer = new IntersectionObserver(([entry]) => {
      intersecting = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.15);
      if (intersecting) maybeStartTimer();
      else clearTimer();
    }, { threshold: [0, 0.15] });
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") clearTimer();
      else maybeStartTimer();
    };

    observer.observe(element);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearTimer();
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isActive, itemKey, onSeen, viewerId]);

  return (
    <div ref={elementRef} className={className} style={style}>
      {children}
    </div>
  );
};

export default FeedSeenObserver;
