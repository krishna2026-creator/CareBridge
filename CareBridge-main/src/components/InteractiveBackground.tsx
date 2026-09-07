import React from 'react';

export const InteractiveBackground: React.FC = () => {
  return (
    <div 
      aria-hidden="true" 
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle, calm ambient gradients */}
      <div className="absolute top-0 left-1/4 w-[600px] h-[350px] rounded-full bg-teal-500/[0.03] dark:bg-teal-400/[0.02] blur-[120px]" />
      <div className="absolute top-1/3 right-10 w-[500px] h-[400px] rounded-full bg-slate-400/[0.03] dark:bg-teal-500/[0.015] blur-[140px]" />

      {/* Subtle fine grid pattern for crisp SaaS texture */}
      <div 
        className="absolute inset-0 opacity-[0.02] dark:opacity-[0.03]"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '24px 24px',
        }}
      />
    </div>
  );
};
