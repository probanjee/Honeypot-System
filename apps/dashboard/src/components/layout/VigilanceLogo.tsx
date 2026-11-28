import React from 'react';

interface VigilanceLogoProps {
  size?: number;
  className?: string;
  theme?: 'light' | 'dark';
}

export const VigilanceLogo: React.FC<VigilanceLogoProps> = ({
  size = 28,
  className = '',
  theme = 'dark',
}) => {
  const accentColor = theme === 'light' ? '#d92d43' : '#e5394f';
  const inkColor = theme === 'light' ? '#171717' : '#ededed';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M24 5 L39 10.5 L35 25 L24 42 L13 25 L9 10.5 Z"
        stroke={inkColor}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M15 14 L24 32 L33 14 L28.5 14 L24 23 L19.5 14 Z"
        fill={accentColor}
      />
      <polygon
        points="24,11 27.5,13 27.5,17 24,19 20.5,17 20.5,13"
        stroke={inkColor}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
};
