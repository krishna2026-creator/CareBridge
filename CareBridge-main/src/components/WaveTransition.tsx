import React from 'react';

interface WaveTransitionProps {
  position?: 'top' | 'bottom';
  className?: string;
  fillColor?: string;
  secondaryFillColor?: string;
  variant?: 'gentle' | 'crest' | 'layered';
  animated?: boolean;
}

export const WaveTransition: React.FC<WaveTransitionProps> = ({
  className = '',
}) => {
  return (
    <div 
      aria-hidden="true"
      className={`w-full overflow-hidden leading-none select-none pointer-events-none py-2 ${className}`}
    >
      <div className="max-w-7xl mx-auto px-4">
        <div className="w-full h-px bg-slate-200/60 dark:bg-slate-800/80" />
      </div>
    </div>
  );
};

