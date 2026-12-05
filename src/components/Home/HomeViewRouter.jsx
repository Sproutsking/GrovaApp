// ============================================================================
// src/components/Home/HomeViewRouter.jsx — Trinity Mode Router
// ============================================================================
// Conditionally renders different home experiences based on active Trinity mode
// 'everyday' → Standard social feed
// 'gaming'   → Gaming-focused clips & streams
// 'web3'     → Web3 alpha & token tracking
// ============================================================================

import React, { lazy, Suspense, useEffect, useRef } from "react";
import useTrinitylens, { normalizeTrinityLens } from "../../hooks/useTrinitylens";
import HomeView from "./HomeView";
import UnifiedLoader from "../Shared/UnifiedLoader";
import {
  getHomeTabOrder,
  getHomeTabSwipeTarget,
  isHomeTabSwipeAtBoundary,
} from "./homeTabNavigation";

// Lazy load gaming and web3 views
const GamingHomeView = lazy(() => import("./GamingHomeView"));
const Web3HomeView = lazy(() => import("./Web3HomeView"));
const StreamingHomeView = lazy(() => import("./StreamingHomeView"));

const HomeViewRouter = (props) => {
  const { activeTrinityLens } = useTrinitylens();
  const safeLens = normalizeTrinityLens(activeTrinityLens);
  const validTabs = getHomeTabOrder(safeLens);
  const activeHomeTab = validTabs.includes(props.activeHomeTab)
    ? props.activeHomeTab
    : validTabs[0];
  const swipeShellRef = useRef(null);
  const gestureRef = useRef(null);
  const animationFrameRef = useRef(null);
  const animationTimeoutRef = useRef(null);

  useEffect(() => () => {
    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    if (animationTimeoutRef.current !== null) clearTimeout(animationTimeoutRef.current);
  }, []);

  const setSwipeTranslation = (offset, animated = false) => {
    const shell = swipeShellRef.current;
    if (!shell) return;
    shell.style.transition = animated ? "transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
    shell.style.transform = offset ? `translate3d(${offset}px, 0, 0)` : "";
  };

  const clearSwipeAnimation = () => {
    if (animationTimeoutRef.current !== null) clearTimeout(animationTimeoutRef.current);
    animationTimeoutRef.current = setTimeout(() => {
      const shell = swipeShellRef.current;
      if (shell) {
        shell.style.transition = "";
        shell.style.transform = "";
      }
      animationTimeoutRef.current = null;
    }, 300);
  };

  const resetSwipe = (offset = 0) => {
    setSwipeTranslation(offset, true);
    clearSwipeAnimation();
  };

  const handleTouchStart = (event) => {
    if (window.innerWidth > 768 || event.touches.length !== 1) return;

    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("button,a,input,textarea,select,video,[role='button'],[role='tab'],[role='dialog'],[data-home-swipe-lock],.modal-overlay")) {
      return;
    }

    for (let element = target; element && element !== event.currentTarget; element = element.parentElement) {
      if (element.scrollWidth > element.clientWidth + 4) {
        const overflowX = window.getComputedStyle(element).overflowX;
        if (overflowX === "auto" || overflowX === "scroll") return;
      }
    }

    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    if (animationTimeoutRef.current !== null) clearTimeout(animationTimeoutRef.current);
    setSwipeTranslation(0);
    gestureRef.current = {
      startX: event.touches[0].clientX,
      startY: event.touches[0].clientY,
      deltaX: 0,
      dragging: false,
    };
  };

  const handleTouchMove = (event) => {
    const gesture = gestureRef.current;
    if (!gesture || event.touches.length !== 1) return;

    const deltaX = event.touches[0].clientX - gesture.startX;
    const deltaY = event.touches[0].clientY - gesture.startY;
    if (!gesture.dragging && Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY) * 1.15) {
      gesture.dragging = true;
    } else if (!gesture.dragging && Math.abs(deltaY) > 8) {
      gestureRef.current = null;
      return;
    }
    if (!gesture.dragging) return;

    gesture.deltaX = deltaX;
    const atBoundary = isHomeTabSwipeAtBoundary(validTabs, activeHomeTab, deltaX);
    const resistance = atBoundary ? 0.2 : 0.82;
    const maxOffset = Math.min(window.innerWidth * 0.5, 180);
    setSwipeTranslation(Math.max(-maxOffset, Math.min(maxOffset, deltaX * resistance)));
  };

  const handleTouchEnd = () => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture?.dragging) return;

    const target = getHomeTabSwipeTarget(validTabs, activeHomeTab, gesture.deltaX);
    if (!target || target.atBoundary) {
      resetSwipe();
      return;
    }

    setSwipeTranslation(target.direction * 42, true);
    props.setActiveHomeTab?.(target.tab);
    if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = requestAnimationFrame(() => {
      setSwipeTranslation(0, true);
      animationFrameRef.current = null;
    });
    clearSwipeAnimation();
  };

  const handleTouchCancel = () => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (gesture?.dragging) resetSwipe();
  };

  return (
    <Suspense fallback={<UnifiedLoader />}>
      <div
        ref={swipeShellRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
      >
        {safeLens === "everyday" && <HomeView {...props} trinityLens="everyday" activeHomeTab={activeHomeTab} />}
        {safeLens === "gaming" && <GamingHomeView {...props} trinityLens="gaming" activeHomeTab={activeHomeTab} />}
        {safeLens === "web3" && <Web3HomeView {...props} trinityLens="web3" activeHomeTab={activeHomeTab} />}
        {safeLens === "streaming" && <StreamingHomeView {...props} trinityLens="streaming" activeHomeTab={activeHomeTab} />}
      </div>
    </Suspense>
  );
};

export default HomeViewRouter;
