import React from 'react';
import { Pill, Apple, ShoppingBag, Truck, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

interface CentralizedCatalogueBarProps {
  activeCategory?: 'all' | 'medicine' | 'fruits_veggies' | 'grocery' | 'supplements';
  onSelectCategory: (category: 'all' | 'medicine' | 'fruits_veggies' | 'grocery') => void;
  onTrackDeliveries?: () => void;
  title?: string;
  subtitle?: string;
}

export const CentralizedCatalogueBar: React.FC<CentralizedCatalogueBarProps> = ({
  activeCategory,
  onSelectCategory,
  onTrackDeliveries,
  title = 'Doorstep Prescriptions & Daily Fresh Groceries',
  subtitle = 'Order certified pharmacy medicines and fresh farm essentials directly to your senior home.',
}) => {
  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-2xs transition-colors">
      <div className="text-center max-w-2xl mx-auto mb-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/80 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-[10px] font-semibold uppercase tracking-wider mb-1">
          <Sparkles className="h-3 w-3 text-teal-600 dark:text-teal-400" />
          <span>Care Express Courier</span>
        </div>
        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
          {title}
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 font-normal mt-0.5">
          {subtitle}
        </p>
      </div>

      {/* Centered Action Buttons */}
      <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-2.5">
        {/* Button 1: Prescription Medicines */}
        <button
          type="button"
          id="btnCentralizedPrescriptions"
          onClick={() => onSelectCategory('medicine')}
          className={`px-3.5 py-2 rounded-lg font-semibold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer border shadow-2xs ${
            activeCategory === 'medicine'
              ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
              : 'bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-750'
          }`}
        >
          <div className="w-6 h-6 rounded-md bg-teal-500/15 flex items-center justify-center flex-shrink-0">
            <Pill className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="text-left">
            <span className="block leading-tight">Prescriptions</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-normal">Dolo, BP, Sugar</span>
          </div>
        </button>

        {/* Button 2: Fresh Tender Fruits & Veggies */}
        <button
          type="button"
          id="btnCentralizedFreshGroceries"
          onClick={() => onSelectCategory('fruits_veggies')}
          className={`px-3.5 py-2 rounded-lg font-semibold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer border shadow-2xs ${
            activeCategory === 'fruits_veggies'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : 'bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-750'
          }`}
        >
          <div className="w-6 h-6 rounded-md bg-emerald-500/15 flex items-center justify-center flex-shrink-0">
            <Apple className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-left">
            <span className="block leading-tight">Fresh Fruits</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-normal">Coconut, Papaya</span>
          </div>
        </button>

        {/* Button 3: Daily Fresh Groceries & Milk */}
        <button
          type="button"
          id="btnCentralizedDailyGroceries"
          onClick={() => onSelectCategory('grocery')}
          className={`px-3.5 py-2 rounded-lg font-semibold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer border shadow-2xs ${
            activeCategory === 'grocery'
              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
              : 'bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-750'
          }`}
        >
          <div className="w-6 h-6 rounded-md bg-amber-500/15 flex items-center justify-center flex-shrink-0">
            <ShoppingBag className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-left">
            <span className="block leading-tight">Daily Groceries</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-normal">Milk, Oats, Honey</span>
          </div>
        </button>

        {/* Button 4: Track Active Deliveries */}
        {onTrackDeliveries && (
          <button
            type="button"
            id="btnCentralizedTrackDeliveries"
            onClick={onTrackDeliveries}
            className="px-3.5 py-2 rounded-lg font-semibold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer border shadow-2xs bg-slate-50 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-750"
          >
            <div className="w-6 h-6 rounded-md bg-slate-500/15 flex items-center justify-center flex-shrink-0">
              <Truck className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300" />
            </div>
            <div className="text-left">
              <span className="block leading-tight">Track Delivery</span>
              <span className="text-[10px] font-medium text-teal-600 dark:text-teal-400 block">Sister Sunita En-Route</span>
            </div>
          </button>
        )}
      </div>
    </div>
  );
};
