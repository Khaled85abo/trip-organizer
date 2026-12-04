import type { HTMLAttributes } from 'react';
import { cx } from '@/lib/cx';

/** A surface in the theme's card style: flat, raised, glass or paper. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('card p-5', className)} {...props} />;
}
