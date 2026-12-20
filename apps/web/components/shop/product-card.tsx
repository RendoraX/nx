// apps/web/components/shop/product-card.tsx
'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Star, ShoppingBag, ArrowRight } from 'lucide-react';

interface ProductCardProps {
  product: {
    id: string;
    name: string;
    slug: string;
    description: string;
    price: string | number;
    comparePrice?: string | number | null;
    images: Array<{ id?: string; url: string; [key: string]: any }> | string[];
    inventory?: { stock: number; [key: string]: any } | null;
    rating?: number;
    variants ?: any
  };
  onAddToCart?: (productId: string) => void;
}

export function ProductCard({ product, onAddToCart }: ProductCardProps) {
  const { name, slug, description, price, comparePrice, images, inventory, rating = 5 } = product;
  
  // Normalize Decimal types arriving as string parameters from the database layer
  const parsedPrice = typeof price === 'string' ? parseFloat(price) : price;
  const parsedComparePrice = comparePrice ? (typeof comparePrice === 'string' ? parseFloat(comparePrice) : comparePrice) : null;
  
  const hasDiscount = parsedComparePrice && parsedComparePrice > parsedPrice;
  const discountPercentage = hasDiscount ? Math.round(((parsedComparePrice! - parsedPrice) / parsedComparePrice!) * 100) : 0;
  
  // Map standard inventory schema indicators directly to corporate status
  const inStock = inventory ? inventory.stock > 0 : false;

  // Safely resolve the polymorphic database image structures
  const resolvedImageUrl = images && images.length > 0 
    ? (typeof images[0] === 'string' ? images[0] : images[0]?.url) 
    : '/images/placeholder-apothecary.jpg';

  const handleCartAction = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onAddToCart && inStock) {
      onAddToCart(product.id);
    }
  };

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/80 bg-white/75 shadow-[0_4px_20px_rgba(36,75,53,0.05),inset_0_1px_0_rgba(255,255,255,0.95)] card-enter float-on-hover liquid-card">
      
      {/* Visual Asset Container Panel */}
      <div className="relative aspect-square w-full product-img-wrap bg-gradient-to-br from-[#FDFBF6] to-[#EDE8D8]">
        {hasDiscount && (
          <div className="absolute top-3 left-3 z-10 px-2.5 py-1 text-white text-[9px] font-bold uppercase tracking-widest rounded-full badge-pop">
            Save {discountPercentage}%
          </div>
        )}
        {!inStock && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
            <span className="rounded bg-gray-900 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.15em] text-white">
              Currently unavailable
            </span>
          </div>
        )}
        
        <Link href={`/products/${slug}`} className="block w-full h-full relative">
          <Image
            src={resolvedImageUrl}
            alt={name}
            fill
            sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          />
        </Link>
      </div>

      {/* Product Information Context Array */}
      <div className="p-3 min-[420px]:p-5 flex-1 flex flex-col justify-between space-y-3 min-[420px]:space-y-4">
        <div className="space-y-1.5 text-left">
          {/* Rating Matrix Header */}
          <div className="flex items-center gap-1">
            <div className="flex text-[#C89B3C]">
              {[...Array(5)].map((_, i) => (
                <Star 
                  key={i} 
                  className={`w-3 h-3 ${i < Math.floor(rating) ? 'fill-current' : 'stroke-[1.25]'}`} 
                />
              ))}
            </div>
            <span className="text-[10px] text-gray-400 font-mono mt-0.5">({rating.toFixed(1)})</span>
          </div>

          {/* Core Descriptive Text Identity */}
          <Link href={`/products/${slug}`} className="block group/title">
            <h3 className="text-xs min-[420px]:text-sm font-serif font-bold text-gray-800 group-hover/title:text-[#1F5E3B] transition-colors duration-300 line-clamp-2 min-[420px]:line-clamp-1">
              {name}
            </h3>
          </Link>
          <p className="text-[11px] text-gray-500 font-medium line-clamp-2 leading-relaxed">
            {description}
          </p>
        </div>

        {/* Pricing + Cart footer */}
        <div className="mt-auto pt-3 border-t flex items-end justify-between gap-2"
          style={{ borderColor: 'rgba(237,232,216,0.60)' }}>
          <div className="flex flex-col">
            {hasDiscount && (
              <span className="text-[10px] line-through font-mono" style={{ color: '#9A7458' }}>
                ₹{parsedComparePrice?.toLocaleString('en-IN')}
              </span>
            )}
            <span className="text-[17px] font-bold font-mono" style={{ color: '#292B27' }}>
              ₹{parsedPrice.toLocaleString('en-IN')}
            </span>
          </div>

          {inStock ? (
            <button
              onClick={handleCartAction}
              className="relative overflow-hidden flex items-center gap-1.5 btn-3d shimmer-btn cursor-pointer"
              style={{
                padding: '8px 14px',
                borderRadius: '18px',
                background: 'linear-gradient(135deg, #C8882A 0%, #D69A38 50%, #E8B84B 100%)',
                border: '1px solid rgba(214,154,56,0.45)',
                color: '#1A3426',
                fontSize: '10px',
                fontWeight: '700',
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                boxShadow: '0 3px 0 #9A6A1A, 0 5px 16px rgba(214,154,56,0.30)',
              }}
              title="Add to cart"
            >
              <span className="absolute inset-x-0 top-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)' }} />
              <ShoppingBag className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>Add</span>
              <span className="absolute inset-x-0 bottom-0 h-1"
                style={{ background: 'rgba(0,0,0,0.10)', borderRadius: '0 0 18px 18px' }} />
            </button>
          ) : (
            <Link
              href={`/products/${slug}`}
              className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider transition-colors"
              style={{ color: '#9A7458' }}
            >
              <span>View</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}