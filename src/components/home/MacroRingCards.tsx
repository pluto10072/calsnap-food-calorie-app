import React from 'react';
import { Beef, Droplet, Wheat } from 'lucide-react';
import CircularRing from './CircularRing';

interface MacroRingCardsProps {
  protein: number;
  carbs: number;
  fat: number;
  targetProtein: number;
  targetCarbs: number;
  targetFat: number;
}

interface MacroConfig {
  key: string;
  label: string;
  consumed: number;
  target: number;
  color: string;
  Icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    style?: React.CSSProperties;
  }>;
}

export const MacroRingCards: React.FC<MacroRingCardsProps> = ({
  protein,
  carbs,
  fat,
  targetProtein,
  targetCarbs,
  targetFat,
}) => {
  const items: MacroConfig[] = [
    {
      key: 'protein',
      label: '蛋白质',
      consumed: protein,
      target: Math.max(1, targetProtein),
      color: 'var(--protein)',
      Icon: Beef,
    },
    {
      key: 'carbs',
      label: '碳水',
      consumed: carbs,
      target: Math.max(1, targetCarbs),
      color: 'var(--carbs)',
      Icon: Wheat,
    },
    {
      key: 'fat',
      label: '脂肪',
      consumed: fat,
      target: Math.max(1, targetFat),
      color: 'var(--fat)',
      Icon: Droplet,
    },
  ];

  return (
    <section aria-label="三大营养素进度" className="grid grid-cols-3 gap-2.5">
      {items.map(({ key, label, consumed, target, color, Icon }) => {
        const roundedConsumed = Math.round(consumed);
        const roundedTarget = Math.round(target);
        const diff = roundedTarget - roundedConsumed;
        const isOver = diff < 0;
        const progress = consumed / target;

        return (
          <div
            key={key}
            className="card-surface rounded-[22px] px-2.5 py-3.5 flex flex-col items-center text-center"
          >
            <CircularRing
              progress={Math.min(1, progress)}
              size={52}
              strokeWidth={5.5}
              color={isOver ? 'var(--danger)' : color}
            >
              <Icon
                className="w-[18px] h-[18px]"
                strokeWidth={2.1}
                style={{ color: isOver ? 'var(--danger)' : color }}
              />
            </CircularRing>

            <div className="mt-2.5 flex items-baseline justify-center gap-0.5 tabular-nums leading-none">
              <span
                className="text-[15px] font-bold"
                style={{ color: isOver ? 'var(--danger)' : 'var(--text)' }}
              >
                {roundedConsumed}g
              </span>
              <span
                className="text-[10px] font-medium"
                style={{ color: 'var(--text-tertiary)' }}
              >
                /{roundedTarget}g
              </span>
            </div>

            <span
              className="mt-1 text-[12px] font-medium leading-none"
              style={{ color: 'var(--text-secondary)' }}
            >
              {label}
            </span>

            <span
              className="mt-1 text-[10px] tabular-nums leading-none"
              style={{ color: isOver ? 'var(--danger)' : 'var(--text-tertiary)' }}
            >
              {isOver ? `超 ${Math.abs(diff)}g` : `剩 ${diff}g`}
            </span>
          </div>
        );
      })}
    </section>
  );
};

export default MacroRingCards;
