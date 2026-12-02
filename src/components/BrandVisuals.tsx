import React from 'react';
import type { AppTheme } from '../types/domain';

export const GiftMarkIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <path
      d="M9 21h30v17a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V21Z"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <rect
      x="7"
      y="14.5"
      width="34"
      height="6.5"
      rx="2"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path d="M24 14.5V41" stroke="currentColor" strokeWidth="2.4" />
    <path
      d="M24 14.5c-2.6-5.8-10.2-7-11-3.2-.8 3.6 5.5 3.9 11 3.2Z"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path
      d="M24 14.5c2.6-5.8 10.2-7 11-3.2.8 3.6-5.5 3.9-11 3.2Z"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const WrappedGiftsIllustration: React.FC<{ theme: AppTheme; className?: string }> = ({
  theme,
  className = 'w-44 h-36',
}) => {
  const ribbonMain = theme === 'christmas' ? '#9B2D3D' : '#2F5D4A';
  const boxMain = theme === 'christmas' ? '#E4C88A' : '#E5DEC9';
  const boxLid = theme === 'christmas' ? '#EDD6A1' : '#EFEAD9';
  const boxSecond = theme === 'christmas' ? '#1F4D3B' : '#6C8B74';
  const boxSecondRibbon = theme === 'christmas' ? '#D4B16A' : '#F6F5F0';

  return (
    <svg viewBox="0 0 220 170" fill="none" className={className} aria-hidden="true">
      {/* Soft warm shadow */}
      <ellipse cx="112" cy="150" rx="88" ry="10" fill="currentColor" fillOpacity="0.08" />

      {/* Large kraft/gold wrapped box */}
      <rect x="64" y="54" width="96" height="88" rx="8" fill={boxMain} stroke="#B8964C" strokeWidth="1.5" />
      <rect x="58" y="42" width="108" height="20" rx="6" fill={boxLid} stroke="#B8964C" strokeWidth="1.5" />
      <rect x="103" y="42" width="18" height="100" fill={ribbonMain} />
      <path
        d="M112 42c-8-18-30-21-32-9-2 11 16 11 32 9Z"
        fill={ribbonMain}
        stroke="#7D202F"
        strokeWidth="1"
      />
      <path
        d="M112 42c8-18 30-21 32-9 2 11-16 11-32 9Z"
        fill={ribbonMain}
        stroke="#7D202F"
        strokeWidth="1"
      />
      <circle cx="112" cy="42" r="5" fill={ribbonMain} />

      {/* Smaller companion green box */}
      <rect x="26" y="96" width="54" height="48" rx="6" fill={boxSecond} />
      <rect x="23" y="88" width="60" height="12" rx="4" fill={boxSecond} stroke="rgba(255,255,255,0.22)" />
      <rect x="48" y="88" width="10" height="56" fill={boxSecondRibbon} />
      <path d="M53 88c-4-9-16-11-17-4-1 5 9 5 17 4Z" fill={boxSecondRibbon} />
      <path d="M53 88c4-9 16-11 17-4 1 5-9 5-17 4Z" fill={boxSecondRibbon} />

      {/* Small gift tag */}
      <g transform="translate(148 92) rotate(12)">
        <rect x="0" y="0" width="38" height="24" rx="4" fill="#FFFDF8" stroke="#C9A253" strokeWidth="1.5" />
        <circle cx="8" cy="12" r="2.2" fill="#C9A253" />
        <path d="M15 9h16M15 15h11" stroke="#9B2D3D" strokeWidth="1.6" strokeLinecap="round" />
      </g>

      {/* Subtle seasonal sprig or botanical leaf */}
      {theme === 'christmas' ? (
        <g>
          <path d="M18 32c14 10 26 14 40 12" stroke="#1F4D3B" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M24 24l6 11M34 27l5 11M44 31l4 10" stroke="#1F4D3B" strokeWidth="2" strokeLinecap="round" />
          <circle cx="38" cy="42" r="3.5" fill="#9B2D3D" />
          <circle cx="45" cy="44" r="3" fill="#9B2D3D" />
        </g>
      ) : (
        <g>
          <path d="M172 28c-12 10-20 20-26 32" stroke="#5A7D6C" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="166" cy="34" rx="7" ry="3.5" transform="rotate(-25 166 34)" fill="#8FA88F" />
          <ellipse cx="156" cy="46" rx="7" ry="3.5" transform="rotate(-35 156 46)" fill="#6C8B74" />
        </g>
      )}
    </svg>
  );
};

export const PersonAvatar: React.FC<{
  name: string;
  color?: string | null;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, color, photoUrl, size = 'md' }) => {
  const sizeClass =
    size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-10 h-10 text-sm';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-full object-cover border border-[var(--uw-border)] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center font-bold text-white shrink-0 select-none`}
      style={{ backgroundColor: color || '#1F4D3B' }}
      aria-hidden="true"
    >
      {initials || '?'}
    </div>
  );
};
