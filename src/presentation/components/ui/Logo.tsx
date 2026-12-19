import React from 'react';

const LIME = '#ccff00';
const INK = '#07090c';

/**
 * Marca do Partidas Pro: monograma "P" em quadrado verde.
 * A barriga do P é o círculo central do campo, com a marca do pontapé inicial.
 * Funciona do favicon (16px) ao cabeçalho.
 */
export function LogoMark({
  size = 32,
  color = LIME,
  ink = INK,
  title,
}: { size?: number; color?: string; ink?: string; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      style={{ flexShrink: 0, display: 'block' }}
    >
      <rect width="64" height="64" rx="13" fill={color} />
      <g transform="translate(-1.25 0)">
        {/* P: haste + barriga */}
        <path d="M16 11h20.5a14.5 14.5 0 0 1 0 29H27v13H16z" fill={ink} />
        {/* Círculo central do campo dentro da barriga */}
        {/* Linha do meio-campo */}
        <rect x="10" y="24.2" width="46" height="2.6" fill={color} />
        <circle cx="36" cy="25.5" r="7" fill={color} />
        <circle cx="36" cy="25.5" r="2.4" fill={ink} />
      </g>
    </svg>
  );
}

interface LogoProps {
  size?: number;          // altura da marca
  showWord?: boolean;     // mostra "Partidas Pro"
  wordColor?: string;     // cor de "Partidas"
  className?: string;
}

export function Logo({ size = 30, showWord = true, wordColor = '#f2f2ee', className }: LogoProps) {
  return (
    <span
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.32) }}
      aria-label="Partidas Pro"
    >
      <LogoMark size={size} />
      {showWord && (
        <span
          aria-hidden="true"
          style={{
            fontFamily: 'var(--font-display), var(--font-geist-sans), sans-serif',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.01em',
            lineHeight: 1,
            fontSize: Math.round(size * 0.74),
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ color: wordColor }}>Partidas</span>
          <span style={{ color: LIME, marginLeft: '0.18em' }}>Pro</span>
        </span>
      )}
    </span>
  );
}
