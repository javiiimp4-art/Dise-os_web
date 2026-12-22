import React, { useState } from 'react';
import { Tag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface PromoCodeBoxProps {
  email?: string;
}

export function PromoCodeBox({ email }: PromoCodeBoxProps) {
  const {
    appliedDiscount,
    promoLoading,
    promoError,
    promoMessage,
    applyPromoCode,
    removePromoCode,
    clearPromoFeedback,
  } = useStore();
  const [inputCode, setInputCode] = useState('');

  const handleApply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const ok = await applyPromoCode(inputCode, email);
    if (ok) {
      setInputCode('');
    }
  };

  return (
    <div className="space-y-2" data-testid="promo-code-box">
      {appliedDiscount ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Tag className="w-3.5 h-3.5 text-white shrink-0" />
            <span className="font-mono text-xs font-semibold tracking-wider text-white truncate">
              {appliedDiscount.code}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void removePromoCode()}
            aria-label="Quitar código de descuento"
            className="text-xs text-white/60 hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Quitar</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={inputCode}
            onChange={(e) => {
              setInputCode(e.target.value);
              if (promoError || promoMessage) clearPromoFeedback();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleApply();
              }
            }}
            placeholder="Código de descuento"
            aria-label="Código de descuento"
            data-testid="promo-code-input"
            className="flex-1 min-w-0 h-10 px-3 rounded-xl text-xs sm:text-sm bg-[#141418] text-white placeholder:text-white/35 border border-white/15 uppercase tracking-wide focus:outline-none focus:border-white/50"
          />
          <button
            type="button"
            onClick={() => void handleApply()}
            disabled={promoLoading || !inputCode.trim()}
            data-testid="promo-code-apply"
            className="h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold border border-white/20 bg-white/[0.06] text-white hover:bg-white hover:text-[#0A0A0A] disabled:opacity-40 transition-colors shrink-0"
          >
            {promoLoading ? 'Validando...' : 'Aplicar'}
          </button>
        </div>
      )}

      {promoError && (
        <p
          data-testid="promo-code-error"
          className="text-xs text-[#FF8A7A]"
        >
          {promoError}
        </p>
      )}
      {promoMessage && !promoError && (
        <p
          data-testid="promo-code-success"
          className="text-xs text-white/75"
        >
          {promoMessage}
        </p>
      )}
    </div>
  );
}
