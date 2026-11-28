import React from 'react';

interface OpenGravityLogoProps {
  className?: string;
  variant?: 'tile' | 'mark';
}

/**
 * Orbit Gap · Deep Field geometric brand mark for OpenGravity.
 */
export const OpenGravityLogo: React.FC<OpenGravityLogoProps> = ({
  className = 'h-6 w-6',
  variant = 'tile',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const gradId = `og-deep-field-${uid}`;

  if (variant === 'mark') {
    return (
      <svg
        viewBox="48 68 184 196"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="OpenGravity"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#7C5CFF" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <path
          d="M104 222.4 A72 72 0 1 1 176 222.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="22"
          strokeLinecap="butt"
        />
        <circle cx="140" cy="238" r="17" fill={`url(#${gradId})`} />
        <ellipse
          cx="134"
          cy="232"
          rx="5.5"
          ry="3.5"
          fill="#FFFFFF"
          opacity="0.45"
          transform="rotate(-25 134 232)"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 120 120"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="OpenGravity"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#7C5CFF" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="118"
        height="118"
        rx="28"
        fill="#070B14"
        stroke="#1E293B"
        strokeWidth="2"
      />
      <g transform="translate(60,57) scale(0.55) translate(-140,-160)">
        <path
          d="M104 222.4 A72 72 0 1 1 176 222.4"
          fill="none"
          stroke="#E8ECF5"
          strokeWidth="22"
          strokeLinecap="butt"
        />
        <circle cx="140" cy="238" r="17" fill={`url(#${gradId})`} />
        <ellipse
          cx="134"
          cy="232"
          rx="5.5"
          ry="3.5"
          fill="#FFFFFF"
          opacity="0.45"
          transform="rotate(-25 134 232)"
        />
      </g>
    </svg>
  );
};
