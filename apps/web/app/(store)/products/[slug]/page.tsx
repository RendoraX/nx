// apps/web/app/products/[slug]/page.tsx
"use client";

import React, { use, useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { 
  ChevronRight, Star, ShieldCheck, Truck, RefreshCw, 
  Minus, Plus, ShoppingBag, Heart, Share2, Sparkles, 
  ArrowRight, Info, CheckCircle2, Layers, Compass,
  Loader2, AlertCircle
} from "lucide-react";
import { useProductDetails } from "@/hooks/useProductDetails";
import { useCart } from "@/providers/CartProvider";
import { useLanguage } from "@/providers/LanguageProvider";
import { Product } from "@/types/product";
import { useWishlist } from "@/hooks/useWishlist";
import { toast } from "sonner";
import { AnimatedBackground } from "@/components/ui/AnimatedBackground";
import { ProductDetailSkeleton } from "@/components/ui/Skeleton";
import { useClickAnimation } from "@/hooks/useClickAnimation";

interface Variant {
  id: string;
  productId: string;
  size: string;
  sku: string;
  price: string;
  inventory?: {
    id: string;
    stock: number;
    reserved: number;
  };
}

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export default function ProductPage({ params }: ProductPageProps) {
  const { slug } = use(params);
  const { t } = useLanguage();
  const {
    product,
    loading,
    error,
    selectedImage,
    setSelectedImage,
    quantity,
    setQuantity,
  } = useProductDetails(slug);

  const { addToCart, addingToCart, error: cartError } = useCart();

  const [activeTab, setActiveTab] = useState<"description" | "specs" | "reviews">("description");
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState<Variant | null>(null);
  const [addedSuccess, setAddedSuccess] = useState(false);

  // 3D animation refs
  const { burst, iconAnim } = useClickAnimation();
  const cartBtnRef  = useRef<HTMLButtonElement>(null);
  const cartIconRef = useRef<HTMLSpanElement>(null);
  const wishBtnRef  = useRef<HTMLButtonElement>(null);
  const wishIconRef = useRef<HTMLSpanElement>(null);

  const variants: Variant[] = product?.variants || [];

  useEffect(() => {
    if (variants.length > 0 && !selectedVariant) {
      setSelectedVariant(variants[0]);
    }
  }, [variants, selectedVariant]);

  useEffect(() => {
    if (product && (product as any).getRelatedByCategory) {
      setLoadingRelated(true);
      (product as any)
        .getRelatedByCategory(product.categoryId)
        .then((data: Product[]) => setRelatedProducts(data || []))
        .catch(console.error)
        .finally(() => setLoadingRelated(false));
    }
  }, [product]);

  const currentPrice = selectedVariant ? selectedVariant.price : (product?.price || "0");
  const baseComparePrice = product?.comparePrice ? Number(product.comparePrice) : 0;
  const basePrice = product?.price ? Number(product.price) : 0;
  
  const getAvailableStock = () => {
    const targetInventory = selectedVariant?.inventory || product?.inventory;
    if (!targetInventory) return 0;
    return Math.max(0, targetInventory.stock - targetInventory.reserved);
  };
  
  const availableStock = getAvailableStock();
  const wishApi = useWishlist();

  const stockConfig = (() => {
    if (availableStock === 0) {
      return { 
        label: 'Out of Stock', 
        className: 'bg-[#FCFAF7] text-[#7C7467] border-[#EAE3D2]', 
        isAvailable: false 
      };
    }
    if (availableStock < 10) {
      return { 
        label: `Limited: Only ${availableStock} Left`, 
        className: 'bg-[#FCFAF7] text-[#C89B3C] border-[#C89B3C]/30 shadow-sm', 
        isAvailable: true 
      };
    }
    return { 
      label: 'In Stock', 
      className: 'bg-[#FCFAF7] text-[#1F5E3B] border-[#1F5E3B]/20 shadow-sm', 
      isAvailable: true 
    };
  })();

  const discountPercentage = baseComparePrice > basePrice
    ? Math.round(((baseComparePrice - basePrice) / baseComparePrice) * 100)
    : 0;

  const handleAddToCart = async () => {
    if (!product) return;
    // 3D effects
    burst(cartBtnRef.current, 'green', 16);
    if (cartIconRef.current) iconAnim(cartIconRef.current, 'cart');
    if (cartBtnRef.current) {
      cartBtnRef.current.classList.add('pressing');
      setTimeout(() => cartBtnRef.current?.classList.remove('pressing'), 220);
    }
    try {
      const targetId = selectedVariant?.id || product.id;
      await addToCart(targetId, quantity);
      setAddedSuccess(true);
      if (cartBtnRef.current) {
        cartBtnRef.current.classList.add('glow-burst-green');
        setTimeout(() => cartBtnRef.current?.classList.remove('glow-burst-green'), 600);
      }
      setTimeout(() => setAddedSuccess(false), 3000);
    } catch (err) {
      console.error("Failed to add product to cart:", err);
    }
  };

// Updated Wishlist Handler inside ProductPage component
const handleAddToWishlist = async () => {
  if (!product?.id) return;
  // 3D heart animation
  burst(wishBtnRef.current, 'saffron', 10);
  if (wishIconRef.current) iconAnim(wishIconRef.current, 'heart');
  if (wishBtnRef.current) {
    wishBtnRef.current.classList.add('pressing');
    setTimeout(() => wishBtnRef.current?.classList.remove('pressing'), 200);
  }

  const currentProductId = product.id;
  const currentVariantId = selectedVariant?.id;

  try {
    if (wishApi.isInWishlist(currentProductId, currentVariantId)) {
      await wishApi.removeItemAsync({
        productId: currentProductId,
        variantId: currentVariantId || "",
      });
      toast.success("Removed from your wishlist.");
    } else {
      await wishApi.addItemAsync({
        productId: currentProductId,
        variantId: currentVariantId || "",
      });
      toast.success("Saved to your wishlist.");
    }
  } catch (error: any) {
    toast.error(error.message || "Failed to update wishlist.");
  }
};
  if (loading) {
    return <ProductDetailSkeleton />;
  }

  if (error || !product) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-4 text-center">
        <div className="p-8 sm:p-10 bg-[#FCFAF7] border border-[#EAE3D2] rounded-none max-w-md shadow-sm space-y-4">
          <Info className="w-10 h-10 text-[#C89B3C] mx-auto" />
          <h2 className="font-serif text-[#2B2B2B] text-2xl tracking-tight">Product Not Found</h2>
          <p className="text-[#7C7467] text-xs font-mono leading-relaxed">{error || "The requested item could not be retrieved."}</p>
          <Link href="/products" className="inline-flex items-center space-x-2 text-white border border-[#1F5E3B] px-6 py-3 rounded-none text-xs bg-[#1F5E3B] hover:bg-[#154128] transition-all font-mono uppercase tracking-[0.2em] shadow-sm active:scale-95">
            <span>Back to Products </span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-white text-[#2B2B2B] antialiased selection:bg-[#C89B3C]/30 overflow-x-hidden relative">
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none"><AnimatedBackground variant="light" /></div>
      
      {/* Subtle Background Luxe Backdrop Glow */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-gradient-to-b from-[#C89B3C]/5 via-[#1F5E3B]/5 to-transparent blur-3xl pointer-events-none -z-10" />

      {/* Breadcrumb Navigation */}
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 relative z-10">
        <ol className="flex items-center space-x-2 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.15em] text-[#7C7467] overflow-x-auto scrollbar-none pb-1">
          <li className="shrink-0"><Link href="/" className="hover:text-[#1F5E3B] transition-colors">Home</Link></li>
          <ChevronRight className="w-3 h-3 text-[#EAE3D2] shrink-0" />
          <li className="shrink-0"><Link href="/products" className="hover:text-[#1F5E3B] transition-colors">Shop</Link></li>
          <ChevronRight className="w-3 h-3 text-[#EAE3D2] shrink-0" />
          <li className="text-[#2B2B2B] font-semibold truncate max-w-[150px] sm:max-w-[260px]">{product.name}</li>
        </ol>
      </nav>

      {/* Primary Configuration Shell */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-16 items-start">
          
          {/* Left Block: Immersive Visual System */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-6">
            <div className="relative aspect-square w-full rounded-none bg-[#FCFAF7] border border-[#EAE3D2] overflow-hidden group flex items-center justify-center shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]">
              
              {/* Luxury HUD Overlay */}
              <div className="absolute inset-x-0 top-0 p-4 sm:p-6 flex justify-between items-center pointer-events-none z-20">
                {discountPercentage > 0 && (
                  <span className="bg-[#1F5E3B] text-white text-[9px] sm:text-[10px] font-bold font-mono tracking-[0.2em] px-3 py-1.5 rounded-none uppercase shadow-md backdrop-blur-md">
                    SAVE {discountPercentage}%
                  </span>
                )}
                <div className="flex space-x-2 ml-auto">
                  {product.purityBadge && (
                    <span className="bg-white/90 backdrop-blur-md border border-[#EAE3D2] text-[#1F5E3B] text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.15em] px-3 py-1.5 rounded-none font-bold flex items-center gap-1.5 shadow-sm">
                      <Compass className="h-3 w-3 text-[#C89B3C]" /> {product.purityBadge}
                    </span>
                  )}
                </div>
              </div>

              {selectedImage ? (
                <Image
                  src={selectedImage}
                  alt={product.name}
                  fill
                  priority
                  className="object-contain p-6 sm:p-12 transform transition-all duration-700 ease-out group-hover:scale-105"
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 40vw"
                />
              ) : (
                <div className="text-[#7C7467] font-mono text-xs uppercase tracking-widest">Image unavailable</div>
              )}
              
              <div className="absolute inset-0 border border-[#EAE3D2] rounded-none pointer-events-none transition-colors duration-500 group-hover:border-[#1F5E3B]/30" />
            </div>

            {/* Micro Thumbnail Stream */}
            {product.images && product.images.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5 sm:gap-4">
                {product.images.map((img) => (
                  <button
                    key={img.id}
                    onClick={() => setSelectedImage(img.url)}
                    className={`relative aspect-square rounded-none bg-[#FCFAF7] border transition-all duration-300 ${
                      selectedImage === img.url
                        ? "border-[#1F5E3B] ring-1 ring-[#1F5E3B] shadow-sm scale-[0.98]"
                        : "border-[#EAE3D2] hover:border-[#C89B3C] hover:scale-[1.02]"
                    }`}
                  >
                    <Image
                      src={img.url}
                      alt={img.alt || product.name}
                      fill
                      className="object-cover p-1.5 sm:p-2"
                      sizes="(max-width: 768px) 20vw, 10vw"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Block: Controls & Purchasing HUD */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-8">
            <div className="space-y-3 sm:space-y-4">
              {/* Category and availability */}
              <div className="flex flex-wrap items-start gap-2">
                <span className="min-w-0 max-w-full truncate text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.2em] text-[#1F5E3B] bg-[#FCFAF7] border border-[#EAE3D2] px-3 py-1 rounded-none font-bold shadow-2xs">
                  {product.category?.name || "Premium Collection"}
                </span>
                <span className={`shrink-0 text-[9px] sm:text-[10px] font-mono uppercase border px-3 py-1 rounded-none tracking-[0.15em] font-semibold transition-all ${stockConfig.className}`}>
                  {stockConfig.label}
                </span>
              </div>

              {/* Title Identity */}
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-serif font-normal text-[#2B2B2B] tracking-tight leading-[1.15]">
                {product.name}
              </h1>

              {/* Engine Metrics Bar */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-4 pt-0.5 text-xs text-[#7C7467] font-mono">
                <div className="flex items-center text-[#C89B3C]">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < Math.round(product.rating || 5) ? "fill-[#C89B3C]" : "text-[#EAE3D2]"
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-xs text-[#2B2B2B] font-bold">{product.rating || "5.0"}</span>
                </div>
                <span className="text-[#EAE3D2]">|</span>
                <span className="text-[11px] hover:text-[#1F5E3B] transition-colors cursor-pointer underline-offset-4 hover:underline">
                  {product.reviewsCount || product.reviews?.length || 0} Reviews
                </span>
              </div>
            </div>

            <hr className="border-[#EAE3D2]/80" />

            {/* High-Precision Pricing Display */}
            <div className="p-5 sm:p-6 rounded-none bg-gradient-to-br from-[#FCFAF7] to-white border border-[#EAE3D2] shadow-sm relative overflow-hidden group">
              <div className="flex items-baseline space-x-3 sm:space-x-4">
                <span className="text-3xl sm:text-4xl font-normal tracking-tight text-[#1F5E3B] font-serif">
                  ₹{Number(currentPrice).toFixed(2)}
                </span>
                {product.comparePrice && Number(product.comparePrice) > Number(currentPrice) && (
                  <span className="text-sm sm:text-base font-mono text-[#7C7467] line-through decoration-red-500/50">
                    ₹{Number(product.comparePrice).toFixed(2)}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[#7C7467] font-mono mt-2 uppercase tracking-[0.15em] flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 bg-[#1F5E3B] rounded-none" /> Quality checked
              </p>
            </div>

            {/* Variant Selector */}
            {variants.length > 0 && (
              <div className="space-y-3">
                <label className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#7C7467] flex items-center justify-between">
                  <span>Choose size</span>
                  <span className="text-[#1F5E3B] text-xs font-bold uppercase tracking-wider">
                    {selectedVariant?.size || "Select a size"}
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {variants.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => {
                        setSelectedVariant(v);
                        setQuantity(1);
                      }}
                      className={`p-3.5 text-xs font-mono border rounded-none transition-all duration-300 text-left flex flex-col justify-between cursor-pointer ${
                        selectedVariant?.id === v.id
                          ? "border-[#1F5E3B] bg-[#1F5E3B]/5 text-[#2B2B2B] ring-1 ring-[#1F5E3B]/20 shadow-xs"
                          : "border-[#EAE3D2] bg-[#FCFAF7] text-[#7C7467] hover:border-[#1F5E3B] hover:text-[#2B2B2B]"
                      }`}
                    >
                      <span className="font-bold tracking-wide block mb-1 text-[#2B2B2B]">{v.size}</span>
                      <div className="flex justify-between items-center w-full text-[10px] text-[#7C7467]">
                        <span className="truncate pr-1">{v.sku}</span>
                        <span className={selectedVariant?.id === v.id ? "text-[#1F5E3B] font-bold shrink-0" : "shrink-0"}>₹{v.price}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity Selector */}
            <div className="space-y-2.5">
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#7C7467]">Quantity</span>
              <div className="flex items-center space-x-4">
                <div className="flex items-center bg-[#FCFAF7] border border-[#EAE3D2] rounded-none p-1">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={!stockConfig.isAvailable || addingToCart}
                    className="p-2 sm:p-2.5 hover:bg-white text-[#7C7467] hover:text-[#2B2B2B] disabled:opacity-20 transition-all cursor-pointer active:scale-95"
                    aria-label="Decrease Quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-12 sm:w-14 text-center text-sm font-mono text-[#2B2B2B] font-bold">
                    {quantity}
                  </span>
                  <button
                    onClick={() => setQuantity(Math.min(availableStock || 99, quantity + 1))}
                    disabled={!stockConfig.isAvailable || quantity >= availableStock || addingToCart}
                    className="p-2 sm:p-2.5 hover:bg-white text-[#7C7467] hover:text-[#2B2B2B] disabled:opacity-20 transition-all cursor-pointer active:scale-95"
                    aria-label="Increase Quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Error Notification */}
            {cartError && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-none text-xs text-red-700 flex items-center gap-2.5 font-mono shadow-xs animate-shake">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                <span>{cartError}</span>
              </div>
            )}

            {/* Success Notification */}
            {addedSuccess && (
              <div className="p-3.5 bg-[#1F5E3B]/10 border border-[#1F5E3B]/30 text-xs text-[#1F5E3B] flex items-center gap-2.5 font-mono shadow-xs">
                <CheckCircle2 className="w-4 h-4 text-[#1F5E3B] flex-shrink-0" />
                <span className="font-medium">Successfully added {quantity} item(s) to your cart!</span>
              </div>
            )}

            {/* Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                ref={cartBtnRef}
                onClick={handleAddToCart}
                disabled={!stockConfig.isAvailable || addingToCart}
                className="flex-1 bg-gradient-to-r from-[#1F5E3B] to-[#154128] text-white font-medium text-xs py-4 px-6 rounded-none transition-all duration-300 shadow-md hover:shadow-lg active:scale-[0.99] flex items-center justify-center space-x-2 disabled:from-zinc-300 disabled:to-zinc-400 disabled:text-zinc-600 disabled:cursor-not-allowed uppercase tracking-[0.2em] font-mono cursor-pointer btn-3d btn-3d-green shimmer-btn"
              >
                {addingToCart ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Adding to Cart...</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    <span>Add To Cart</span>
                  </>
                )}
              </button>

              <div className="flex gap-2.5 shrink-0">
              {/* Wishlist Button */}
<button ref={wishBtnRef}
  className={`p-4 rounded-none border transition-all duration-200 cursor-pointer shadow-2xs active:scale-95
    ${
      wishApi.isInWishlist(product.id, selectedVariant?.id)
        ? "bg-[#1F5E3B] border-[#1F5E3B] text-white"
        : "bg-[#FCFAF7] border-[#EAE3D2] hover:border-[#1F5E3B] hover:bg-white text-[#7C7467] hover:text-[#2B2B2B]"
    }
  `}
  aria-label="Toggle Wishlist"
  disabled={wishApi.isAdding || wishApi.isRemoving}
  onClick={handleAddToWishlist}
>
  <Heart
    className={`w-4 h-4 transition-all ${
      wishApi.isInWishlist(product.id, selectedVariant?.id)
        ? "fill-[#C89B3C] text-[#C89B3C]"
        : "text-[#C89B3C]"
    }`}
  />
</button>
                <button 
                  className="p-4 rounded-none bg-[#FCFAF7] border border-[#EAE3D2] hover:border-[#1F5E3B] hover:bg-white text-[#7C7467] hover:text-[#2B2B2B] transition-all duration-200 cursor-pointer shadow-2xs active:scale-95"
                  aria-label="Share Product"
                >
                  <Share2 className="w-4 h-4 transition-transform" />
                </button>
              </div>
            </div>

            {/* Premium Pipeline Assurance Metrics */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-2 text-center">
              <div className="p-3 sm:p-4 rounded-none bg-[#FCFAF7] border border-[#EAE3D2] shadow-2xs hover:border-[#C89B3C]/50 transition-colors">
                <ShieldCheck className="w-4 h-4 text-[#C89B3C] mx-auto mb-1.5" />
                <span className="block text-[8px] sm:text-[9px] font-mono uppercase text-[#2B2B2B] tracking-wider font-bold">Authenticated</span>
                <span className="text-[8px] sm:text-[9px] text-[#7C7467] block mt-0.5 font-light">100% Pure Material</span>
              </div>
              <div className="p-3 sm:p-4 rounded-none bg-[#FCFAF7] border border-[#EAE3D2] shadow-2xs hover:border-[#C89B3C]/50 transition-colors">
                <Truck className="w-4 h-4 text-[#C89B3C] mx-auto mb-1.5" />
                <span className="block text-[8px] sm:text-[9px] font-mono uppercase text-[#2B2B2B] tracking-wider font-bold truncate">
                  {product.deliveryBadge || "White-Glove"}
                </span>
                <span className="text-[8px] sm:text-[9px] text-[#7C7467] block mt-0.5 font-light">Secure Delivery</span>
              </div>
              <div className="p-3 sm:p-4 rounded-none bg-[#FCFAF7] border border-[#EAE3D2] shadow-2xs hover:border-[#C89B3C]/50 transition-colors">
                <RefreshCw className="w-4 h-4 text-[#C89B3C] mx-auto mb-1.5" />
                <span className="block text-[8px] sm:text-[9px] font-mono uppercase text-[#2B2B2B] tracking-wider font-bold">Easy Returns</span>
                <span className="text-[8px] sm:text-[9px] text-[#7C7467] block mt-0.5 font-light">30-Day Window</span>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Tabs Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-[#EAE3D2] relative z-10">
        <div className="flex border-b border-[#EAE3D2] space-x-6 sm:space-x-10 mb-8 overflow-x-auto pb-px scrollbar-none">
          {(["description", "specs", "reviews"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-4 text-xs font-mono uppercase tracking-[0.15em] border-b-2 transition-all duration-300 relative whitespace-nowrap cursor-pointer ${
                activeTab === tab
                  ? "border-[#1F5E3B] text-[#2B2B2B] font-bold"
                  : "border-transparent text-[#7C7467] hover:text-[#2B2B2B]"
              }`}
            >
              {tab === "description" && t('Description')}
              {tab === "specs" && t('Product details')}
              {tab === "reviews" && `${t('Reviews')} (${product.reviewsCount || product.reviews?.length || 0})`}
            </button>
          ))}
        </div>

        {/* Tab Modules */}
        <div className="min-h-[200px] transition-all duration-300">
          {activeTab === "description" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
              <div className="md:col-span-2 space-y-4 text-[#7C7467] font-light text-sm sm:text-base leading-relaxed">
                <p className="first-letter:text-4xl sm:first-letter:text-5xl first-letter:font-serif first-letter:text-[#1F5E3B] first-letter:mr-3 first-letter:float-left first-letter:leading-none">
                  {product.description || t('No extra product details are available.')}
                </p>
                <div className="p-4 sm:p-5 rounded-none bg-[#FCFAF7] border border-[#EAE3D2] flex items-start space-x-3.5 mt-6 shadow-2xs">
                  <Sparkles className="w-4 h-4 text-[#C89B3C] mt-0.5 flex-shrink-0" />
                  <div className="text-xs font-mono text-[#7C7467] space-y-1">
                    <span className="text-[#2B2B2B] block font-bold uppercase tracking-wider">{t('Product information')}</span>
                    <span>{t('We check product details and share clear information before you buy.')}</span>
                  </div>
                </div>
              </div>
              <div className="p-5 sm:p-6 rounded-none bg-gradient-to-b from-[#FCFAF7] to-white border border-[#EAE3D2] space-y-3.5 font-mono text-[11px] shadow-2xs">
                <h4 className="text-[#2B2B2B] font-bold uppercase tracking-[0.15em] mb-3 flex items-center gap-2 text-xs text-[#1F5E3B]">
                  <Layers className="w-3.5 h-3.5 text-[#C89B3C]" /> {t('Product details')}
                </h4>
                <div className="flex justify-between py-1.5 border-b border-[#EAE3D2]/60">
                  <span className="text-[#7C7467]">SKU</span>
                  <span className="text-[#2B2B2B] font-bold">{selectedVariant ? selectedVariant.sku : (product.sku || "N/A")}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#EAE3D2]/60">
                  <span className="text-[#7C7467]">{t('Source')}</span>
                  <span className="text-[#2B2B2B]">{t('Product details checked')}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#EAE3D2]/60">
                  <span className="text-[#7C7467]">Status</span>
                  <span className={product.isActive ? "text-[#1F5E3B] font-bold" : "text-red-600"}>
                    {product.isActive ? "AVAILABLE" : "UNAVAILABLE"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === "specs" && (
            <div className="max-w-2xl rounded-none border border-[#EAE3D2] bg-[#FCFAF7] overflow-hidden font-mono text-xs shadow-2xs">
              <table className="w-full text-left border-collapse">
                <tbody>
                  <tr className="border-b border-[#EAE3D2] hover:bg-white transition-colors">
                    <td className="p-4 text-[#7C7467] font-medium w-1/3">Product ID</td>
                    <td className="p-4 text-[#2B2B2B] select-all">{product.id}</td>
                  </tr>
                  <tr className="border-b border-[#EAE3D2] hover:bg-white transition-colors">
                    <td className="p-4 text-[#7C7467] font-medium">Slug Path</td>
                    <td className="p-4 text-[#2B2B2B]">{product.slug}</td>
                  </tr>
                  <tr className="border-b border-[#EAE3D2] hover:bg-white transition-colors">
                    <td className="p-4 text-[#7C7467] font-medium">Category Reference</td>
                    <td className="p-4 text-[#2B2B2B]">{product.categoryId}</td>
                  </tr>
                  <tr className="hover:bg-white transition-colors">
                    <td className="p-4 text-[#7C7467] font-medium">Registry History</td>
                    <td className="p-4 text-[#2B2B2B] text-[11px] leading-relaxed">
                      Created: {new Date(product.createdAt).toLocaleString()} <br />
                      Updated: {new Date(product.updatedAt).toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "reviews" && (
            <div className="space-y-4 sm:space-y-6 max-w-3xl">
              {product.reviews && product.reviews.length > 0 ? (
                product.reviews.map((review) => (
                  <div key={review.id} className="p-5 sm:p-6 rounded-none bg-[#FCFAF7] border border-[#EAE3D2] space-y-3 shadow-2xs">
                    <div className="flex justify-between items-center">
                      <div className="flex space-x-1 text-[#C89B3C]">
                        {[...Array(5)].map((_, idx) => (
                          <Star key={idx} className={`w-3 h-3 ${idx < review.rating ? "fill-[#C89B3C]" : "text-[#EAE3D2]"}`} />
                        ))}
                      </div>
                      <span className="text-[10px] font-mono text-[#7C7467] uppercase tracking-wider">Verified Buyer</span>
                    </div>
                    <p className="text-sm text-[#2B2B2B] font-light leading-relaxed">{review.comment}</p>
                  </div>
                ))
              ) : (
                <div className="text-center py-12 sm:py-16 border border-dashed border-[#EAE3D2] rounded-none bg-[#FCFAF7]">
                  <CheckCircle2 className="w-8 h-8 text-[#7C7467]/60 mx-auto mb-3" />
                  <p className="text-xs sm:text-sm text-[#7C7467] font-mono">No customer reviews written for this product yet.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Cohort Integration: Related Products Stream */}
      {relatedProducts.length > 0 && (
        <section className="bg-[#FCFAF7] border-t border-[#EAE3D2] relative z-10 py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
              <div>
                <h3 className="text-2xl sm:text-3xl font-serif font-normal text-[#2B2B2B]">Related Products</h3>
                <p className="text-xs font-mono text-[#7C7467] mt-1">Explore similar high-quality options from the same category collection.</p>
              </div>
              <Link href={`/products?categoryId=${product.category?.id || ""}`} className="group inline-flex items-center space-x-2 text-xs font-mono uppercase tracking-[0.15em] text-[#1F5E3B] hover:text-[#C89B3C] transition-colors font-bold">
                <span>View All Products</span>
                <ArrowRight className="w-3.5 h-3.5 transform group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
              {relatedProducts.slice(0, 4).map((relProduct) => {
                const primaryImg = relProduct.images?.find((img) => img.position === 0)?.url || relProduct.images?.[0]?.url;
                return (
                  <Link
                    href={`/products/${relProduct.slug}`}
                    key={relProduct.id}
                    className="group bg-white border border-[#EAE3D2] rounded-none p-3.5 sm:p-4 flex flex-col justify-between hover:border-[#1F5E3B] transition-all duration-300 shadow-2xs hover:shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="relative aspect-square w-full rounded-none bg-[#FCFAF7] overflow-hidden flex items-center justify-center p-3 border border-[#EAE3D2]/40">
                        {primaryImg ? (
                          <Image
                            src={primaryImg}
                            alt={relProduct.name}
                            fill
                            className="object-contain p-3 transform group-hover:scale-105 transition-transform duration-500"
                            sizes="(max-width: 768px) 40vw, 20vw"
                          />
                        ) : (
                          <div className="text-[10px] text-[#7C7467] font-mono">No Product Image</div>
                        )}
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-xs text-[#2B2B2B] font-medium group-hover:text-[#1F5E3B] transition-colors line-clamp-1">
                          {relProduct.name}
                        </h4>
                        <p className="text-[10px] font-mono text-[#7C7467]">
                          {relProduct.category?.name || "Product Unit"}
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-between items-center pt-3 mt-4 border-t border-[#EAE3D2] font-mono">
                      <span className="text-xs font-bold text-[#1F5E3B]">₹{Number(relProduct.price).toFixed(2)}</span>
                      <span className="text-[10px] text-[#7C7467] uppercase group-hover:text-[#2B2B2B] transition-colors">View</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

    </main>
  );
}