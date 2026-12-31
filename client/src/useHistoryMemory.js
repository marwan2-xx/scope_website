import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const persistedState = new Map();
const windowScrollPositions = new Map();
const elementScrollPositions = new Map();

// Keeps page UI state while the browser history entry is revisited.
export function usePersistentState(name, initialValue, scope) {
  const location = useLocation();
  const storageKey = scope ?? location.pathname;
  const [value, setValue] = useState(() => {
    const bucket = persistedState.get(storageKey);
    if (bucket && Object.prototype.hasOwnProperty.call(bucket, name)) return bucket[name];
    return typeof initialValue === 'function' ? initialValue() : initialValue;
  });

  useLayoutEffect(() => {
    const bucket = persistedState.get(storageKey) ?? {};
    bucket[name] = value;
    persistedState.set(storageKey, bucket);
  }, [storageKey, name, value]);

  return [value, setValue];
}

// Saves the window position for the current history entry and restores it on back/forward.
export function useWindowScrollRestoration(ready = true) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const key = location.key;
  const url = location.pathname + location.search;
  const readyRef = useRef(ready);
  readyRef.current = ready;

  useLayoutEffect(() => {
    const save = () => {
      if (!readyRef.current) return;
      if (window.location.pathname + window.location.search !== url) return;
      windowScrollPositions.set(key, window.scrollY);
    };
    window.addEventListener('scroll', save, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('scroll', save);
      window.removeEventListener('pagehide', save);
    };
  }, [key, url]);

  useLayoutEffect(() => {
    if (navigationType !== 'POP' || !ready) return undefined;
    const y = windowScrollPositions.get(key);
    if (!y || y <= 0) return undefined;

    let disposed = false;
    let raf2 = 0;
    const restore = () => {
      if (!disposed) window.scrollTo(0, y);
    };
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(restore);
    });
    const fallback = window.setTimeout(restore, 120);
    const cancel = () => { disposed = true; };
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchmove', cancel, { passive: true });
    window.addEventListener('keydown', cancel);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(fallback);
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchmove', cancel);
      window.removeEventListener('keydown', cancel);
    };
  }, [key, navigationType, ready]);
}

// Same idea for nested scroll containers such as the Shorts feed.
export function useElementScrollRestoration(name, ref, ready = true) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const key = `${location.key}:${name}`;
  const readyRef = useRef(ready);
  readyRef.current = ready;

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const save = () => {
      if (readyRef.current) elementScrollPositions.set(key, element.scrollTop);
    };
    element.addEventListener('scroll', save, { passive: true });
    return () => {
      element.removeEventListener('scroll', save);
    };
  }, [key, ref, ready]);

  useLayoutEffect(() => {
    if (navigationType !== 'POP' || !ready) return undefined;
    const element = ref.current;
    if (!element) return undefined;
    const top = elementScrollPositions.get(key);
    if (!top || top <= 0) return undefined;
    element.scrollTop = top;
    const raf = requestAnimationFrame(() => {
      if (ref.current) ref.current.scrollTop = top;
    });
    return () => cancelAnimationFrame(raf);
  }, [key, navigationType, ready, ref]);
}

export function ScrollToTopOnPush() {
  const location = useLocation();
  const navigationType = useNavigationType();
  useLayoutEffect(() => {
    if (navigationType === 'PUSH' && !location.hash) window.scrollTo(0, 0);
  }, [location.key, location.hash, navigationType]);
  return null;
}
