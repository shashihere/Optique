import AnnouncementAndNavigation from "@/sections/announcement-and-navigation/App.jsx";
import "@/sections/announcement-and-navigation/style.css";
import CustomerBrandShowcase from "@/sections/customer-brand-showcase/App.jsx";
import "@/sections/customer-brand-showcase/style.css";
import AiPhotoAndVideoSolution from "@/sections/ai-photo-and-video-solution/App.jsx";
import "@/sections/ai-photo-and-video-solution/style.css";
import ProductPageConversion from "@/sections/product-page-conversion/App.jsx";
import "@/sections/product-page-conversion/style.css";
import SolutionsByBusinessStage from "@/sections/solutions-by-business-stage/App.jsx";
import "@/sections/solutions-by-business-stage/style.css";
import CustomerTestimonials from "@/sections/customer-testimonials/App.jsx";
import "@/sections/customer-testimonials/style.css";
import VisualProductionAtScale from "@/sections/visual-production-at-scale/App.jsx";
import "@/sections/visual-production-at-scale/style.css";
import VideoTemplateGallery from "@/sections/video-template-gallery/App.jsx";
import "@/sections/video-template-gallery/style.css";
import ECommerceImageTools from "@/sections/e-commerce-image-tools/App.jsx";
import "@/sections/e-commerce-image-tools/style.css";
import EnterpriseSecurity from "@/sections/enterprise-security/App.jsx";
import "@/sections/enterprise-security/style.css";
import ResourcesForECommerce from "@/sections/resources-for-e-commerce/App.jsx";
import "@/sections/resources-for-e-commerce/style.css";
import StartSellingCallToAction from "@/sections/start-selling-call-to-action/App.jsx";
import "@/sections/start-selling-call-to-action/style.css";
import Footer from "@/sections/footer/App.jsx";
import "@/sections/footer/style.css";

export function Home() {
  return (
    <>
      <div className="announcement-and-navigation-root">
        <AnnouncementAndNavigation />
      </div>
      <div className="customer-brand-showcase-root">
        <CustomerBrandShowcase />
      </div>
      <div className="ai-photo-and-video-solution-root">
        <AiPhotoAndVideoSolution />
      </div>
      <div className="product-page-conversion-root">
        <ProductPageConversion />
      </div>
      <div className="solutions-by-business-stage-root">
        <SolutionsByBusinessStage />
      </div>
      <div className="customer-testimonials-root">
        <CustomerTestimonials />
      </div>
      <div className="visual-production-at-scale-root">
        <VisualProductionAtScale />
      </div>
      <div className="video-template-gallery-root">
        <VideoTemplateGallery />
      </div>
      <div className="e-commerce-image-tools-root">
        <ECommerceImageTools />
      </div>
      <div className="enterprise-security-root">
        <EnterpriseSecurity />
      </div>
      <div className="resources-for-e-commerce-root">
        <ResourcesForECommerce />
      </div>
      <div className="start-selling-call-to-action-root">
        <StartSellingCallToAction />
      </div>
      <div className="footer-root">
        <Footer />
      </div>
    </>
  );
}

export default Home;
