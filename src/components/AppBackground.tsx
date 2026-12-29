import React from 'react';

interface AppBackgroundProps {
  /** Slightly lighter veil on login screen so the decorative wave pops cleanly */
  variant?: 'app' | 'login';
}

export const AppBackground: React.FC<AppBackgroundProps> = ({ variant = 'app' }) => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#f5f4fa] no-print"
    >
      <img
        src="/assets/aistudio/Gemini_Generated_Image_9hboh49hboh49hbo_633c9bbb.jpeg"
        alt=""
        className="w-full h-full object-cover object-center select-none"
      />
      <div
        className={
          variant === 'login'
            ? 'absolute inset-0 bg-gradient-to-b from-white/30 via-white/15 to-white/35'
            : 'absolute inset-0 bg-gradient-to-b from-white/50 via-white/32 to-white/50'
        }
      />
    </div>
  );
};
