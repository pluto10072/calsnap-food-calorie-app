import React from 'react';

interface CircularRingProps {
  /** Progress ratio from 0 to 1 (values > 1 clamp visually to 1) */
  progress: number;
  /** Outer width & height in px */
  size: number;
  /** Stroke thickness in px */
  strokeWidth?: number;
  /** Foreground arc color (CSS color or CSS variable) */
  color?: string;
  /** Background track color */
  trackColor?: string;
  /** Center content inside the ring */
  children?: React.ReactNode;
  className?: string;
}

export const CircularRing: React.FC<CircularRingProps> = ({
  progress,
  size,
  strokeWidth = 8,
  color = 'var(--accent)',
  trackColor = 'var(--surface-subtle)',
  children,
  className = '',
}) => {
  const safeProgress = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safeProgress);
  const center = size / 2;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 block"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: 'stroke-dashoffset 520ms cubic-bezier(0.22, 1, 0.36, 1), stroke 250ms ease',
            opacity: safeProgress > 0 ? 1 : 0,
          }}
        />
      </svg>
      {children ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {children}
        </div>
      ) : null}
    </div>
  );
};

export default CircularRing;
