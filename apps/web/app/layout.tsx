import { AuthProvider } from "@/providers/AuthProviders";
import { AuthRouteGuard } from "@/providers/AuthRouteGuard";
import "./globals.css";
import { QueryProvider } from "@/providers/QueryProviders";
import { Geist, Cormorant_Garamond } from "next/font/google";
import { cn } from "@/lib/utils";
import { Toaster } from "sonner";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { CartProvider } from "@/providers/CartProvider";
import { LanguageProvider } from "@/providers/LanguageProvider";
import { WishlistProvider } from "@/providers/WishlistProvider";
import type { Metadata, Viewport } from "next";
import { AnimatedBackground } from "@/components/ui/AnimatedBackground";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Shri Ayurved — Traditional Ayurvedic & Pooja Essentials",
    template: "%s | Shri Ayurved",
  },
  description:
    "Premium Ayurvedic formulations, wild-harvested herbs, cold-pressed oils, and sacred ritual essentials. Honestly priced for every Indian home.",
  keywords: ["ayurvedic products", "pooja essentials", "cold pressed oils", "herbal products", "india"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1F5E3B",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable, cormorant.variable)}>
      {/*
        Full-height flex column layout:
        - html + body fill the viewport
        - The flex column stretches the content area to push the footer to the bottom
        - On mobile, pb accounts for the floating nav bar
      */}
      <body className="bg-[#FAF8F3] text-[#2B2B2B] overflow-x-hidden antialiased min-h-screen flex flex-col">
        {/* Global ambient blobs — persistent across all pages */}
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden>
          <AnimatedBackground variant="light" />
        </div>
        <AuthProvider>
          <QueryProvider>
            <LanguageProvider>
              <WishlistProvider>
                <CartProvider>
                  {/* Header sits outside the flex-grow wrapper so it doesn't push down */}
                  <Header />

                  {/*
                    Main content area: flex-grow ensures it expands to fill all
                    available vertical space between header and footer, so the footer
                    is always pushed to the bottom even when page content is short.
                    pb-[6.25rem] on mobile accounts for the fixed bottom nav bar.
                  */}
                  <main className="flex-1 flex flex-col pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:pb-0">
                    <AuthRouteGuard>{children}</AuthRouteGuard>
                  </main>
                </CartProvider>
              </WishlistProvider>

              <Footer />

              <Toaster
                position="bottom-right"
                toastOptions={{
                  style: {
                    background: "#FCFAF7",
                    border: "1px solid #EAE3D2",
                    color: "#2B2B2B",
                    fontFamily: "var(--font-geist-sans)",
                    fontSize: "13px",
                  },
                }}
              />
            </LanguageProvider>
          </QueryProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
