import { useCallback, useMemo, useRef } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';

/**
 * Primary CTA with tactile magnetic pointer pull on fine pointers.
 */
export function MagneticButton({
  children,
  className = '',
  strength = 0.22,
  disabled = false,
  type = 'button',
  onClick,
  ...rest
}) {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 320, damping: 20, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 320, damping: 20, mass: 0.4 });

  const handleMouseMove = (e) => {
    if (disabled || prefersReduced || !ref.current) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      return;
    }
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    x.set(Math.max(-9, Math.min(9, dx)));
    y.set(Math.max(-7, Math.min(7, dy)));
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={prefersReduced ? undefined : { x: springX, y: springY }}
      whileTap={disabled || prefersReduced ? undefined : { scale: 0.97 }}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

/**
 * Elevated surface with GPU-driven rose radial cursor spotlight.
 */
export function SpotlightCard({
  children,
  className = '',
  glowColor = 'rgba(225, 29, 72, 0.085)',
  radius = 340,
  onClick,
  ...rest
}) {
  const prefersReduced = useReducedMotion();
  const mouseX = useMotionValue(-999);
  const mouseY = useMotionValue(-999);

  const background = useMotionTemplate`radial-gradient(${radius}px circle at ${mouseX}px ${mouseY}px, ${glowColor}, transparent 72%)`;

  const handleMouseMove = useCallback(
    (e) => {
      if (prefersReduced) return;
      const rect = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    },
    [mouseX, mouseY, prefersReduced]
  );

  const handleMouseLeave = useCallback(() => {
    mouseX.set(-999);
    mouseY.set(-999);
  }, [mouseX, mouseY]);

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`cadence-surface group relative overflow-hidden ${className}`}
      {...rest}
    >
      {!prefersReduced && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}

/**
 * Interactive 3D perspective container for hero product showcase.
 */
export function TiltShowcase3D({ children, className = '' }) {
  const prefersReduced = useReducedMotion();
  const rotX = useMotionValue(0);
  const rotY = useMotionValue(0);
  const springRotX = useSpring(rotX, { stiffness: 200, damping: 24, mass: 0.6 });
  const springRotY = useSpring(rotY, { stiffness: 200, damping: 24, mass: 0.6 });

  const handleMouseMove = (e) => {
    if (prefersReduced) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rotX.set(-py * 7);
    rotY.set(px * 9);
  };

  const handleMouseLeave = () => {
    rotX.set(0);
    rotY.set(0);
  };

  return (
    <div style={{ perspective: 1200 }} className={className}>
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={
          prefersReduced
            ? undefined
            : {
                rotateX: springRotX,
                rotateY: springRotY,
                transformStyle: 'preserve-3d',
              }
        }
      >
        {children}
      </motion.div>
    </div>
  );
}

const BURST_PARTICLES = [
  { angle: 0, dist: 19, color: '#E11D48', size: 4.5 },
  { angle: 45, dist: 16, color: '#F59E0B', size: 3.5 },
  { angle: 90, dist: 20, color: '#FB7185', size: 4 },
  { angle: 135, dist: 15, color: '#DB2777', size: 3.5 },
  { angle: 180, dist: 19, color: '#F43F5E', size: 4.5 },
  { angle: 225, dist: 16, color: '#FBBF24', size: 3.5 },
  { angle: 270, dist: 20, color: '#EC4899', size: 4 },
  { angle: 315, dist: 16, color: '#F59E0B', size: 3.5 },
];

/**
 * Lightweight rose & gold completion burst radiating around checkboxes.
 */
export function CompletionBurst({ burstKey }) {
  const prefersReduced = useReducedMotion();

  if (!burstKey || prefersReduced) return null;

  return (
    <AnimatePresence>
      <span
        key={burstKey}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <motion.span
          initial={{ scale: 0.4, opacity: 0.75 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="absolute h-5 w-5 rounded-full border border-rose-400/70"
        />
        {BURST_PARTICLES.map((p, idx) => {
          const rad = (p.angle * Math.PI) / 180;
          const tx = Math.cos(rad) * p.dist;
          const ty = Math.sin(rad) * p.dist;
          return (
            <motion.span
              key={idx}
              initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
              animate={{ x: tx, y: ty, scale: [0, 1.15, 0], opacity: [1, 0.95, 0] }}
              transition={{ duration: 0.52, ease: [0.16, 1, 0.3, 1] }}
              style={{
                width: p.size,
                height: p.size,
                backgroundColor: p.color,
              }}
              className="absolute rounded-full"
            />
          );
        })}
      </span>
    </AnimatePresence>
  );
}

/**
 * Staggered word-by-word masked headline reveal.
 */
export function RevealWords({ text, className = '', highlightWords = [], delay = 0 }) {
  const prefersReduced = useReducedMotion();
  const words = useMemo(() => String(text || '').split(' '), [text]);
  const highlightSet = useMemo(
    () => new Set(highlightWords.map((w) => w.toLowerCase())),
    [highlightWords]
  );

  if (prefersReduced) {
    return (
      <span className={className}>
        {words.map((word, idx) => {
          const clean = word.replace(/[^a-zA-Z]/g, '').toLowerCase();
          const isHighlight = highlightSet.has(clean);
          return (
            <span key={`${word}_${idx}`} className={isHighlight ? 'text-[#E11D48]' : ''}>
              {word}
              {idx < words.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </span>
    );
  }

  return (
    <span className={className}>
      {words.map((word, idx) => {
        const clean = word.replace(/[^a-zA-Z]/g, '').toLowerCase();
        const isHighlight = highlightSet.has(clean);
        return (
          <span key={`${word}_${idx}`} className="inline-block overflow-hidden align-bottom">
            <motion.span
              initial={{ y: '115%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 26,
                delay: delay + idx * 0.045,
              }}
              className={`inline-block ${
                isHighlight
                  ? 'bg-gradient-to-r from-[#E11D48] via-[#DB2777] to-[#FB7185] bg-clip-text text-transparent'
                  : ''
              }`}
            >
              {word}
            </motion.span>
            {idx < words.length - 1 ? '\u00A0' : ''}
          </span>
        );
      })}
    </span>
  );
}
