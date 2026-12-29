import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';

export interface InvertocatCanvasProps {
  celebrating?: boolean;
  overImage?: boolean;
  foregroundColor?: string;
  hoverForegroundColor?: string;
  darkMode?: boolean;
  className?: string;
}

type MascotMood = 'idle' | 'typing' | 'happy';

const TYPING_IDLE_MS = 700;
const HAPPY_IDLE_MS = 1300;

const ANIMATION_CSS = `
.invertocat-svg .invertocat-bob { animation: invertocat-bob 3.2s ease-in-out infinite; }
.invertocat-svg .invertocat-body { animation: invertocat-body-squash 3.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
.invertocat-svg .invertocat-arm-left { animation: invertocat-arm-left-sway 3.6s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 10%; }
.invertocat-svg .invertocat-arm-right { animation: invertocat-arm-right-sway 3.6s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 10%; }
.invertocat-svg .invertocat-leg-left { animation: invertocat-leg-sway 2.8s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 0%; }
.invertocat-svg .invertocat-leg-right { animation: invertocat-leg-sway 2.8s ease-in-out infinite reverse; transform-box: fill-box; transform-origin: 50% 0%; }
.invertocat-svg .invertocat-tail { animation: invertocat-tail-sway 4s ease-in-out infinite; transform-box: fill-box; transform-origin: 0% 100%; }
.invertocat-svg .invertocat-ear-left { animation: invertocat-ear-twitch 5.4s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 100%; }
.invertocat-svg .invertocat-ear-right { animation: invertocat-ear-twitch 5.4s ease-in-out infinite 0.4s; transform-box: fill-box; transform-origin: 50% 100%; }
.invertocat-svg .invertocat-eyes { animation: invertocat-blink 4.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.invertocat-svg .invertocat-sparkle { animation: invertocat-sparkle 1.1s ease-out infinite; transform-box: fill-box; transform-origin: center; }
.invertocat-svg.mood-typing .invertocat-bob { animation: invertocat-typing-bounce 0.36s ease-in-out infinite; }
.invertocat-svg.mood-typing .invertocat-arm-left { animation: invertocat-type-left 0.34s ease-in-out infinite; }
.invertocat-svg.mood-typing .invertocat-arm-right { animation: invertocat-type-right 0.34s ease-in-out infinite; }
.invertocat-svg.mood-happy .invertocat-bob { animation: invertocat-jump 0.62s cubic-bezier(0.3, 0.7, 0.3, 1) infinite; }
.invertocat-svg.mood-happy .invertocat-arm-right { animation: invertocat-wave 0.42s ease-in-out infinite; }
.invertocat-svg.mood-happy .invertocat-arm-left { animation: invertocat-wave 0.42s ease-in-out infinite reverse; }
.invertocat-svg.mood-happy .invertocat-eyes { animation: none; }
@keyframes invertocat-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@keyframes invertocat-body-squash { 0%, 100% { transform: scale(1, 1); } 50% { transform: scale(1.02, 0.98); } }
@keyframes invertocat-arm-left-sway { 0%, 100% { transform: rotate(6deg); } 50% { transform: rotate(-8deg); } }
@keyframes invertocat-arm-right-sway { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(8deg); } }
@keyframes invertocat-leg-sway { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(5deg); } }
@keyframes invertocat-tail-sway { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(10deg); } }
@keyframes invertocat-ear-twitch { 0%, 88%, 100% { transform: rotate(0deg); } 92% { transform: rotate(-8deg); } 96% { transform: rotate(4deg); } }
@keyframes invertocat-blink { 0%, 90%, 100% { transform: scaleY(1); } 94% { transform: scaleY(0.12); } 98% { transform: scaleY(1); } }
@keyframes invertocat-typing-bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
@keyframes invertocat-type-left { 0%, 100% { transform: rotate(18deg); } 50% { transform: rotate(34deg); } }
@keyframes invertocat-type-right { 0%, 100% { transform: rotate(-18deg); } 50% { transform: rotate(-34deg); } }
@keyframes invertocat-jump { 0%, 100% { transform: translateY(0); } 45% { transform: translateY(-18px); } }
@keyframes invertocat-wave { 0%, 100% { transform: rotate(-24deg); } 50% { transform: rotate(-56deg); } }
@keyframes invertocat-sparkle { 0% { opacity: 0; transform: scale(0.4) rotate(0deg); } 40% { opacity: 0.95; transform: scale(1) rotate(40deg); } 100% { opacity: 0; transform: scale(1.3) rotate(90deg); } }
@media (prefers-reduced-motion: reduce) {
  .invertocat-svg * { animation: none !important; }
}
`;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function InvertocatCanvas({
  celebrating = false,
  overImage = false,
  foregroundColor,
  hoverForegroundColor,
  darkMode = true,
  className = '',
}: InvertocatCanvasProps) {
  const [mood, setMood] = useState<MascotMood>('idle');
  const [hovered, setHovered] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [sparkleKey, setSparkleKey] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);
  const happyTimer = useRef<number | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!isEditableTarget(event.target) && event.key.length !== 1) return;
      setMood((current) => (current === 'happy' ? current : 'typing'));
      if (typingTimer.current !== null) window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(() => {
        typingTimer.current = null;
        setMood((current) => (current === 'typing' ? 'idle' : current));
      }, TYPING_IDLE_MS);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (celebrating) {
      setMood('happy');
      setSparkleKey((key) => key + 1);
      if (happyTimer.current !== null) window.clearTimeout(happyTimer.current);
      happyTimer.current = window.setTimeout(() => {
        happyTimer.current = null;
        setMood((current) => (current === 'happy' ? 'idle' : current));
      }, HAPPY_IDLE_MS);
    }
    return () => {
      if (happyTimer.current !== null) {
        window.clearTimeout(happyTimer.current);
        happyTimer.current = null;
      }
    };
  }, [celebrating]);

  useEffect(
    () => () => {
      if (typingTimer.current !== null) window.clearTimeout(typingTimer.current);
    },
    [],
  );

  const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    setLook({ x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) });
  }, []);

  const handleClick = useCallback(() => {
    setMood('happy');
    setSparkleKey((key) => key + 1);
    if (happyTimer.current !== null) window.clearTimeout(happyTimer.current);
    happyTimer.current = window.setTimeout(() => {
      happyTimer.current = null;
      setMood((current) => (current === 'happy' ? 'idle' : current));
    }, HAPPY_IDLE_MS);
  }, []);

  const activeColor = hovered
    ? hoverForegroundColor ?? foregroundColor ?? 'var(--fgColor-default, #1f2328)'
    : foregroundColor ?? 'var(--fgColor-default, #1f2328)';
  const eyeColor = darkMode ? '#0d1117' : '#ffffff';
  const pupilColor = darkMode ? '#ffffff' : '#0d1117';
  const eyeOffset = mood === 'typing' ? { x: 0, y: 2.4 } : { x: look.x * 3.2, y: look.y * 2.4 };
  const style: CSSProperties = {
    color: activeColor,
    cursor: 'pointer',
  };

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full ${className}`}
      data-testid="invertocat-canvas"
      data-mood={mood}
      data-over-image={overImage || undefined}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false);
        setLook({ x: 0, y: 0 });
      }}
      onClick={handleClick}
      style={style}
    >
      <style>{ANIMATION_CSS}</style>
      <svg
        viewBox="0 0 240 200"
        role="img"
        aria-label="Invertocat"
        className={`invertocat-svg h-full w-full mood-${mood}`}
        style={{ overflow: 'visible' }}
      >
        <ellipse cx={120} cy={186} rx={62} ry={9} fill="currentColor" opacity={0.14} />
        <g className="invertocat-bob">
          <path
            className="invertocat-tail"
            d="M178 150 C 206 148, 220 130, 212 112 C 208 102, 196 100, 190 108"
            fill="none"
            stroke="currentColor"
            strokeWidth={13}
            strokeLinecap="round"
          />
          <g className="invertocat-leg-left">
            <rect x={88} y={152} width={18} height={30} rx={9} fill="currentColor" />
            <circle cx={97} cy={178} r={3.4} fill={eyeColor} opacity={0.5} />
          </g>
          <g className="invertocat-leg-right">
            <rect x={132} y={152} width={18} height={30} rx={9} fill="currentColor" />
            <circle cx={141} cy={178} r={3.4} fill={eyeColor} opacity={0.5} />
          </g>
          <g className="invertocat-arm-left">
            <rect x={50} y={112} width={17} height={48} rx={8.5} fill="currentColor" transform="rotate(12 58 116)" />
            <circle cx={58} cy={156} r={3.2} fill={eyeColor} opacity={0.5} />
          </g>
          <g className="invertocat-arm-right">
            <rect x={173} y={112} width={17} height={48} rx={8.5} fill="currentColor" transform="rotate(-12 182 116)" />
            <circle cx={182} cy={156} r={3.2} fill={eyeColor} opacity={0.5} />
          </g>
          <g className="invertocat-body">
            <path
              className="invertocat-ear-left"
              d="M62 66 L 58 28 L 94 48 Z"
              fill="currentColor"
            />
            <path
              className="invertocat-ear-right"
              d="M178 66 L 182 28 L 146 48 Z"
              fill="currentColor"
            />
            <ellipse cx={120} cy={118} rx={62} ry={58} fill="currentColor" />
            <ellipse cx={120} cy={84} rx={68} ry={54} fill="currentColor" />
            <ellipse cx={120} cy={92} rx={50} ry={40} fill={darkMode ? '#ffffff' : '#f6f8fa'} opacity={0.96} />
            <g
              className="invertocat-eyes"
              style={{ transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)` }}
            >
              <ellipse cx={100} cy={92} rx={9} ry={10.5} fill={eyeColor} />
              <ellipse cx={140} cy={92} rx={9} ry={10.5} fill={eyeColor} />
              {mood === 'happy' ? (
                <>
                  <path d="M93 92 Q 100 84 107 92" fill="none" stroke={pupilColor} strokeWidth={3} strokeLinecap="round" />
                  <path d="M133 92 Q 140 84 147 92" fill="none" stroke={pupilColor} strokeWidth={3} strokeLinecap="round" />
                </>
              ) : (
                <>
                  <circle cx={100 + look.x * 2.2} cy={92 + look.y * 2} r={3.6} fill={pupilColor} />
                  <circle cx={140 + look.x * 2.2} cy={92 + look.y * 2} r={3.6} fill={pupilColor} />
                </>
              )}
            </g>
            <path
              d={mood === 'typing' ? 'M113 106 Q 120 102 127 106' : 'M114 105 Q 120 111 126 105'}
              fill="none"
              stroke={eyeColor}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <circle cx={120} cy={100} r={2.4} fill={eyeColor} />
            {mood === 'typing' ? (
              <>
                <circle cx={92} cy={120} r={2.6} fill={eyeColor} opacity={0.55} />
                <circle cx={148} cy={120} r={2.6} fill={eyeColor} opacity={0.55} />
              </>
            ) : null}
          </g>
        </g>
      </svg>
      {mood === 'happy'
        ? ['14%', '80%', '30%', '68%'].map((left, index) => (
            <span
              key={`${sparkleKey}-${left}`}
              aria-hidden="true"
              className="invertocat-sparkle pointer-events-none absolute"
              style={{
                left,
                top: index % 2 === 0 ? '18%' : '34%',
                width: 10,
                height: 10,
                color: 'var(--fgColor-attention, #d4a72c)',
                animationDelay: `${index * 0.12}s`,
              }}
            >
              ✦
            </span>
          ))
        : null}
    </div>
  );
}

export default InvertocatCanvas;
