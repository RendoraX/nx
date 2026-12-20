'use client';
 
import React from 'react';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  ShieldCheck,
  Leaf,
  ChevronRight,
  Sun,
  Award,
  Compass,
  CheckCircle2,
  ArrowRight,
  Heart
} from 'lucide-react';
 
export default function PhilosophyPage() {
  const router = useRouter();
 
  return (
    <div className="w-full min-h-screen bg-[#FCFAF7] overflow-x-hidden antialiased flex flex-col text-[#2B2B2B] selection:bg-[#1F5E3B]/10 relative">
      <div className="absolute top-0 right-0 w-[700px] h-[700px] bg-gradient-to-b from-[#C89B3C]/10 via-[#1F5E3B]/5 to-transparent blur-3xl pointer-events-none -z-10" />
      <div className="absolute top-[40%] left-0 w-[500px] h-[500px] bg-gradient-to-tr from-[#C89B3C]/5 via-[#1F5E3B]/5 to-transparent blur-3xl pointer-events-none -z-10" />
 
      {/* HERO */}
      <section className="w-full px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 relative z-10">
        <div className="relative max-w-7xl mx-auto rounded-[2.5rem] bg-white border border-[#EAE3D2] shadow-[0_30px_60px_-30px_rgba(43,43,43,0.18)] p-6 sm:p-10 lg:p-14 space-y-12 lg:space-y-16 overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#C89B3C]/10 blur-3xl pointer-events-none" />
 
          {/* BREADCRUMB */}
          <div className="relative flex items-center justify-between gap-4 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.2em] text-[#A39785]">
            <div className="flex items-center gap-2 rounded-full bg-[#FCFAF7] border border-[#EAE3D2] px-5 py-3 shadow-2xs">
              <span onClick={() => router.push('/')} className="cursor-pointer hover:text-[#1F5E3B] transition-colors duration-300">Home</span>
              <ChevronRight className="w-3 h-3 text-[#EAE3D2] shrink-0" />
              <span className="text-[#2B2B2B] font-semibold shrink-0">Our Philosophy</span>
            </div>
            <div className="hidden sm:flex items-center gap-2 rounded-full bg-[#FCFAF7] border border-[#EAE3D2] px-5 py-3 shadow-2xs">
              <Compass className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span className="font-light text-[#7C7467] tracking-normal text-xs font-mono normal-case">100% Quality Guaranteed</span>
            </div>
          </div>
 
          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-end">
            <div className="lg:col-span-7 space-y-8">
              <div className="inline-flex items-center gap-2.5 rounded-full bg-[#FCFAF7] border border-[#EAE3D2] px-5 py-2.5 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-[#1F5E3B] shadow-2xs">
                <Sparkles className="h-3.5 w-3.5 text-[#C89B3C]" /> Our Promise of Quality and Respect
              </div>
 
              <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-normal text-[#2B2B2B] tracking-tight leading-[1.12]">
                Products for <span className="font-serif italic text-[#1F5E3B]">Every Religion</span>, Rooted in <span className="font-serif italic text-[#C89B3C]">Pure Ayurveda</span>
              </h1>
            </div>
 
            <div className="lg:col-span-5 rounded-[2rem] bg-[#FCFAF7] border border-[#EAE3D2] p-8 sm:p-10 shadow-2xs">
              <p className="text-[#7C7467] text-sm sm:text-base md:text-lg leading-relaxed font-light">
                We provide clean, natural, and high-quality products for everyone. While our primary focus is honoring Hindu traditions and Ayurvedic care, our store welcomes and respects people of all faiths worldwide.
              </p>
            </div>
          </div>
        </div>
      </section>
 
      {/* MAIN CONTENT */}
      <main className="w-full space-y-28 lg:space-y-36 pt-16 lg:pt-24 pb-24">
 
        {/* SECTION 1: FAITH INCLUSIVITY */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-20 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 text-sm font-medium text-[#C89B3C]">
              <span className="h-px w-8 bg-[#C89B3C]" />
              <Heart className="w-4 h-4" /> Respect for All Beliefs
            </div>
            <h2 className="font-serif text-4xl sm:text-5xl lg:text-6xl leading-[1.1] tracking-tight">
              Hindu tradition at heart, open to all religions
            </h2>
            <div className="space-y-4 max-w-xl">
              <p className="text-[#7C7467] text-base sm:text-lg leading-relaxed font-light">
                Our highest priority is providing authentic products for Hindu worship, prayer, and daily health rituals. We ensure that every item is pure, clean, and made with total honesty according to traditional methods.
              </p>
              <p className="text-[#7C7467] text-base sm:text-lg leading-relaxed font-light">
                At the same time, we believe in kindness and peace for everyone. Our wellness items and natural products are made to support people of every religion, culture, and background.
              </p>
            </div>
 
            <div className="pt-2 flex flex-wrap gap-3 text-sm">
              <div className="flex items-center gap-2.5 px-5 py-3 rounded-full bg-white border border-[#EAE3D2]">
                <CheckCircle2 className="w-4 h-4 text-[#1F5E3B] shrink-0" />
                <span>Clean &amp; Pure Ingredients</span>
              </div>
              <div className="flex items-center gap-2.5 px-5 py-3 rounded-full bg-white border border-[#EAE3D2]">
                <CheckCircle2 className="w-4 h-4 text-[#C89B3C] shrink-0" />
                <span>Respectful to Every Faith</span>
              </div>
            </div>
          </div>
 
          <div className="lg:col-span-5 relative">
            <div className="absolute -inset-3 rounded-[2rem] border border-[#C89B3C]/40 translate-x-3 translate-y-3" />
            <div className="relative rounded-[2rem] bg-[#1F5E3B] text-[#FCFAF7] p-8 sm:p-12 space-y-8 overflow-hidden">
              <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-[#C89B3C]/20 blur-2xl" />
              <div className="relative w-14 h-14 rounded-full bg-[#FCFAF7] flex items-center justify-center">
                <Sun className="w-7 h-7 text-[#C89B3C]" />
              </div>
              <div className="relative space-y-4">
                <h3 className="font-serif text-3xl">Honest and pure standards</h3>
                <p className="text-[#FCFAF7]/75 leading-relaxed font-light">
                  We take special care in how our items are made. We do not use harmful chemicals or artificial fillers. Everything you buy from us is safe, natural, and respectful of your home.
                </p>
              </div>
              <div className="relative border-t border-[#FCFAF7]/20 pt-6 flex items-center justify-between text-sm">
                <span className="text-[#FCFAF7]/70">Quality Certified</span>
                <span className="font-serif text-xl text-[#C89B3C]">100% Organic</span>
              </div>
            </div>
          </div>
        </section>
 
        {/* SECTION 2: AYURVEDA WELLNESS */}
        <section className="bg-[#EAE3D2]/40 border-y border-[#EAE3D2] py-20 lg:py-28">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
            <div className="max-w-3xl space-y-5">
              <div className="inline-flex items-center gap-2 text-sm font-medium text-[#1F5E3B]">
                <span className="h-px w-8 bg-[#1F5E3B]" />
                Natural Health
              </div>
              <h2 className="font-serif text-4xl sm:text-5xl lg:text-6xl leading-[1.1] tracking-tight">
                The best quality Ayurvedic products
              </h2>
              <p className="text-[#7C7467] text-base sm:text-lg leading-relaxed font-light max-w-2xl">
                Ayurveda is an ancient natural system of health and wellness. We bring you the finest herbal products that help keep your body and mind healthy and balanced.
              </p>
            </div>
 
            <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
              <div className="hidden md:block absolute top-7 left-[16%] right-[16%] h-px bg-gradient-to-r from-[#C89B3C]/0 via-[#C89B3C] to-[#C89B3C]/0" />
              {[
                { n: '1', label: 'Natural process', title: 'Safe extraction', text: 'We process herbs slowly and gently so they keep all their natural health benefits.' },
                { n: '2', label: 'Pure sourcing', title: 'Clean ingredients', text: 'We pick herbs from clean, natural environments to ensure the highest quality.' },
                { n: '3', label: 'Quality check', title: 'Tested for safety', text: 'Every batch is inspected carefully so you receive only pure and safe products.' },
              ].map((s) => (
                <div key={s.n} className="relative bg-white rounded-2xl border border-[#EAE3D2] p-8 pt-12 space-y-3 hover:border-[#1F5E3B] transition-colors duration-300">
                  <div className="absolute -top-0 left-8 -translate-y-1/2 w-14 h-14 rounded-full bg-[#1F5E3B] text-[#FCFAF7] border-4 border-[#FCFAF7] flex items-center justify-center font-serif text-xl">
                    {s.n}
                  </div>
                  <div className="text-sm text-[#C89B3C] font-medium">{s.label}</div>
                  <h4 className="font-serif text-2xl">{s.title}</h4>
                  <p className="text-[#7C7467] leading-relaxed font-light">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
 
        {/* SECTION 3: CORE PILLARS (bento) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-xl space-y-3">
            <h2 className="font-serif text-4xl sm:text-5xl tracking-tight">Why choose our store</h2>
            <p className="text-[#7C7467] text-base sm:text-lg font-light">Our promises to you, every single day.</p>
          </div>
 
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5 md:auto-rows-[200px]">
            <div className="md:col-span-2 md:row-span-2 relative overflow-hidden rounded-3xl bg-[#1F5E3B] text-[#FCFAF7] p-10 flex flex-col justify-between min-h-[280px]">
              <Leaf className="absolute -right-8 -bottom-8 w-64 h-64 text-[#FCFAF7]/5 stroke-[0.75]" />
              <div className="w-12 h-12 rounded-full bg-[#FCFAF7]/10 border border-[#FCFAF7]/20 flex items-center justify-center">
                <Leaf className="w-6 h-6 text-[#C89B3C]" />
              </div>
              <div className="relative space-y-3">
                <h3 className="font-serif text-4xl">Pure Ayurveda</h3>
                <p className="text-[#FCFAF7]/75 max-w-sm leading-relaxed font-light">
                  No chemical additives or artificial ingredients. Just 100% natural herbs.
                </p>
              </div>
            </div>
 
            <div className="md:col-span-2 rounded-3xl bg-[#C89B3C]/15 border border-[#C89B3C]/40 p-8 flex items-start gap-6 min-h-[200px]">
              <div className="w-12 h-12 rounded-full bg-[#C89B3C] flex items-center justify-center shrink-0">
                <Sun className="w-6 h-6 text-[#FCFAF7]" />
              </div>
              <div className="space-y-2">
                <h3 className="font-serif text-2xl">Hindu Focus</h3>
                <p className="text-[#7C7467] leading-relaxed font-light">
                  Authentic, high-purity ritual items crafted for sacred Hindu worship.
                </p>
              </div>
            </div>
 
            <div className="rounded-3xl bg-white border border-[#EAE3D2] hover:border-[#1F5E3B] transition-colors duration-300 p-8 space-y-3 min-h-[200px]">
              <Compass className="w-7 h-7 text-[#1F5E3B]" />
              <h3 className="font-serif text-2xl">All Religions</h3>
              <p className="text-[#7C7467] text-sm leading-relaxed font-light">
                Products designed to bring peace and health to people of any belief.
              </p>
            </div>
 
            <div className="rounded-3xl bg-white border border-[#EAE3D2] hover:border-[#C89B3C] transition-colors duration-300 p-8 space-y-3 min-h-[200px]">
              <Award className="w-7 h-7 text-[#C89B3C]" />
              <h3 className="font-serif text-2xl">Top Quality</h3>
              <p className="text-[#7C7467] text-sm leading-relaxed font-light">
                Premium packaging and safe, fast delivery directly to your home.
              </p>
            </div>
          </div>
        </section>
 
        {/* CALL TO ACTION REDIRECTING TO /products */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="relative overflow-hidden rounded-[2rem] bg-[#1F5E3B] text-[#FCFAF7] px-6 py-16 sm:py-24 text-center space-y-8">
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full border border-[#C89B3C]/25 pointer-events-none" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[480px] rounded-full border border-[#FCFAF7]/10 pointer-events-none" />
 
            <ShieldCheck className="relative w-12 h-12 text-[#C89B3C] mx-auto stroke-[1.25]" />
 
            <div className="relative max-w-2xl mx-auto space-y-4">
              <h2 className="font-serif text-4xl sm:text-5xl tracking-tight">Explore our products</h2>
              <p className="text-[#FCFAF7]/75 text-base sm:text-lg font-light leading-relaxed">
                Browse our complete catalog of Ayurvedic wellness items and worship essentials today.
              </p>
            </div>
 
            <div className="relative">
              <button
                onClick={() => router.push('/products')}
                className="inline-flex items-center gap-3 h-14 px-10 rounded-full bg-[#C89B3C] text-[#2B2B2B] font-medium hover:bg-[#FCFAF7] transition-colors duration-300 active:scale-95 shadow-lg cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FCFAF7]"
              >
                <span>View All Products</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
 
      </main>
    </div>
  );
}
 