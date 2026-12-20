"use client";

import React, { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, ShoppingBag, ChevronRight, ShieldCheck, Truck,
  CheckCircle2, FileText, Package, HelpCircle, ArrowRight,
  Compass, Flame, Droplet, Gem, Award, Loader2, AlertCircle,
  Leaf, Star, PhoneCall, RefreshCw, Sparkles, ArrowUpRight
} from "lucide-react";
import { useProducts } from "@/hooks/useProduct";
import Link from "next/link";
import { useLanguage } from "@/providers/LanguageProvider";
import { useRouter } from "next/navigation";
import { AnimatedBackground } from "@/components/ui/AnimatedBackground";
import { Tilt3D } from "@/components/ui/Tilt3D";
import { HeroModel3D } from "@/components/ui/HeroModel3D";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

interface Product {
  id: string;
  name: string;
  slug?: string;
  hindiName?: string;
  sanskritName?: string;
  category: { name: string };
  price: string;
  comparePrice?: string;
  images: [{ url: string; alt?: string }];
  description?: string;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
  rating?: number;
  reviewsCount?: number;
  inventory?: { stock: number; reserved?: number };
}

const PRIMARY_PILLARS = [
  { id: "ayurveda", icon: Leaf, title: "Ayurvedic Products", desc: "Wild-harvested herbs, ancient formulations and cold-pressed oils with verified sourcing.", accent: "#557A46" },
  { id: "religious", icon: Gem, title: "Pooja Essentials", desc: "Handcrafted brassware, camphor, dhoop sticks and sacred items for every ritual.", accent: "#D69A38" },
  { id: "custom-kits", icon: Package, title: "Custom Puja Kits", desc: "Build a kit with exactly what you need. Price updates live as you customise.", accent: "#79563B" },
];

const CATEGORIES = [
  { id: "raw-herbs", name: "Raw Herbs & Powders", hindi: "जड़ी-बूटी", icon: Leaf, examples: ["Ashwagandha", "Brahmi", "Triphala"] },
  { id: "cold-oils", name: "Cold-Pressed Oils", hindi: "कच्ची घानी तेल", icon: Droplet, examples: ["Black Seed", "Sesame", "Neem"] },
  { id: "ritual-brass", name: "Brass & Temple Items", hindi: "पीतल", icon: Flame, examples: ["Diya", "Thali", "Ganga Jal"] },
  { id: "incense-camphor", name: "Incense & Camphor", hindi: "धूप", icon: Gem, examples: ["Bhimseni", "Dhoop", "Chandan"] },
  { id: "yantra-rudraksha", name: "Yantras & Rudraksha", hindi: "यंत्र", icon: Award, examples: ["Rudraksha", "Yantras", "Books"] },
  { id: "festival-kits", name: "Festival Collections", hindi: "त्यौहार", icon: ShoppingBag, examples: ["Navratri", "Hawan", "Custom"] },
];

const FAQS = [
  { q: "How do you keep prices fair?", a: "We work directly with growers and artisans, cutting out middlemen and sharing the savings with you." },
  { q: "Can I customise my puja kit?", a: "Yes — our kit builder lets you pick items and quantities. The price updates live as you make changes." },
  { q: "What is your return policy?", a: "Unused products in original packaging can be returned within 7 days of delivery at no extra cost." },
  { q: "Are your products certified?", a: "We share AYUSH, FSSAI and lab certificates on product pages as they are verified. We never make claims we cannot back up." },
];

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "raw-herbs", label: "Herbs" },
  { id: "cold-oils", label: "Oils" },
  { id: "ritual-brass", label: "Brass" },
  { id: "incense-camphor", label: "Incense" },
];

export default function HomePage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [activeFilter, setActiveFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [faqOpen, setFaqOpen] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: productsData, isLoading, isError, error } = useProducts({
    categoryId: activeFilter === "all" ? undefined : activeFilter,
    limit: 8,
  });
  const products: Product[] = Array.isArray(productsData?.products) ? productsData.products : [];

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) router.push(`/products?search=${encodeURIComponent(q)}`);
  };

  return (
    <div className="min-h-screen text-[#292B27] antialiased" style={{ background: '#FDFBF6' }}>

      {/* ═══════════════════════════════════════
          HERO — Layered deep green gradient
          ═══════════════════════════════════════ */}
      <section className="relative overflow-hidden" style={{ minHeight: '88vh', display: 'flex', alignItems: 'center' }}>

        {/* Background gradient layers */}
        <div className="absolute inset-0 bg-hero-gradient" />
        {/* Animated morphing blobs inside hero */}
        <AnimatedBackground variant="dark" />

        {/* Ambient orbs */}
        <div className="absolute top-[-10%] right-[5%] w-[600px] h-[600px] orb-saffron opacity-40 animate-float" style={{ animationDelay: '0s' }} />
        <div className="absolute bottom-[-15%] left-[-5%] w-[500px] h-[500px] orb-green opacity-50 animate-float" style={{ animationDelay: '2s' }} />
        <div className="absolute top-[30%] left-[40%] w-[300px] h-[300px] orb-ivory opacity-20 animate-float" style={{ animationDelay: '4s' }} />

        {/* Grid overlay — depth texture */}
        <div className="absolute inset-0 opacity-[0.03]"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.3) 1px, transparent 1px)', backgroundSize: '60px 60px' }} />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full py-20 lg:py-32">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">

            {/* ── Hero copy ── */}
            <div className="space-y-8">
              <div className="inline-flex items-center gap-2 glass-saffron px-4 py-2 rounded-full">
                <Sparkles className="h-3.5 w-3.5 text-[#D69A38]" />
                <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#D69A38]">
                  Traditional · Pure · Honest
                </span>
              </div>

              <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl font-normal leading-[1.05] tracking-tight">
                <span className="text-[#F8F5EC]">Pure Ayurvedic</span>
                <br />
                <span className="font-serif italic" style={{ color: '#D69A38' }}>&amp; Pooja</span>
                <br />
                <span className="text-[#F8F5EC]">Essentials</span>
              </h1>

              <p className="text-[#D4EAC8]/80 text-base sm:text-lg leading-relaxed max-w-lg font-light">
                {t("Wild-harvested herbs, cold-pressed oils and sacred ritual items — with clear ingredients, honest prices and no misleading claims.")}
              </p>

              {/* Search */}
              <form onSubmit={handleHeroSearch} className="relative max-w-md">
                <input
                  ref={searchRef}
                  type="search"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={t('Search herbs, oils, puja items…')}
                  className="w-full rounded-2xl pl-5 pr-14 py-4 text-sm font-medium transition-all duration-300
                    text-[#292B27] placeholder-[#9A7458]/60
                    focus:outline-none focus:ring-2 focus:ring-[#D69A38]/60"
                  style={{ background: 'rgba(248,245,236,0.92)', border: '1px solid rgba(255,255,255,0.4)' }}
                  aria-label="Search products"
                />
                <button type="submit"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 rounded-xl transition-all btn-saffron"
                  aria-label="Search">
                  <Search className="h-4 w-4" />
                </button>
              </form>

              {/* CTAs */}
              <div className="flex flex-wrap items-center gap-4">
                <Link href="/products"
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl text-[13px] font-bold uppercase tracking-wider transition-all btn-saffron shadow-saffron shimmer-btn">
                  <ShoppingBag className="h-4 w-4" />
                  {t('Shop All Products')}
                </Link>
                <Link href="/bespoke"
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl text-[13px] font-bold uppercase tracking-wider btn-ghost shimmer-btn">
                  {t('Build Puja Kit')}
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>

              {/* Trust micro badges */}
              <div className="flex flex-wrap gap-4 pt-2">
                {['100% Natural', 'Honest Pricing', 'Pan-India Delivery'].map(badge => (
                  <div key={badge} className="flex items-center gap-1.5 text-[#D4EAC8]/70 text-[11px] font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#7AAE6A]" />
                    {badge}
                  </div>
                ))}
              </div>
            </div>

            {/* ── 3D Ayurvedic herb model ── */}
            <div className="flex justify-center lg:justify-end items-center">
              <HeroModel3D />
            </div>

          </div>
        </div>

        {/* Bottom fade transition */}
        <div className="absolute bottom-0 left-0 right-0 h-24 pointer-events-none"
          style={{ background: 'linear-gradient(to bottom, transparent, #FDFBF6)' }} />
      </section>

      {/* ═══════════════════════════════════════
          TRUST BAR
          ═══════════════════════════════════════ */}
      <section className="relative py-6 border-y border-[#EDE8D8]" style={{ background: 'rgba(255,255,255,0.80)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[
              { icon: ShieldCheck, label: 'Quality Verified', desc: 'AYUSH & FSSAI standards' },
              { icon: Truck, label: 'Pan-India Delivery', desc: 'Ships with care' },
              { icon: RefreshCw, label: '7-Day Returns', desc: 'Hassle-free policy' },
              { icon: PhoneCall, label: 'Customer Support', desc: 'WhatsApp available' },
            ].map(({ icon: Icon, label, desc }) => (
              <div key={label} className="flex items-center gap-3 group">
                <div className="p-2.5 rounded-2xl flex-shrink-0 transition-all group-hover:shadow-green-glow"
                  style={{ background: 'linear-gradient(135deg, rgba(36,75,53,0.08), rgba(85,122,70,0.06))' }}>
                  <Icon className="h-5 w-5 text-[#244B35]" />
                </div>
                <div>
                  <div className="text-[12px] font-bold text-[#292B27]">{t(label)}</div>
                  <div className="text-[10px] text-[#9A7458]">{t(desc)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════
          3 PILLARS
          ═══════════════════════════════════════ */}
      <section className="py-24 px-4 sm:px-6 lg:px-8 bg-soft-gradient">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-14">
            <span className="text-[10px] uppercase font-bold tracking-[0.3em] text-[#D69A38] block mb-3">What We Offer</span>
            <h2 className="font-serif text-4xl md:text-5xl font-normal text-[#292B27]">
              Traditional Products,{' '}
              <span className="font-serif italic text-[#244B35]">Easier to Find</span>
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {PRIMARY_PILLARS.map(({ id, icon: Icon, title, desc, accent }) => (
              <Tilt3D key={id} maxTilt={6} scale={1.02}>
              <div className="card-premium liquid-card rounded-3xl p-8 group cursor-default">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-6 transition-all group-hover:scale-110"
                  style={{ background: `linear-gradient(135deg, ${accent}18, ${accent}10)`, border: `1px solid ${accent}25` }}>
                  <Icon className="h-7 w-7" style={{ color: accent }} />
                </div>
                <h3 className="font-serif text-xl font-semibold text-[#292B27] mb-3 group-hover:text-[#244B35] transition-colors">{t(title)}</h3>
                <p className="text-[13px] text-[#6B6F66] leading-relaxed mb-5">{t(desc)}</p>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#244B35]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#557A46]" /> Available now
                </span>
              </div>
              </Tilt3D>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════
          CATEGORIES — Glassmorphic grid
          ═══════════════════════════════════════ */}
      <section id="categories" className="py-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="absolute inset-0" style={{ background: '#F8F5EC' }} />
        <div className="absolute top-0 right-0 w-96 h-96 orb-green opacity-20" />
        <div className="absolute bottom-0 left-0 w-72 h-72 orb-saffron opacity-15" />

        <div className="relative max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-[0.3em] text-[#244B35] block mb-2">Browse by category</span>
              <h2 className="font-serif text-3xl md:text-4xl font-normal text-[#292B27]">Find What You Need</h2>
            </div>
            <Link href="/products"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-[12px] font-bold uppercase tracking-wider transition-all border border-[#244B35] text-[#244B35] hover:bg-[#244B35] hover:text-[#F8F5EC]">
              All Products <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {CATEGORIES.map(({ id, name, hindi, icon: Icon, examples }) => (
              <Link key={id} href={`/products?categoryId=${id}`}
                className="group relative overflow-hidden rounded-3xl p-6 transition-all duration-400 hover:-translate-y-1"
                style={{ background: 'rgba(255,255,255,0.65)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.80)', boxShadow: '0 4px 24px rgba(36,75,53,0.05)' }}>

                {/* Hover gradient wash */}
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-400 rounded-3xl"
                  style={{ background: 'linear-gradient(135deg, rgba(36,75,53,0.03), rgba(214,154,56,0.04))' }} />

                <div className="relative">
                  <div className="flex items-start justify-between mb-4">
                    <div className="p-3 rounded-2xl" style={{ background: 'linear-gradient(135deg, rgba(36,75,53,0.08), rgba(85,122,70,0.05))' }}>
                      <Icon className="h-5 w-5 text-[#244B35]" />
                    </div>
                    <span className="text-[10px] font-medium text-[#D69A38]/80 italic mt-1">{hindi}</span>
                  </div>

                  <h3 className="font-serif font-semibold text-[16px] text-[#292B27] mb-3 group-hover:text-[#244B35] transition-colors">
                    {t(name)}
                  </h3>

                  <div className="flex flex-wrap gap-1.5 mb-5">
                    {examples.map(ex => (
                      <span key={ex} className="text-[9px] px-2.5 py-1 rounded-full font-medium text-[#6B6F66]"
                        style={{ background: 'rgba(237,232,216,0.70)', border: '1px solid rgba(237,232,216,0.90)' }}>
                        {t(ex)}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#244B35] group-hover:gap-2.5 transition-all">
                    Shop now <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════
          CUSTOM KIT — Dark gradient CTA
          ═══════════════════════════════════════ */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="relative overflow-hidden rounded-[2.5rem] p-10 md:p-16 text-center bg-dark-gradient">
            {/* Animated blobs inside CTA */}
            <AnimatedBackground variant="dark" />

            <div className="relative">
              <div className="inline-block mb-5 px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.25em] text-[#D69A38] glass-saffron">
                Build Your Puja Kit
              </div>
              <h2 className="font-serif text-4xl md:text-5xl font-normal text-[#F8F5EC] mb-4 leading-tight">
                Your Puja Kit,{' '}
                <span className="font-serif italic" style={{ color: '#D69A38' }}>Your Way.</span>
              </h2>
              <p className="text-[#D4EAC8]/75 text-sm max-w-xl mx-auto leading-relaxed mb-8">
                {t('Select items and quantities you need. Leave out what you already have. The price updates live as you make changes.')}
              </p>
              <Link href="/bespoke"
                className="inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl text-[13px] font-bold uppercase tracking-wider btn-saffron shadow-saffron shimmer-btn glow-pulse">
                {t('Start Building')} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════
          PRODUCT SHOWCASE
          ═══════════════════════════════════════ */}
      <section id="showcase" className="py-24 px-4 sm:px-6 lg:px-8" style={{ background: '#F8F5EC' }}>
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 mb-10">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-[0.3em] text-[#D69A38] block mb-2">Our Selection</span>
              <h2 className="font-serif text-3xl md:text-4xl font-normal text-[#292B27]">Popular Products</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {FILTER_TABS.map(({ id, label }) => (
                <button key={id} onClick={() => setActiveFilter(id)}
                  className={`px-4 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all duration-200 ${
                    activeFilter === id
                      ? 'text-[#F8F5EC] shadow-green-glow'
                      : 'text-[#6B6F66] hover:text-[#244B35] border border-[#EDE8D8] hover:border-[#244B35]/30'
                  }`}
                  style={activeFilter === id ? { background: 'linear-gradient(135deg, #244B35, #3D7A56)' } : { background: 'rgba(255,255,255,0.70)' }}>
                  {t(label)}
                </button>
              ))}
            </div>
          </div>

          {isLoading && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="rounded-3xl overflow-hidden animate-pulse" style={{ background: 'rgba(255,255,255,0.65)' }}>
                  <div className="aspect-square skeleton" />
                  <div className="p-4 space-y-3">
                    <div className="h-3 skeleton rounded-full w-20" />
                    <div className="h-5 skeleton rounded-full w-4/5" />
                    <div className="h-4 skeleton rounded-full w-24" />
                    <div className="h-10 skeleton rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {isError && (
            <div className="py-16 text-center">
              <AlertCircle className="h-10 w-10 text-[#D69A38] mx-auto mb-3" />
              <p className="text-sm text-[#6B6F66]">{error instanceof Error ? error.message : 'Products could not be loaded.'}</p>
            </div>
          )}

          {!isLoading && !isError && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {products.map((product, idx) => {
                const price = Number(product.price) || 0;
                const comparePrice = Number(product.comparePrice) || 0;
                const hasDiscount = comparePrice > price;
                const discountPct = hasDiscount ? Math.round(((comparePrice - price) / comparePrice) * 100) : 0;
                const primaryImage = product.images?.[0]?.url;

                return (
                  <article key={product.id}
                    className="group relative rounded-3xl overflow-hidden transition-all duration-400 hover:-translate-y-2"
                    style={{ background: 'rgba(255,255,255,0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.90)', boxShadow: '0 4px 20px rgba(36,75,53,0.05)' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = '0 20px 60px rgba(36,75,53,0.14), 0 4px 16px rgba(36,75,53,0.08)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 20px rgba(36,75,53,0.05)'; }}>

                    {/* Image */}
                    <Link href={`/products/${product.slug || product.id}`} className="block relative aspect-square overflow-hidden"
                      style={{ background: 'linear-gradient(135deg, #FDFBF6, #F5F0E5)' }}>
                      {hasDiscount && (
                        <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full text-[9px] font-bold uppercase text-white"
                          style={{ background: 'linear-gradient(135deg, #244B35, #3D7A56)' }}>
                          -{discountPct}%
                        </span>
                      )}
                      {primaryImage ? (
                        <img src={primaryImage} alt={product.name} loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-108" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <ShoppingBag className="w-10 h-10 text-[#EDE8D8] stroke-[1]" />
                        </div>
                      )}
                      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-400 flex items-center justify-center"
                        style={{ background: 'rgba(36,75,53,0.08)' }}>
                        <span className="px-4 py-2 rounded-xl text-[11px] font-bold text-[#292B27] glass"
                          style={{ transform: 'translateY(4px)', transition: 'all 0.3s' }}>
                          View Details →
                        </span>
                      </div>
                    </Link>

                    {/* Info */}
                    <div className="p-4 space-y-2">
                      <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#D69A38] block">
                        {product.category?.name}
                      </span>
                      <h3 className="font-serif font-semibold text-[15px] text-[#292B27] leading-snug line-clamp-2 group-hover:text-[#244B35] transition-colors">
                        {product.name}
                      </h3>
                      {(product.reviewsCount ?? 0) > 0 && (
                        <div className="flex items-center gap-1">
                          {[...Array(5)].map((_, i) => <Star key={i} className="w-3 h-3 fill-[#D69A38] text-[#D69A38]" />)}
                          <span className="text-[10px] text-[#6B6F66] ml-1">({product.reviewsCount})</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-2 border-t border-[#EDE8D8]/60">
                        <div>
                          {hasDiscount && <span className="text-[10px] text-[#9A7458] line-through block font-mono">₹{comparePrice.toLocaleString('en-IN')}</span>}
                          <span className="text-[17px] font-bold text-[#292B27] font-mono">₹{price.toLocaleString('en-IN')}</span>
                        </div>
                        <Link href={`/products/${product.slug || product.id}`}
                          className="p-2.5 rounded-xl transition-all btn-primary"
                          aria-label={`View ${product.name}`}>
                          <ShoppingBag className="h-4 w-4" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {products.length > 0 && (
            <div className="mt-12 text-center">
              <Link href="/products"
                className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl text-[12px] font-bold uppercase tracking-wider transition-all border border-[#244B35] text-[#244B35] hover:bg-[#244B35] hover:text-[#F8F5EC]">
                View All Products <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ═══════════════════════════════════════
          CERTIFICATIONS / TRUST
          ═══════════════════════════════════════ */}
      <section className="py-24 px-4 sm:px-6 lg:px-8 bg-soft-gradient">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <span className="text-[10px] uppercase font-bold tracking-[0.3em] text-[#244B35] block mb-3">Our Commitments</span>
            <h2 className="font-serif text-3xl md:text-4xl font-normal text-[#292B27]">Clear Product Information</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { icon: ShieldCheck, title: 'AYUSH Licence', desc: 'Added when verified' },
              { icon: FileText, title: 'FSSAI Certificate', desc: 'Added when verified' },
              { icon: Sparkles, title: 'Lab Test Reports', desc: 'Added when verified' },
              { icon: Package, title: 'Packing & Delivery', desc: 'Shown at checkout' },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="card-premium rounded-3xl p-6 hover:shadow-premium-hover transition-all duration-400">
                <div className="p-3 rounded-2xl w-fit mb-4" style={{ background: 'linear-gradient(135deg, rgba(36,75,53,0.08), rgba(85,122,70,0.05))' }}>
                  <Icon className="h-5 w-5 text-[#244B35]" />
                </div>
                <h3 className="font-serif font-semibold text-[14px] text-[#292B27] mb-2">{t(title)}</h3>
                <div className="p-3 rounded-xl text-[10px] text-[#9A7458] font-mono"
                  style={{ background: 'rgba(248,245,236,0.70)', border: '1px dashed rgba(237,232,216,0.80)' }}>
                  {t(desc)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════
          FAQ — Glassmorphic accordion
          ═══════════════════════════════════════ */}
      <section className="py-24 px-4 sm:px-6 lg:px-8" style={{ background: '#F8F5EC' }}>
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-10">
            <HelpCircle className="h-6 w-6 text-[#D69A38] mx-auto mb-3" />
            <h2 className="font-serif text-3xl font-normal text-[#292B27]">Common Questions</h2>
          </div>
          <div className="space-y-3">
            {FAQS.map((faq, idx) => (
              <div key={idx} className="rounded-2xl overflow-hidden transition-all"
                style={{ background: 'rgba(255,255,255,0.72)', backdropFilter: 'blur(12px)', border: faqOpen === idx ? '1px solid rgba(36,75,53,0.20)' : '1px solid rgba(255,255,255,0.80)' }}>
                <button onClick={() => setFaqOpen(faqOpen === idx ? null : idx)}
                  className="w-full px-6 py-4 text-left font-semibold text-[14px] text-[#292B27] flex items-center justify-between hover:bg-[#244B35]/4 transition-colors focus:outline-none">
                  <span>{t(faq.q)}</span>
                  <ChevronRight className={`h-4 w-4 text-[#D69A38] flex-shrink-0 transition-transform duration-200 ${faqOpen === idx ? 'rotate-90' : ''}`} />
                </button>
                <AnimatePresence initial={false}>
                  {faqOpen === idx && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}>
                      <div className="px-6 pb-5 pt-1 text-[13px] text-[#6B6F66] leading-relaxed border-t border-[#EDE8D8]/60">
                        {t(faq.a)}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════
          NEWSLETTER
          ═══════════════════════════════════════ */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-soft-gradient">
        <div className="max-w-md mx-auto text-center space-y-5">
          <span className="text-[10px] uppercase font-bold tracking-[0.3em] text-[#D69A38] block">Stay Updated</span>
          <h2 className="font-serif text-2xl font-normal text-[#292B27]">Get Product Updates</h2>
          <p className="text-[13px] text-[#6B6F66] leading-relaxed">New products, seasonal collections and wellness tips — delivered to your inbox.</p>
          <form onSubmit={e => e.preventDefault()} className="flex gap-2">
            <input type="email" required placeholder={t('Your email address')}
              className="flex-1 input-premium px-4 py-3 rounded-2xl text-sm text-[#292B27] placeholder-[#9A7458]/60 focus:outline-none" />
            <button type="submit" className="flex-shrink-0 px-5 py-3 rounded-2xl text-[12px] font-bold btn-primary">{t('Subscribe')}</button>
          </form>
          <p className="text-[10px] text-[#9A7458]">No spam. Unsubscribe any time.</p>
        </div>
      </section>
    </div>
  );
}
