import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { PageStateProvider } from "@/contexts/PageStateContext";
import { CompareProvider } from "@/store/CompareContext";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { PageTransition } from "@/components/layout/PageTransition";
import { Home } from "@/pages/Home";
import { Shop } from "@/pages/Shop";
import { ProductDetails } from "@/pages/ProductDetails";
import { AIStylist } from "@/pages/AIStylist";
import { FaceAnalysis } from "@/pages/FaceAnalysis";
import { VirtualTryOn } from "@/pages/VirtualTryOn";
import { Compare } from "@/pages/Compare";
import { Recommendations } from "@/pages/Recommendations";
import { Wishlist } from "@/pages/Wishlist";
import { Profile } from "@/pages/Profile";
import { Auth } from "@/pages/Auth";
import { AdminDashboard } from "@/pages/admin/AdminDashboard";

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PageStateProvider>
          <CompareProvider>
            <div className="flex min-h-screen w-full min-w-0 flex-col overflow-x-clip bg-white text-[#1A1A1A]">
              <Navbar />
              <main className="w-full min-w-0 flex-1 overflow-x-clip">
                <PageTransition>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/shop" element={<Shop />} />
                    <Route path="/products/:id" element={<ProductDetails />} />
                    <Route path="/stylist" element={<AIStylist />} />
                    <Route path="/face-analysis" element={<FaceAnalysis />} />
                    <Route path="/try-on" element={<VirtualTryOn />} />
                    <Route path="/compare" element={<Compare />} />
                    <Route path="/recommendations" element={<Recommendations />} />
                    <Route path="/wishlist" element={<Wishlist />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/auth" element={<Auth />} />
                    <Route path="/admin" element={<AdminDashboard />} />
                  </Routes>
                </PageTransition>
              </main>
              <Footer />
            </div>
          </CompareProvider>
        </PageStateProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
