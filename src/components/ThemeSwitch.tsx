import React from 'react';
import { motion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';

interface ThemeSwitchProps {
  compact?: boolean;
}

export function ThemeSwitch({ compact = false }: ThemeSwitchProps) {
  const { theme, toggleTheme } = useProgress();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleTheme}
      className="group inline-flex items-center gap-2 shrink-0 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-[var(--sky)] rounded-full"
    >
      {!compact && (
        <span className="hidden sm:inline text-xs font-medium text-[var(--dim)] group-hover:text-[var(--ink)] transition-colors whitespace-nowrap">
          {isDark ? 'Dark' : 'Light'}
        </span>
      )}
      <span
        className={`relative inline-flex items-center w-12 h-6.5 rounded-full border p-0.5 transition-colors duration-200 ${
          isDark
            ? 'bg-[#1a2438] border-[#334666]'
            : 'bg-[#e6edf6] border-[#cbd8e8]'
        }`}
      >
        <Sun
          className={`w-3 h-3 absolute left-1.5 transition-opacity duration-200 ${
            isDark ? 'text-slate-500 opacity-50' : 'text-amber-500 opacity-0'
          }`}
          aria-hidden="true"
        />
        <Moon
          className={`w-3 h-3 absolute right-1.5 transition-opacity duration-200 ${
            isDark ? 'text-sky-300 opacity-0' : 'text-slate-500 opacity-55'
          }`}
          aria-hidden="true"
        />
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 36 }}
          className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center shadow-sm ${
            isDark
              ? 'ml-auto bg-[#0b101b] text-sky-300 border border-slate-700'
              : 'mr-auto bg-white text-amber-500 border border-slate-200'
          }`}
        >
          {isDark ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
        </motion.span>
      </span>
    </button>
  );
}
