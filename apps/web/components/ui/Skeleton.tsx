// components/ui/Skeleton.tsx
// Base shimmer skeleton primitive — matches brand palette

import React from 'react';
import { cn } from '@/lib/utils';

interface SkeletonProps {
  className?: string;
  /** rounded-full for circular avatars, default is rounded-xl */
  round?: boolean;
}

export function Skeleton({ className, round }: SkeletonProps) {
  return (
    <div
      className={cn(
        'animate-pulse bg-gradient-to-r from-[#EAE3D2] via-[#F5F0E8] to-[#EAE3D2] bg-[length:200%_100%]',
        round ? 'rounded-full' : 'rounded-xl',
        className
      )}
      style={{ animationDuration: '1.5s', backgroundPosition: '200% 0' }}
      aria-hidden
    />
  );
}

// ─── Product card skeleton — matches components/product/product-card.tsx layout ───
export function ProductCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-[#EAE3D2]/70 overflow-hidden flex flex-col">
      <Skeleton className="aspect-[4/3.5] w-full rounded-none" />
      <div className="p-4 space-y-3 flex-grow">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-3 w-28" />
        {/* Rating row */}
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-10" />
        </div>
        {/* Price + button row */}
        <div className="mt-auto pt-3 border-t border-[#EAE3D2]/60 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-6 w-20" />
          </div>
          <Skeleton className="h-10 w-20 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

// ─── Product listing page skeleton ───
export function ProductListingSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

// ─── Product detail page skeleton ───
export function ProductDetailSkeleton() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 animate-pulse">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 mb-8">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-4" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-4" />
        <Skeleton className="h-3 w-32" />
      </div>

      <div className="grid lg:grid-cols-2 gap-10 lg:gap-16">
        {/* Images */}
        <div className="space-y-3">
          <Skeleton className="aspect-square w-full rounded-2xl" />
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-16 rounded-xl flex-shrink-0" />
            ))}
          </div>
        </div>

        {/* Info */}
        <div className="space-y-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-5/6" />
          <Skeleton className="h-6 w-32" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-20" />
          </div>
          <div className="pt-2 space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          {/* Variant selector */}
          <div className="flex gap-2 pt-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-20 rounded-xl" />)}
          </div>
          {/* Qty + CTA */}
          <div className="flex items-center gap-4 pt-2">
            <Skeleton className="h-12 w-32 rounded-xl" />
            <Skeleton className="h-12 flex-1 rounded-xl" />
          </div>
          {/* Trust badges */}
          <div className="grid grid-cols-3 gap-3 pt-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Cart page skeleton ───
export function CartPageSkeleton() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Skeleton className="h-8 w-48 mb-8" />
      <div className="grid lg:grid-cols-12 gap-8">
        {/* Cart items */}
        <div className="lg:col-span-8 space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-[#EAE3D2] p-4 flex gap-4 items-center">
              <Skeleton className="w-20 h-24 rounded-xl flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-3 w-24" />
                <div className="flex items-center gap-3 pt-1">
                  <Skeleton className="h-9 w-28 rounded-xl" />
                  <Skeleton className="h-9 w-9 rounded-xl" />
                </div>
              </div>
              <Skeleton className="h-6 w-20 flex-shrink-0" />
            </div>
          ))}
        </div>
        {/* Summary */}
        <div className="lg:col-span-4">
          <div className="bg-[#1B3B2B] rounded-2xl p-6 space-y-4">
            <Skeleton className="h-5 w-32 bg-white/10" />
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex justify-between">
                  <Skeleton className="h-3 w-20 bg-white/10" />
                  <Skeleton className="h-3 w-16 bg-white/10" />
                </div>
              ))}
            </div>
            <Skeleton className="h-12 w-full rounded-xl bg-[#C89B3C]/30 mt-4" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Checkout page skeleton ───
export function CheckoutPageSkeleton() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          {/* Address section */}
          <div className="bg-white rounded-2xl border border-[#EAE3D2] p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-[#EAE3D2] pb-3">
              <Skeleton className="w-6 h-6 rounded-full" round />
              <Skeleton className="h-5 w-40" />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
          </div>
          {/* Payment section */}
          <div className="bg-white rounded-2xl border border-[#EAE3D2] p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-[#EAE3D2] pb-3">
              <Skeleton className="w-6 h-6 rounded-full" round />
              <Skeleton className="h-5 w-40" />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Skeleton className="h-20 rounded-xl" />
              <Skeleton className="h-20 rounded-xl" />
            </div>
          </div>
          {/* Items section */}
          <div className="bg-white rounded-2xl border border-[#EAE3D2] p-6 space-y-4">
            <Skeleton className="h-5 w-40 mb-4" />
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center gap-3 py-2">
                <Skeleton className="w-12 h-14 rounded-lg flex-shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </div>
        {/* Order summary */}
        <div className="lg:col-span-5">
          <div className="bg-[#1B3B2B] rounded-2xl p-6 space-y-5">
            <Skeleton className="h-5 w-32 bg-white/10" />
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex justify-between">
                  <Skeleton className="h-3 w-20 bg-white/10" />
                  <Skeleton className="h-3 w-16 bg-white/10" />
                </div>
              ))}
            </div>
            <Skeleton className="h-12 w-full rounded-xl bg-[#C89B3C]/40" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Orders list skeleton ───
export function OrdersListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-2xl border border-[#EAE3D2] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-5 w-36" />
            </div>
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
          <div className="flex items-center gap-3 pt-1">
            {[0, 1].map((j) => (
              <div key={j} className="flex items-center gap-2">
                <Skeleton className="w-10 h-12 rounded-lg" />
                <div className="space-y-1">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#EAE3D2]/60">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Order detail skeleton ───
export function OrderDetailSkeleton() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <Skeleton className="h-9 w-9 rounded-xl" />
        <Skeleton className="h-6 w-32" />
      </div>
      {/* Status card */}
      <Skeleton className="h-32 w-full rounded-2xl" />
      {/* Detail cards */}
      <div className="grid sm:grid-cols-2 gap-5">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
      {/* Items */}
      <div className="bg-white rounded-2xl border border-[#EAE3D2] p-6 space-y-4">
        <Skeleton className="h-5 w-32" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 py-2">
            <Skeleton className="w-12 h-14 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Profile page skeleton ───
export function ProfileSkeleton() {
  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="bg-[#1B3B2B] rounded-2xl p-8 flex flex-col md:flex-row items-center gap-6">
        <Skeleton className="w-24 h-24 rounded-full bg-white/10" round />
        <div className="space-y-3 flex-1">
          <Skeleton className="h-7 w-48 bg-white/10" />
          <Skeleton className="h-4 w-32 bg-white/10" />
        </div>
      </div>
      {/* Detail cards */}
      <div className="grid md:grid-cols-2 gap-6">
        {[0, 1].map((i) => (
          <div key={i} className="bg-white rounded-2xl border border-[#EAE3D2] p-6 space-y-5">
            <div className="flex items-center gap-3 pb-3 border-b border-[#EAE3D2]">
              <Skeleton className="w-9 h-9 rounded-xl" />
              <Skeleton className="h-5 w-32" />
            </div>
            {[0, 1, 2].map((j) => (
              <div key={j} className="flex justify-between items-center py-1.5 border-b border-[#EAE3D2]/40">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Wishlist skeleton (in-page, matches wishlist-skeleton.tsx but upgraded) ───
export function WishlistPageSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-2xl border border-[#EAE3D2] p-3 space-y-3">
          <Skeleton className="aspect-square w-full rounded-xl" />
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-4 w-20" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-9 flex-1 rounded-xl" />
            <Skeleton className="h-9 w-9 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Generic page loading fallback ───
export function PageLoadingFallback() {
  return (
    <div className="flex-1 flex items-center justify-center min-h-[60vh]">
      <div className="text-center space-y-4">
        <div className="relative w-12 h-12 mx-auto">
          <div className="absolute inset-0 border-2 border-[#1F5E3B]/20 border-t-[#1F5E3B] rounded-full animate-spin" />
          <div className="absolute inset-2 bg-[#C89B3C]/20 rounded-full animate-pulse" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#A39785]">Loading…</p>
      </div>
    </div>
  );
}
