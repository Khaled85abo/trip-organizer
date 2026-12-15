import { useId } from 'react';
import type { WeatherCondition, WeatherLight } from '@trip-organizer/shared';
import { cx } from '@/lib/cx';

/**
 * The weather's icons (docs/plans/weather-scenes.md, 5.4): glossy, like the
 * app's live art, and live: the sun's rays turn, the moon glows, drops fall,
 * the flake turns, the bolt flickers now and then, the wind blows, fog
 * drifts. Still under reduced motion (weather.css). Decorative: the badge
 * and the pill say the weather in words.
 */
export type WeatherIconKind =
  | 'sun'
  | 'moon'
  | 'sun-cloud'
  | 'moon-cloud'
  | 'cloud'
  | 'dark-cloud'
  | 'fog'
  | 'rain'
  | 'sleet'
  | 'snow'
  | 'storm'
  | 'wind';

export function weatherIconKind(condition: WeatherCondition, light: WeatherLight): WeatherIconKind {
  const night = light === 'night';
  switch (condition) {
    case 'clear':
      return night ? 'moon' : 'sun';
    case 'partly-cloudy':
      return night ? 'moon-cloud' : 'sun-cloud';
    case 'cloudy':
      return night ? 'dark-cloud' : 'cloud';
    case 'fog':
      return 'fog';
    case 'rain':
      return 'rain';
    case 'sleet':
      return 'sleet';
    case 'snow':
      return 'snow';
    case 'thunderstorm':
      return 'storm';
    case 'windy':
      return 'wind';
  }
}

const CLOUD = 'M18 46h28a10 10 0 0 0 1.5-19.9A14 14 0 0 0 21 24.5 11 11 0 0 0 18 46Z';

export function WeatherIcon({
  condition,
  light,
  live = true,
  className,
}: {
  condition: WeatherCondition;
  light: WeatherLight;
  /** Idle motion; off in lists, still under reduced motion anyway. */
  live?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const kind = weatherIconKind(condition, light);
  const night = light === 'night';
  const g = (name: string) => `url(#${id}-${name})`;

  const sun = (cx: number, cy: number, r: number) => (
    <g>
      <g className="wi-rays" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        {Array.from({ length: 8 }, (_, i) => (
          <rect
            key={i}
            x={cx - 1.6}
            y={cy - r - 7}
            width={3.2}
            height={5}
            rx={1.6}
            fill="#ffc53d"
            transform={`rotate(${i * 45} ${cx} ${cy})`}
          />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={r} fill={g('sun')} />
      <ellipse
        cx={cx - r * 0.35}
        cy={cy - r * 0.4}
        rx={r * 0.38}
        ry={r * 0.24}
        fill="#fff"
        opacity={0.55}
      />
    </g>
  );
  const moon = (cx: number, cy: number, r: number) => (
    <g className="wi-glow" style={{ transformOrigin: `${cx}px ${cy}px` }}>
      <circle cx={cx} cy={cy} r={r * 1.55} fill="#fff2b8" opacity={0.18} />
      <path
        d={`M${cx + r * 0.2} ${cy - r} A ${r} ${r} 0 1 0 ${cx + r} ${cy + r * 0.25} A ${r * 0.78} ${r * 0.78} 0 0 1 ${cx + r * 0.2} ${cy - r} Z`}
        fill={g('moon')}
      />
    </g>
  );
  const cloud = (dark = false, dy = 0) => (
    <g className="wi-bob" transform={`translate(0 ${dy})`}>
      <path d={CLOUD} fill={g(dark ? 'dark' : 'cloud')} />
      <path
        d="M22 30a9 9 0 0 1 12-5"
        stroke="#fff"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
        opacity={dark ? 0.35 : 0.8}
      />
    </g>
  );
  const drop = (x: number, delay: number, flake = false) =>
    flake ? (
      <g key={x} className="wi-fall" style={{ animationDelay: `${delay}s` }}>
        <g
          transform={`translate(${x} 53)`}
          stroke="#e8f3ff"
          strokeWidth={1.8}
          strokeLinecap="round"
        >
          <path d="M-3.5 0h7M-1.75 -3l3.5 6M1.75 -3l-3.5 6" />
        </g>
      </g>
    ) : (
      <path
        key={x}
        className="wi-fall"
        style={{ animationDelay: `${delay}s` }}
        d={`M${x} 49c-2 3-2.6 4.4-2.6 5.6a2.6 2.6 0 0 0 5.2 0c0-1.2-.6-2.6-2.6-5.6Z`}
        fill={g('drop')}
      />
    );

  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden
      focusable="false"
      className={cx('weather-icon', live && 'is-live', className)}
      data-kind={kind}
    >
      <defs>
        <radialGradient id={`${id}-sun`} cx="0.38" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fff3a8" />
          <stop offset="0.55" stopColor="#ffc53d" />
          <stop offset="1" stopColor="#ff9325" />
        </radialGradient>
        <linearGradient id={`${id}-moon`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffbe6" />
          <stop offset="1" stopColor="#ffd66b" />
        </linearGradient>
        <linearGradient id={`${id}-cloud`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cfe0f7" />
        </linearGradient>
        <linearGradient id={`${id}-dark`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9c4da" />
          <stop offset="1" stopColor="#6f7f9f" />
        </linearGradient>
        <linearGradient id={`${id}-drop`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fd3ff" />
          <stop offset="1" stopColor="#3d8bef" />
        </linearGradient>
        <linearGradient id={`${id}-bolt`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6b0" />
          <stop offset="1" stopColor="#ffb82e" />
        </linearGradient>
      </defs>
      {kind === 'sun' ? sun(32, 32, 13) : null}
      {kind === 'moon' ? moon(32, 32, 14) : null}
      {kind === 'sun-cloud' ? (
        <>
          {sun(24, 22, 10)}
          {cloud(false, 4)}
        </>
      ) : null}
      {kind === 'moon-cloud' ? (
        <>
          {moon(24, 22, 11)}
          {cloud(false, 4)}
        </>
      ) : null}
      {kind === 'cloud' ? cloud() : null}
      {kind === 'dark-cloud' ? cloud(true) : null}
      {kind === 'rain' || kind === 'sleet' || kind === 'storm' ? (
        <>
          {cloud(kind === 'storm' || night, -6)}
          {kind === 'storm' ? (
            <path className="wi-bolt" d="M33 38l-6 11h5l-3 9 9-13h-5l3-7Z" fill={g('bolt')} />
          ) : kind === 'sleet' ? (
            [drop(24, 0), drop(36, 0.5, true), drop(44, 0.9)]
          ) : (
            [drop(24, 0), drop(33, 0.45), drop(42, 0.9)]
          )}
        </>
      ) : null}
      {kind === 'snow' ? (
        <g className="wi-spin" style={{ transformOrigin: '32px 32px' }}>
          {[0, 60, 120].map((r) => (
            <g
              key={r}
              transform={`rotate(${r} 32 32)`}
              stroke={g('drop')}
              strokeWidth={3.4}
              strokeLinecap="round"
            >
              <path d="M32 14v36M27 18l5 4 5-4M27 46l5-4 5 4" fill="none" />
            </g>
          ))}
          <circle cx={32} cy={32} r={3.2} fill="#fff" />
        </g>
      ) : null}
      {kind === 'fog' ? (
        <>
          {night ? moon(42, 18, 8) : null}
          {[24, 33, 42].map((y, i) => (
            <rect
              key={y}
              className="wi-drift"
              style={{ animationDelay: `${i * 0.6}s` }}
              x={12 + (i % 2) * 6}
              y={y}
              width={36}
              height={5}
              rx={2.5}
              fill={g('cloud')}
            />
          ))}
        </>
      ) : null}
      {kind === 'wind' ? (
        <>
          {night ? moon(46, 16, 7) : null}
          <g
            className="wi-wind"
            fill="none"
            stroke={g('drop')}
            strokeWidth={3.6}
            strokeLinecap="round"
          >
            <path d="M10 26h28a6 6 0 1 0-6-6" />
            <path d="M10 36h38a6 6 0 1 1-6 6" />
            <path d="M14 46h14" />
          </g>
        </>
      ) : null}
    </svg>
  );
}
