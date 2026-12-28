import { useEffect, useId, useRef } from 'react';
import { ScopeMark } from './Logo.jsx';

const ANGLE = -34;
const SPACING = 120;
const ROW_HEIGHT = 80;
const SCROLL_SPEED = 0.32;

export default function ScopeBackdrop() {
  const id = useId();
  const forward = useRef(null);
  const backward = useRef(null);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scrollPositions = new WeakMap();
    let pageScroll = Math.max(0, window.scrollY);
    let offset = 0;
    let frame = 0;

    function draw() {
      frame = 0;
      const shift = motion.matches ? 0 : offset;
      forward.current.setAttribute('patternTransform', `rotate(${ANGLE}) translate(${shift} 0)`);
      backward.current.setAttribute('patternTransform', `rotate(${ANGLE}) translate(${-shift} 0)`);
    }

    function scheduleDraw() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function scroll(event) {
      const target = event.target;
      let delta;
      if (target === document || target === window) {
        const next = Math.max(0, window.scrollY);
        delta = next - pageScroll;
        pageScroll = next;
      } else if (target instanceof Element && target.matches('.shorts-feed')) {
        const next = target.scrollTop;
        delta = next - (scrollPositions.get(target) ?? 0);
        scrollPositions.set(target, next);
      } else return;

      if (!delta || motion.matches) return;
      offset = (offset + delta * SCROLL_SPEED) % SPACING;
      scheduleDraw();
    }

    window.addEventListener('scroll', scroll, { capture: true, passive: true });
    motion.addEventListener('change', scheduleDraw);
    return () => {
      window.removeEventListener('scroll', scroll, true);
      motion.removeEventListener('change', scheduleDraw);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <svg className="scope-backdrop" aria-hidden="true" focusable="false">
      <defs>
        <g id={id + '-mark'} transform={`rotate(${-ANGLE}) scale(1.6) translate(-13 -13)`}>
          <ScopeMark />
        </g>
        <pattern id={id + '-forward'} ref={forward} width={SPACING} height={ROW_HEIGHT * 2}
          patternUnits="userSpaceOnUse" patternTransform={`rotate(${ANGLE})`}>
          <use href={'#' + id + '-mark'} x={SPACING / 4} y={ROW_HEIGHT / 2} />
        </pattern>
        <pattern id={id + '-backward'} ref={backward} width={SPACING} height={ROW_HEIGHT * 2}
          patternUnits="userSpaceOnUse" patternTransform={`rotate(${ANGLE})`}>
          <use href={'#' + id + '-mark'} x={SPACING * 3 / 4} y={ROW_HEIGHT * 1.5} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id}-forward)`} />
      <rect width="100%" height="100%" fill={`url(#${id}-backward)`} />
    </svg>
  );
}
