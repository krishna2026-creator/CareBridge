import React, { useState } from 'react';
import { 
  HeartPulse, 
  Phone,
  Settings,
  Sun,
  Moon,
  Sparkles,
  Globe,
  User,
  Menu
} from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { SettingsDrawer } from './SettingsDrawer';

interface NavbarProps {
  selectedCity: string;
  onCityChange: (city: string) => void;
  onOpenEmergency: () => void;
  onOpenBookings: () => void;
  onOpenCallHelp: () => void;
  onOpenProfile: () => void;
  onOpenPreview?: () => void;
  onOpenMenu: () => void;
  bookingsCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  selectedCity,
  onCityChange,
  onOpenEmergency,
  onOpenBookings,
  onOpenCallHelp,
  onOpenProfile,
  onOpenPreview,
  onOpenMenu,
  bookingsCount,
}) => {
  const [isLargeFont, setIsLargeFont] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const { currentLanguage, openLanguageModal, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, openAuthModal } = useAuth();

  const toggleFontSize = () => {
    const htmlEl = document.documentElement;
    const nextState = !isLargeFont;
    setIsLargeFont(nextState);
    if (nextState) {
      htmlEl.classList.add('enlarged-font');
    } else {
      htmlEl.classList.remove('enlarged-font');
    }
  };

  return (
    <>
      {/* Main Header / Navigation */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 sticky top-0 z-40 shadow-xs transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3 grid grid-cols-3 items-center gap-3">
          
          {/* ========================================================= */}
          {/* 1. LEFT: MENU BUTTON & CALL HELPLINE (+ Quick Language)   */}
          {/* ========================================================= */}
          <div className="flex items-center gap-2 justify-start">
            {/* Main Ecosystem Menu button */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="mainMenuNavBtn"
              type="button"
              onClick={onOpenMenu}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700/80 font-semibold text-xs sm:text-sm transition cursor-pointer shadow-2xs"
              title="Open Kin Care Main Menu & Portals"
            >
              <Menu className="h-4 w-4 text-teal-600 dark:text-teal-400 flex-shrink-0" />
              <span>Menu</span>
            </motion.button>

            {/* 24x7 Helpline button */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="topHelplineNavBtn"
              type="button"
              onClick={onOpenCallHelp}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 font-semibold text-xs sm:text-sm transition cursor-pointer shadow-2xs"
              title="24x7 Senior Helpline"
            >
              <Phone className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 flex-shrink-0" />
              <span className="hidden md:inline">{t.callHelpline || 'Helpline'}</span>
              <span className="md:hidden text-xs">Help</span>
            </motion.button>

            {/* Quick Language Switcher Button */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="quickLangNavBtn"
              type="button"
              onClick={openLanguageModal}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80 text-xs font-medium transition cursor-pointer"
              title="Change Language"
            >
              <Globe className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 flex-shrink-0" />
              <span>{currentLanguage.nativeName}</span>
            </motion.button>
          </div>

          {/* ========================================================= */}
          {/* 2. CENTER: LOGO AT CENTER                                 */}
          {/* ========================================================= */}
          <div className="flex items-center justify-center">
            <a 
              href="#" 
              onClick={(e) => {
                e.preventDefault();
                if (onOpenPreview) {
                  onOpenPreview();
                } else {
                  const url = new URL(window.location.href);
                  url.searchParams.set('view', 'preview');
                  window.history.pushState({}, '', url.toString());
                  window.location.reload();
                }
              }}
              className="flex items-center gap-2.5 group focus:outline-none select-none cursor-pointer"
              title="Return to Kin Care Preview & Placard"
            >
              <motion.div 
                whileHover={{ scale: 1.04 }}
                transition={{ duration: 0.15 }}
                className="bg-teal-600 text-white p-2 rounded-xl shadow-xs group-hover:bg-teal-700 transition flex items-center justify-center"
              >
                <HeartPulse className="h-5 w-5" />
              </motion.div>
              <div className="text-center sm:text-left">
                <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Kin<span className="text-teal-600 dark:text-teal-400">Care</span>
                </span>
                <span className="hidden xl:block text-[10px] font-medium text-slate-500 dark:text-slate-400 -mt-0.5 tracking-normal">
                  {t.tagline}
                </span>
              </div>
            </a>
          </div>

          {/* ========================================================================= */}
          {/* 3. RIGHT: LIGHT/DARK MODE BUTTON BESIDE SETTINGS                         */}
          {/* ========================================================================= */}
          <div className="flex items-center gap-2 justify-end">
            
            {/* Quick Sign In button if unauthenticated */}
            {!isAuthenticated ? (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                id="headerSignInBtn"
                onClick={() => (onOpenPreview ? onOpenPreview() : openAuthModal('login'))}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs sm:text-sm shadow-xs transition cursor-pointer"
              >
                <User className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </motion.button>
            ) : null}

            {/* Light / Dark Mode button */}
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              id="themeToggleNavbarBtn"
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="p-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-amber-300 border border-slate-200 dark:border-slate-700/80 transition cursor-pointer flex items-center justify-center shadow-2xs"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </motion.button>

            {/* Settings button */}
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              id="settingsNavBtn"
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Open Settings and Preferences"
              title="Settings & Preferences"
              className="group p-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 transition shadow-2xs cursor-pointer relative flex items-center justify-center"
            >
              <Settings className="h-4 w-4 text-slate-600 dark:text-slate-300 group-hover:text-teal-600 dark:group-hover:text-teal-400 flex-shrink-0 transition-transform duration-300 ease-out group-hover:rotate-45" />

              {/* Notification Badge */}
              {bookingsCount > 0 ? (
                <span className="absolute -top-1 -right-1 bg-teal-600 text-white font-bold text-[9px] w-4 h-4 rounded-full flex items-center justify-center border border-white dark:border-slate-900 shadow-2xs">
                  {bookingsCount}
                </span>
              ) : isAuthenticated && user ? (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-teal-600 text-white font-bold text-[9px] flex items-center justify-center border border-white dark:border-slate-900 shadow-2xs">
                  {user.name.charAt(0).toUpperCase()}
                </span>
              ) : null}
            </motion.button>

          </div>

        </div>
      </header>

      {/* Settings Drawer (Enhanced, Listen option removed) */}
      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        selectedCity={selectedCity}
        onCityChange={onCityChange}
        isLargeFont={isLargeFont}
        onToggleFontSize={toggleFontSize}
        onOpenBookings={onOpenBookings}
        onOpenProfile={onOpenProfile}
        bookingsCount={bookingsCount}
        onOpenEmergency={onOpenEmergency}
      />
    </>
  );
};
