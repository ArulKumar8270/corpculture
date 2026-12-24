import React, { useEffect, useState } from 'react';
import axios from 'axios';
import ScrollToTopOnRouteChange from "../../utils/ScrollToTopOnRouteChange";
import Banner from "./Banner/Banner";
import SeoData from "../../SEO/SeoData";
import ServiceSection from "../../components/ServiceSection";
import ProductSection from "../../components/ProductSection";
import OfferSection from "../../components/OfferSection";
import HomeCategorySearch from "../../components/HomeCategorySearch";
import { Link } from "react-router-dom";
import { useFrontHomeSettings } from '../../context/frontHomeSettings';
import { getServiceIcon } from '../../utils/serviceIcons';

const Home = () => {
    const {
        settings,
        loading,
        services: apiServices,
        homeProducts: apiProducts,
        offerCategories,
        categoryBanners,
        theme,
    } = useFrontHomeSettings();

    const [categories, setCategories] = useState([]);

    useEffect(() => {
        const fetchCategories = async () => {
            try {
                const res = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/category/all`
                );
                if (res.status === 200) {
                    setCategories(res.data.categories || []);
                }
            } catch (error) {
                console.error("Error fetching categories:", error);
            }
        };
        fetchCategories();
    }, []);

    const services = (apiServices || [])
        .filter((s) => s.visible !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((service) => ({
            id: service.id,
            title: service.title,
            icon: service.imageUrl ? (
                <img src={service.imageUrl} alt={service.title} className="object-contain" />
            ) : (
                getServiceIcon(service.iconKey)
            ),
            bgColor: `bg-gradient-to-br ${service.bgColor}`,
            description: service.description,
        }));

    const products = (apiProducts || [])
        .filter((p) => p.visible !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((product) => ({
            id: product.id,
            title: product.title,
            bgColor: `bg-gradient-to-br ${product.bgColor}`,
            status: product.status,
            image: product.image,
            categorySlug: product.categorySlug,
        }));

    const visibleOffers = (offerCategories || [])
        .filter((o) => o.visible !== false)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const pageStyle = theme
        ? {
              background: `linear-gradient(to bottom right, ${theme.homeBackgroundFrom}, ${theme.homeBackgroundTo})`,
          }
        : undefined;

    return (
        <>
            <SeoData title="Corpculture | Home — Sales, Service & Rental" />
            <ScrollToTopOnRouteChange />
            <main
                className="flex flex-col items-center gap-3 px-2 pb-5 sm:mt-2 min-h-screen"
                style={pageStyle}
            >
                <Banner />
                <div className="w-full max-w-7xl px-2">
                    <div className="rounded-3xl bg-gradient-to-r from-[#019ee3] to-[#8fbf2f] p-4 md:p-5 shadow-lg">
                        <div className="text-white font-extrabold text-lg mb-3">Customer Services</div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                            {[
                                { to: "/qr/complaint", title: "QR Complaint", text: "Log a service complaint" },
                                { to: "/qr/edit", title: "Edit Complaint", text: "Update with mobile number" },
                                { to: "/video-service", title: "Video Service", text: "Upload and pay online" },
                                { to: "/notice-board", title: "Notice Board", text: "Sales and service notices" },
                                { to: "/birthday-coupon", title: "Birthday Coupon", text: "Check or redeem coupon" },
                            ].map((item) => (
                                <Link key={item.to} to={item.to} className="bg-white/95 rounded-2xl p-3 shadow hover:-translate-y-0.5 transition">
                                    <div className="font-bold text-[#019ee3]">{item.title}</div>
                                    <div className="text-xs text-slate-500 mt-1">{item.text}</div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </div>
                {!loading && <HomeCategorySearch categories={categories} />}
                <OfferSection
                    books={visibleOffers}
                    categoryBanners={categoryBanners}
                />
                {services.length > 0 && <ServiceSection services={services} />}
                {products.length > 0 && (
                    <ProductSection products={products} categories={categories} />
                )}
            </main>
        </>
    );
};

export default Home;
