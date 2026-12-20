// components/account/address/AddressFormDialouge.tsx
'use client';

import React, { useState, useRef, useCallback } from 'react';
import {
  X, Loader2, MapPin, Navigation, CheckCircle2, AlertCircle, Info
} from 'lucide-react';
import { useLanguage } from '@/providers/LanguageProvider';

interface AddressFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => Promise<void>;
}

// ── Nominatim reverse-geocode response shape (subset) ──
interface NominatimResult {
  display_name: string;
  address: {
    house_number?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    village?: string;
    town?: string;
    city?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country?: string;
    country_code?: string;
  };
}

type LocateState = 'idle' | 'requesting' | 'geocoding' | 'done' | 'error';

// ── Helper: pick best Indian city name from Nominatim address ──
function pickCity(a: NominatimResult['address']): string {
  return a.city || a.town || a.village || a.suburb || a.county || '';
}

// ── Helper: build line 1 from Nominatim fields ──
function buildLine1(a: NominatimResult['address']): string {
  const parts = [a.house_number, a.road].filter(Boolean);
  return parts.join(', ');
}

// ── Helper: build line 2 (landmark / area) ──
function buildLine2(a: NominatimResult['address']): string {
  const parts = [a.neighbourhood, a.suburb].filter(Boolean);
  return parts.join(', ');
}

export default function AddressFormDialog({ isOpen, onClose, onSubmit }: AddressFormDialogProps) {
  const { t } = useLanguage();
  const formRef = useRef<HTMLFormElement>(null);

  const [isLoading, setIsLoading]     = useState(false);
  const [locateState, setLocateState] = useState<LocateState>('idle');
  const [locateError, setLocateError] = useState<string | null>(null);
  const [locateAccuracy, setLocateAccuracy] = useState<number | null>(null);

  // Stored coordinates — sent alongside the address payload
  const latRef = useRef<number | null>(null);
  const lngRef = useRef<number | null>(null);

  // ── Set a form field value by name ──
  const setField = useCallback((name: string, value: string) => {
    const el = formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
    if (el) {
      el.value = value;
      // Trigger React synthetic event so controlled inputs update if used
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, []);

  // ── Main "Locate Me" handler ──
  const handleLocateMe = useCallback(async () => {
    setLocateState('requesting');
    setLocateError(null);
    latRef.current = null;
    lngRef.current = null;

    if (!navigator.geolocation) {
      setLocateError(t('Your browser does not support location access.'));
      setLocateState('error');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        latRef.current = latitude;
        lngRef.current = longitude;
        setLocateAccuracy(Math.round(accuracy));
        setLocateState('geocoding');

        try {
          // OpenStreetMap Nominatim — free, no API key, rate limit: 1 req/s
          const url =
            `https://nominatim.openstreetmap.org/reverse` +
            `?format=json&lat=${latitude}&lon=${longitude}` +
            `&addressdetails=1&accept-language=en`;

          const res = await fetch(url, {
            headers: {
              // Nominatim policy: include a descriptive User-Agent
              'User-Agent': 'ShriAyurved-AddressForm/1.0 (delivery routing)',
            },
          });

          if (!res.ok) throw new Error(`Nominatim returned ${res.status}`);

          const data: NominatimResult = await res.json();
          const a = data.address;

          // Auto-fill form fields
          setField('line1',      buildLine1(a) || data.display_name.split(',')[0] || '');
          setField('line2',      buildLine2(a));
          setField('city',       pickCity(a));
          setField('state',      a.state || '');
          setField('postalCode', a.postcode || '');
          setField('country',    a.country || 'India');

          setLocateState('done');
        } catch (err: any) {
          // Reverse geocode failed — coordinates are still stored
          setLocateError(
            t('Location found but address lookup failed. Please fill in the fields.')
          );
          setLocateState('error');
        }
      },
      (err) => {
        const messages: Record<number, string> = {
          1: t('Location permission denied. Please allow location access and try again.'),
          2: t('Location unavailable. Check your device settings.'),
          3: t('Location request timed out. Please try again.'),
        };
        setLocateError(messages[err.code] || t('Could not get your location.'));
        setLocateState('error');
      },
      {
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 60_000,          // accept cached position up to 60 s old
      }
    );
  }, [t, setField]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());

    try {
      await onSubmit({
        ...data,
        isDefault: formData.get('isDefault') === 'true',
        // Always send coords if we have them — backend stores them, delivery app reads them
        latitude:  latRef.current  ?? undefined,
        longitude: lngRef.current ?? undefined,
      });
      onClose();
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const isLocating = locateState === 'requesting' || locateState === 'geocoding';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-label={t('Add delivery address')}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#1A1A1A]/40 backdrop-blur-sm" onClick={!isLoading ? onClose : undefined} />

      {/* Modal */}
      <div className="relative bg-white border border-[#EAE3D2] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col text-left animate-scale-in max-h-[95vh]">

        {/* Header */}
        <div className="bg-[#1B3B2B] px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="font-serif text-lg font-medium text-[#FCFAF7]">{t('Add delivery address')}</h3>
            <p className="text-[11px] text-[#EAE3D2]/70 mt-0.5">{t('Used for delivery and shown to your delivery agent.')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="text-[#FCFAF7]/70 hover:text-[#FCFAF7] p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            aria-label={t('Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ── Locate Me strip ── */}
        <div className="border-b border-[#EAE3D2] px-6 py-3 bg-[#FAF8F3] flex-shrink-0">
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={isLocating || isLoading}
            className={`
              w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl
              text-xs font-bold uppercase tracking-wider transition-all duration-200
              ${isLocating
                ? 'bg-[#1B3B2B]/10 text-[#1B3B2B] cursor-wait'
                : locateState === 'done'
                  ? 'bg-[#1F5E3B]/10 text-[#1F5E3B] border border-[#1F5E3B]/30'
                  : 'bg-[#1B3B2B] text-[#FCFAF7] hover:bg-[#1F5E3B] hover:shadow-md hover:-translate-y-0.5'}
            `}
          >
            {isLocating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {locateState === 'requesting'
                    ? t('Getting your location…')
                    : t('Looking up address…')}
                </span>
              </>
            ) : locateState === 'done' ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>{t('Location found — fields filled')}</span>
              </>
            ) : (
              <>
                <Navigation className="h-4 w-4" />
                <span>{t('Locate me — auto-fill address')}</span>
              </>
            )}
          </button>

          {/* Accuracy indicator */}
          {locateState === 'done' && locateAccuracy !== null && (
            <p className="mt-2 text-center text-[10px] text-[#7C7467] flex items-center justify-center gap-1">
              <MapPin className="h-3 w-3 text-[#1F5E3B]" />
              {t('GPS accuracy')}: ±{locateAccuracy} m
              {locateAccuracy <= 20
                ? ' — ' + t('Excellent')
                : locateAccuracy <= 100
                  ? ' — ' + t('Good')
                  : ' — ' + t('Approximate — please verify')}
            </p>
          )}

          {/* Error state */}
          {locateState === 'error' && locateError && (
            <div className="mt-2 flex items-start gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800">
              <AlertCircle className="h-3.5 w-3.5 flex-shrink-0 mt-0.5 text-amber-600" />
              <span>{locateError}</span>
            </div>
          )}

          {/* Info about why we ask */}
          {locateState === 'idle' && (
            <p className="mt-2 text-center text-[10px] text-[#A39785] flex items-center justify-center gap-1">
              <Info className="h-3 w-3" />
              {t('Used to auto-fill your address and help your delivery agent find you.')}
            </p>
          )}
        </div>

        {/* Form */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="p-6 space-y-4 overflow-y-auto flex-1"
        >
          {/* Full name + Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('Full name')} name="fullName" type="text" placeholder="Ramesh Kumar" required />
            <Field label={t('Phone number')} name="phone" type="tel" placeholder="+91 98765 43210" required />
          </div>

          {/* Line 1 */}
          <Field
            label={t('Address line 1')}
            name="line1"
            type="text"
            placeholder={t('House / flat, building, street')}
            required
            hint={locateState === 'done' ? t('Auto-filled — verify and add flat/room number if needed') : undefined}
          />

          {/* Line 2 */}
          <Field
            label={t('Landmark / area (optional)')}
            name="line2"
            type="text"
            placeholder={t('Near railway station, opposite park…')}
          />

          {/* City + State */}
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('City')} name="city" type="text" placeholder="Mumbai" required />
            <Field label={t('State')} name="state" type="text" placeholder="Maharashtra" required />
          </div>

          {/* Postal + Country */}
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('Postal code')} name="postalCode" type="text" placeholder="400001" required mono />
            <Field label={t('Country')} name="country" type="text" placeholder="India" required defaultValue="India" />
          </div>

          {/* Default checkbox */}
          <div className="flex items-center gap-2 pt-1">
            <input
              id="isDefault"
              name="isDefault"
              type="checkbox"
              value="true"
              className="w-4 h-4 rounded text-[#1B3B2B] border-[#EAE3D2] accent-[#1B3B2B]"
            />
            <label htmlFor="isDefault" className="text-xs text-[#7C7467] font-medium select-none cursor-pointer">
              {t('Set as my default delivery address')}
            </label>
          </div>

          {/* Hidden lat/lng — values populated by Locate Me, read in handleSubmit via refs */}
          {/* We use refs instead of hidden inputs to avoid exposing them in FormData accidentally */}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-[#EAE3D2]/60">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2.5 text-xs font-bold text-[#7C7467] uppercase tracking-wider hover:bg-[#1B3B2B]/5 rounded-xl transition-colors"
            >
              {t('Cancel')}
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-6 py-2.5 bg-[#1B3B2B] text-[#FCFAF7] text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-[#1F5E3B] transition-all flex items-center gap-2 disabled:opacity-60"
            >
              {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t('Save address')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Reusable field row ──
function Field({
  label, name, type, placeholder, required, mono, hint, defaultValue,
}: {
  label: string;
  name: string;
  type: string;
  placeholder?: string;
  required?: boolean;
  mono?: boolean;
  hint?: string;
  defaultValue?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={name} className="text-[11px] font-bold text-[#1B3B2B] uppercase tracking-wider block">
        {label}
        {required && <span className="text-[#C89B3C] ml-0.5">*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        required={required}
        defaultValue={defaultValue}
        className={`
          w-full px-3 py-2.5 border border-[#EAE3D2] rounded-xl text-sm text-[#1A1A1A]
          focus:outline-none focus:border-[#1B3B2B] focus:shadow-[0_0_0_3px_rgba(27,59,43,0.08)]
          bg-[#FCFAF7]/50 placeholder-[#A39785] transition-all
          ${mono ? 'font-mono tracking-wider' : ''}
        `}
      />
      {hint && (
        <p className="text-[10px] text-[#1F5E3B] flex items-center gap-1 mt-0.5">
          <CheckCircle2 className="h-3 w-3" />
          {hint}
        </p>
      )}
    </div>
  );
}
