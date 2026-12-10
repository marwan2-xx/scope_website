import { useLayoutEffect, useRef } from 'react';

export default function useReveal(change) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = element.animate(
      [{ opacity: 0.55, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 180, easing: 'cubic-bezier(.2,.7,.3,1)' }
    );
    return () => animation.cancel();
  }, [change]);
  return ref;
}
