import React from 'react';
import { cn } from '@/lib/utils';
import './GradientGlowCard.css';

export interface GradientGlowCardProps {
  children: React.ReactNode;
  theme?: 'light' | 'dark';
  active?: boolean;
  borderRadius?: number;
  className?: string;
}

export default function GradientGlowCard({
  children,
  theme = 'light',
  active = false,
  borderRadius = 26,
  className = '',
}: GradientGlowCardProps) {
  return (
    <div
      className={cn('ai-glow-card', className)}
      data-theme={theme}
      data-active={active ? 'true' : undefined}
      style={{ '--ai-card-radius': `${borderRadius}px` } as React.CSSProperties}
    >
      <div className="ai-glow-card__inner">{children}</div>
    </div>
  );
}
