// components/product/product-card.tsx
'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart, ShoppingBag, AlertCircle, Star, Eye, Check, Zap } from 'lucide-react';
import { Product } from '../../types/product';
import { useWishlist } from '@/hooks/useWishlist';
import { useAuthContext } from '@/providers/AuthProviders';
import { useCart } from '@/providers/CartProvider';
import { toast } from 'sonner';
import { useClickAnimation } from '@/hooks/useClickAnimation';

interface ProductCardProps {
  product: Product;
  /** Stagger index for entrance animation delay */
  index?: number;
}

export default function ProductCard({ product, index = 0 }: ProductCardProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuthContext();
  const wishlist = useWishlist();
  const { addToCart, addingToCart } = useCart();
  const { burst, iconAnim } = useClickAnimation();

  const [justAdded, setJustAdded]       = useState(false);
  const [showSuccessRing, setRing]      = useState(false);
  const [sweepActive, setSweepActive]   = useState(false);
  const [isHovered, setIsHovered]       = useState(false);

  // DOM refs
  const cardRef      = useRef<HTMLElement>(null);
  const cartBtnRef   = useRef<HTMLButtonElement>(null);
  const cartIconRef  = useRef<HTMLSpanElement>(null);
  const heartBtnRef  = useRef<HTMLButtonElement>(null);
  const heartIconRef = useRef<HTMLSpanElement>(null);
  const imgWrapRef   = useRef<HTMLDivElement>(null);

  const variantId    = product.variants?.[0]?.id;
  const savedItem    = wishlist.items.find(i => i.productId === product.id);
  const isWishlisted = !!savedItem;

  // ── 3D tilt on mouse move ──
  const onMouseMove = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x    = (e.clientX - rect.left) / rect.width  - 0.5;
    const y    = (e.clientY - rect.top)  / rect.height - 0.5;
    el.style.transform = `perspective(900px) rotateX(${-y * 9}deg) rotateY(${x * 9}deg) scale(1.025) translateZ(0)`;
    el.style.transition = 'transform 0.07s ease-out';

    // Image parallax — moves opposite to tilt
    if (imgWrapRef.current) {
      const img = imgWrapRef.current.querySelector('img') as HTMLElement | null;
      if (img) {
        img.style.transform = `scale(1.08) translate(${x * 8}px, ${y * 8}px)`;
        img.style.transition = 'transform 0.07s ease-out';
      }
    }
  }, []);

  const onMouseEnter = useCallback(() => {
    setIsHovered(true);
    // Trigger image sweep shimmer
    setSweepActive(true);
    setTimeout(() => setSweepActive(false), 900);
  }, []);

  const onMouseLeave = useCallback(() => {
    setIsHovered(false);
    const el = cardRef.current;
    if (el) {
      el.style.transform = 'perspective(900px) rotateX(0) rotateY(0) scale(1) translateZ(0)';
      el.style.transition = 'transform 0.45s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    if (imgWrapRef.current) {
      const img = imgWrapRef.current.querySelector('img') as HTMLElement | null;
      if (img) {
        img.style.transform = 'scale(1.04) translate(0, 0)';
        img.style.transition = 'transform 0.45s cubic-bezier(0.4, 0, 0.2, 1)';
      }
    }
  }, []);

  // ── Wishlist ──
  const toggleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!isAuthenticated) {
      router.push(`/login?redirectTo=/products/${product.slug}`);
      return;
    }
    // 3D heart animation
    if (heartIconRef.current) iconAnim(heartIconRef.current, 'heart');
    burst(heartBtnRef.current, 'saffron', 10);
    if (heartBtnRef.current) {
      heartBtnRef.current.classList.add('pressing');
      setTimeout(() => heartBtnRef.current?.classList.remove('pressing'), 200);
    }
    try {
      if (savedItem) {
        await wishlist.removeItemAsync({ productId: product.id, variantId: savedItem.variantId });
        toast.success('Removed from wishlist');
      } else {
        if (!variantId) { toast.error('No variant available'); return; }
        await wishlist.addItemAsync({ productId: product.id, variantId });
        toast.success('Added to wishlist ♥');
      }
    } catch (err: any) { toast.error(err?.message || 'Could not update wishlist'); }
  };

  // ── Add to cart ──
  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (!isAuthenticated) {
      router.push(`/login?redirectTo=/products/${product.slug}`);
      return;
    }
    if (stockConfig.isOutOfStock || !!addingToCart) return;

    // 3D effects
    if (cartIconRef.current) iconAnim(cartIconRef.current, 'cart');
    burst(cartBtnRef.current, 'green', 14);
    if (cartBtnRef.current) {
      cartBtnRef.current.classList.add('pressing');
      setTimeout(() => cartBtnRef.current?.classList.remove('pressing'), 220);
    }
    // Success ring
    setRing(true);
    setTimeout(() => setRing(false), 600);

    try {
      await addToCart(variantId || product.id, 1);
      setJustAdded(true);
      if (cartBtnRef.current) {
        cartBtnRef.current.classList.add('glow-burst-green');
        setTimeout(() => cartBtnRef.current?.classList.remove('glow-burst-green'), 600);
      }
      toast.success(`${product.name} added to cart`);
      setTimeout(() => setJustAdded(false), 2500);
    } catch (err: any) { toast.error(err?.message || 'Could not add to cart'); }
  };

  // ── Derived values ──
  const stock        = (product.inventory?.stock ?? 0) - ((product.inventory as any)?.reserved ?? 0);
  const stockConfig  = stock <= 0
    ? { label: 'Out of Stock', isOutOfStock: true, isLow: false }
    : stock <= 10
      ? { label: `Only ${stock} left`, isOutOfStock: false, isLow: true }
      : { label: 'In Stock', isOutOfStock: false, isLow: false };

  const price        = Number(product.price) || 0;
  const comparePrice = Number(product.comparePrice) || 0;
  const hasDiscount  = comparePrice > price;
  const discountPct  = hasDiscount ? Math.round(((comparePrice - price) / comparePrice) * 100) : 0;
  const savings      = hasDiscount ? comparePrice - price : 0;
  const primaryImage = product.images?.[0]?.url;
  const productSlug  = product.slug || product.id;

  // Staggered entrance delay
  const enterDelay = Math.min(index * 70, 500);

  return (
    <article
      ref={cardRef}
      onMouseMove={onMouseMove}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="group relative flex flex-col card-enter"
      style={{
        animationDelay: `${enterDelay}ms`,
        borderRadius: '24px',
        overflow: 'hidden',
        background: 'rgba(255,255,255,0.78)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255,255,255,0.90)',
        boxShadow: '0 4px 20px rgba(36,75,53,0.05), inset 0 1px 0 rgba(255,255,255,0.95)',
        willChange: 'transform',
        transformStyle: 'preserve-3d',
      }}
    >
      {/* ── Hover border glow ── */}
      <div
        className="absolute inset-0 rounded-3xl pointer-events-none transition-opacity duration-400"
        style={{
          opacity: isHovered ? 1 : 0,
          background: 'linear-gradient(135deg, rgba(214,154,56,0.08), rgba(36,75,53,0.06))',
          border: '1px solid rgba(214,154,56,0.22)',
        }}
      />

      {/* ── Discount badge — pops in with animation ── */}
      {hasDiscount && (
        <div className="absolute top-3 left-3 z-20 badge-pop">
          <span
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[9px] font-bold uppercase text-white shadow-md"
            style={{ background: 'linear-gradient(135deg, #244B35, #3D7A56)' }}
          >
            <Zap className="w-2.5 h-2.5" />
            -{discountPct}%
          </span>
        </div>
      )}
      {product.purityBadge && (
        <div className="absolute top-3 left-3 z-20 badge-pop" style={{ animationDelay: '0.2s', top: hasDiscount ? '52px' : '12px' }}>
          <span className="px-2.5 py-1 rounded-full text-[9px] font-bold border border-[#D69A38] text-[#D69A38]"
            style={{ background: 'rgba(214,154,56,0.10)', backdropFilter: 'blur(8px)' }}>
            {product.purityBadge}
          </span>
        </div>
      )}

      {/* ── Wishlist button ── */}
      <button
        ref={heartBtnRef}
        type="button"
        onClick={toggleWishlist}
        disabled={wishlist.isAdding || wishlist.isRemoving}
        aria-pressed={isWishlisted}
        aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
        className="absolute top-3 right-3 z-20 p-2.5 rounded-full btn-3d overflow-hidden transition-all duration-200"
        style={isWishlisted
          ? { background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', boxShadow: '0 4px 0 rgba(239,68,68,0.2)' }
          : { background: 'rgba(248,245,236,0.92)', border: '1px solid rgba(237,232,216,0.80)', backdropFilter: 'blur(12px)', boxShadow: '0 4px 0 rgba(0,0,0,0.08)' }
        }
      >
        <span ref={heartIconRef} className="inline-flex">
          <Heart className={`w-4 h-4 transition-all duration-300 ${isWishlisted ? 'fill-red-500 text-red-500 scale-110' : 'text-[#6B6F66]'}`} />
        </span>
      </button>

      {/* ── Product image with parallax + sweep ── */}
      <Link
        href={`/products/${productSlug}`}
        className="block relative flex-shrink-0"
        style={{ aspectRatio: '4/3.2', overflow: 'hidden', background: 'linear-gradient(135deg, #FDFBF6 0%, #EDE8D8 100%)' }}
        tabIndex={-1}
        aria-hidden
      >
        <div
          ref={imgWrapRef}
          className={`product-img-sweep w-full h-full ${sweepActive ? 'sweep-active' : ''}`}
        >
          {primaryImage ? (
            <img
              src={primaryImage}
              alt={product.images?.[0]?.alt || product.name}
              loading="lazy"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: 'scale(1.04)',
                transition: 'transform 0.65s cubic-bezier(0.4, 0, 0.2, 1), filter 0.4s ease',
              }}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2" style={{ color: '#EDE8D8' }}>
              <ShoppingBag className="w-10 h-10 stroke-[1]" />
              <span className="text-[9px] uppercase tracking-widest text-[#C8C0B0]">No Image</span>
            </div>
          )}
        </div>

        {/* View overlay */}
        <div
          className="absolute inset-0 flex items-center justify-center transition-all duration-350"
          style={{ opacity: isHovered ? 1 : 0, background: 'rgba(36,75,53,0.10)' }}
        >
          <span
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl text-[11px] font-bold text-[#292B27]"
            style={{
              background: 'rgba(248,245,236,0.92)',
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(255,255,255,0.80)',
              boxShadow: '0 4px 16px rgba(36,75,53,0.12)',
              transform: isHovered ? 'translateY(0) scale(1)' : 'translateY(6px) scale(0.95)',
              transition: 'transform 0.3s cubic-bezier(0.34, 1.2, 0.64, 1)',
            }}
          >
            <Eye className="w-3.5 h-3.5 text-[#D69A38]" />
            View Details
          </span>
        </div>
      </Link>

      {/* ── Info panel ── */}
      <div className="flex flex-col flex-grow p-4 gap-2 relative">

        {/* Category tag */}
        <span className="tag-slide text-[9px] font-bold uppercase tracking-[0.22em] text-[#D69A38] block">
          {product.category?.name || 'Product'}
        </span>

        {/* Product name with animated underline */}
        <Link href={`/products/${productSlug}`} className="focus-visible:outline-2 focus-visible:outline-[#D69A38] rounded">
          <h3 className="font-serif font-semibold text-[16px] leading-snug line-clamp-2 transition-colors duration-200"
            style={{ color: isHovered ? '#244B35' : '#292B27' }}>
            <span className="product-name-hover">{product.name}</span>
          </h3>
        </Link>

        {/* Sanskrit / Hindi name */}
        {(product.sanskritName || product.hindiName) && (
          <p className="text-[11px] text-[#6B6F66] flex items-center gap-1.5">
            {product.sanskritName && <span className="italic text-[#244B35] font-medium">{product.sanskritName}</span>}
            {product.sanskritName && product.hindiName && <span className="text-[#EDE8D8]">·</span>}
            {product.hindiName && <span>{product.hindiName}</span>}
          </p>
        )}

        {/* Stars — individually animated */}
        <div className="flex items-center gap-1.5">
          <div className="flex">
            {[...Array(5)].map((_, i) => (
              <Star key={i} className="w-3 h-3 fill-[#D69A38] text-[#D69A38] star-fill" />
            ))}
          </div>
          <span className="text-[11px] font-bold text-[#292B27]">{product.rating || '4.8'}</span>
          <span className="text-[#EDE8D8] text-xs">·</span>
          <span className="text-[11px] text-[#9A7458]">({product.reviewsCount ?? 0})</span>
        </div>

        {/* Stock status */}
        {stockConfig.isLow ? (
          <span
            className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#D69A38] self-start px-2.5 py-1 rounded-full stock-low-pulse"
            style={{ background: 'rgba(214,154,56,0.10)', border: '1px solid rgba(214,154,56,0.25)' }}
          >
            <AlertCircle className="w-3 h-3" /> {stockConfig.label}
          </span>
        ) : stockConfig.isOutOfStock ? (
          <span className="text-[10px] font-bold text-[#9A7458] self-start px-2.5 py-1 rounded-full"
            style={{ background: 'rgba(154,116,88,0.08)', border: '1px solid rgba(154,116,88,0.15)' }}>
            Out of Stock
          </span>
        ) : null}

        {/* ── Price + Add to Cart ── */}
        <div className="mt-auto pt-3 border-t flex items-end justify-between gap-3" style={{ borderColor: 'rgba(237,232,216,0.60)' }}>

          <div className="flex flex-col">
            {hasDiscount && (
              <span className="text-[10px] text-[#9A7458] line-through font-mono">
                ₹{comparePrice.toLocaleString('en-IN')}
              </span>
            )}
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-bold text-[18px] text-[#292B27] font-mono leading-none">
                ₹{price.toLocaleString('en-IN')}
              </span>
              {hasDiscount && (
                <span
                  className="text-[9px] font-bold px-1.5 py-0.5 rounded-lg badge-pop"
                  style={{ background: 'rgba(36,75,53,0.08)', color: '#244B35', animationDelay: '0.3s' }}
                >
                  Save ₹{savings.toLocaleString('en-IN')}
                </span>
              )}
            </div>
            {product.deliveryBadge && (
              <span className="text-[10px] text-[#557A46] font-semibold mt-0.5">✓ {product.deliveryBadge}</span>
            )}
          </div>

          {/* ── Add to Cart — glass saffron style ── */}
          <div className="relative flex-shrink-0">
            {showSuccessRing && <span className="success-ring" style={{ borderColor: '#D69A38' }} />}

            <button
              ref={cartBtnRef}
              type="button"
              onClick={handleAddToCart}
              disabled={stockConfig.isOutOfStock || !!addingToCart}
              aria-label={`Add ${product.name} to cart`}
              className="relative overflow-hidden flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 btn-3d shimmer-btn"
              style={
                stockConfig.isOutOfStock
                  ? {
                      padding: '10px 16px',
                      borderRadius: '20px',
                      background: 'rgba(237,232,216,0.50)',
                      border: '1px solid rgba(237,232,216,0.80)',
                      color: '#B8AFA0',
                      fontSize: '11px',
                      fontWeight: '700',
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      boxShadow: 'none',
                    }
                  : justAdded
                    ? {
                        padding: '10px 16px',
                        borderRadius: '20px',
                        background: 'linear-gradient(135deg, #244B35 0%, #3D7A56 100%)',
                        border: '1px solid rgba(85,122,70,0.40)',
                        color: '#F8F5EC',
                        fontSize: '11px',
                        fontWeight: '700',
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        boxShadow: '0 4px 0 #162B1E, 0 6px 24px rgba(36,75,53,0.40)',
                      }
                    : {
                        padding: '10px 16px',
                        borderRadius: '20px',
                        background: 'linear-gradient(135deg, #C8882A 0%, #D69A38 50%, #E8B84B 100%)',
                        border: '1px solid rgba(214,154,56,0.50)',
                        color: '#1A3426',
                        fontSize: '11px',
                        fontWeight: '700',
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        boxShadow: '0 4px 0 #9A6A1A, 0 6px 20px rgba(214,154,56,0.35)',
                      }
              }
            >
              {/* Top gloss line */}
              <span className="absolute inset-x-0 top-0 h-px pointer-events-none"
                style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.50), transparent)' }} />
              {/* Bottom depth edge */}
              <span className="absolute inset-x-0 bottom-0 h-1.5 pointer-events-none"
                style={{ background: 'rgba(0,0,0,0.10)', borderRadius: '0 0 20px 20px' }} />

              <span ref={cartIconRef} className="inline-flex">
                {justAdded
                  ? <Check className="w-3.5 h-3.5 success-bounce" />
                  : <ShoppingBag className="w-3.5 h-3.5" />
                }
              </span>
              <span className="whitespace-nowrap relative">
                {justAdded ? 'Added!' : stockConfig.isOutOfStock ? 'Sold Out' : 'Add to Cart'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
