/* eslint-disable react/jsx-key */
import { useState, useEffect, useRef, useCallback } from "react";
import Product from "../../components/ProductListing/Product";
import { useLocation, Link } from "react-router-dom";
import { toast } from "react-toastify";
import axios from "axios";
import SeoData from "../../SEO/SeoData";
import SideFilter from "../../components/ProductListing/SideFilter";
import { useAuth } from "../../context/auth";

const PRODUCTS_PER_BATCH = 8;

const Products = () => {
    const location = useLocation();
    const { auth, isAdmin } = useAuth();
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);

    const [price, setPrice] = useState([0, 200000]);
    const getCategoryFromSearch = (search) => {
        const params = new URLSearchParams(search);
        const raw = params.get("category");
        return raw ? decodeURIComponent(raw.replace(/\+/g, " ")) : "";
    };

    const [category, setCategory] = useState(() => getCategoryFromSearch(location.search));
    const [ratings, setRatings] = useState(0);
    const [products, setProducts] = useState([]);
    const [wishlistItems, setWishlistItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [visibleCount, setVisibleCount] = useState(PRODUCTS_PER_BATCH);

    const sentinelRef = useRef(null);
    const listScrollRef = useRef(null);
    const loadingMoreRef = useRef(false);
    const productsLengthRef = useRef(0);

    const visibleProducts = products.slice(0, visibleCount);
    const hasMore = visibleCount < products.length;
    productsLengthRef.current = products.length;

    const loadMore = useCallback(() => {
        if (loadingMoreRef.current) return;
        const total = productsLengthRef.current;
        setVisibleCount((prev) => {
            if (prev >= total) return prev;
            loadingMoreRef.current = true;
            setLoadingMore(true);
            const next = Math.min(prev + PRODUCTS_PER_BATCH, total);
            requestAnimationFrame(() => {
                setLoadingMore(false);
                loadingMoreRef.current = false;
            });
            return next;
        });
    }, []);

    useEffect(() => {
        const fromUrl = getCategoryFromSearch(location.search);
        setCategory(fromUrl);
        setVisibleCount(PRODUCTS_PER_BATCH);
    }, [location.search]);

    useEffect(() => {
        fetchCategories();
    }, []);

    useEffect(() => {
        const syncHeaderHeight = () => {
            const header = document.querySelector("header");
            const height = Math.ceil(header?.getBoundingClientRect().height || 68);
            document.documentElement.style.setProperty(
                "--store-header-h",
                `${height}px`
            );
        };

        syncHeaderHeight();
        window.addEventListener("resize", syncHeaderHeight);
        const header = document.querySelector("header");
        const observer = header ? new ResizeObserver(syncHeaderHeight) : null;
        if (header && observer) observer.observe(header);

        return () => {
            window.removeEventListener("resize", syncHeaderHeight);
            observer?.disconnect();
        };
    }, []);

    const fetchCategories = async () => {
        try {
            const res = await axios.get(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/category/all`,
                {
                    headers: {
                        Authorization: auth?.token,
                    },
                }
            );

            if (res.status === 200) {
                setCategories(res.data.categories);
            }
        } catch (error) {
            console.error("Error fetching categories:", error);
            toast.error(
                error.response?.data?.message ||
                "Error fetching categories. Please try again."
            );
        }
    };

    useEffect(() => {
        const fetchFilteredData = async () => {
            try {
                setLoading(true);
                setVisibleCount(PRODUCTS_PER_BATCH);
                const res = await axios.get(
                    `${
                        import.meta.env.VITE_SERVER_URL
                    }/api/v1/product/filtered-products`,
                    {
                        params: {
                            category: category,
                            priceRange: [
                                parseInt(price[0].toFixed()),
                                parseInt(price[1].toFixed()),
                            ],
                            ratings: ratings,
                        },
                    }
                );

                res.status === 404 &&
                    toast.error("No Products Found!", {
                        toastId: "productNotFound",
                    });

                res.status === 201 && setProducts(res.data.products || []);
                setLoading(false);
            } catch (error) {
                console.error("Error fetching data:", error);
                setLoading(false);

                error.response?.status === 500 &&
                    toast.error(
                        "Something went wrong! Please try after sometime.",
                        {
                            toastId: "error",
                        }
                    );
            }
        };
        fetchFilteredData();
    }, [price, category, ratings]);

    useEffect(() => {
        const fetchWishlistItems = async () => {
            try {
                const res = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/user/wishlist`,
                    {
                        headers: {
                            Authorization: auth?.token,
                        },
                    }
                );
                setWishlistItems(res.data.wishlistItems);
            } catch (error) {
                console.error(
                    "Error fetching data from wishlist product page:",
                    error
                );
                error.response?.status === 500 &&
                    toast.error("Error in Fetching Wishlist Items!", {
                        toastId: "error",
                    });
            }
        };
        auth?.token && !isAdmin && fetchWishlistItems();
    }, [auth?.token, isAdmin]);

    // Infinite scroll inside the products panel on desktop, otherwise the page
    useEffect(() => {
        if (loading || !hasMore) return;

        const node = sentinelRef.current;
        if (!node) return;

        const root =
            typeof window !== "undefined" && window.innerWidth >= 640
                ? listScrollRef.current
                : null;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && !loadingMoreRef.current) {
                    loadMore();
                }
            },
            { root, rootMargin: "160px", threshold: 0 }
        );

        observer.observe(node);
        return () => observer.disconnect();
    }, [loading, hasMore, loadMore, visibleCount]);

    // If the first batch does not fill the products panel, load the next batch
    useEffect(() => {
        if (loading || !hasMore) return;
        const list = listScrollRef.current;
        if (!list) return;
        if (window.innerWidth >= 640 && list.scrollHeight <= list.clientHeight + 200) {
            loadMore();
        }
    }, [loading, hasMore, loadMore, visibleCount, products.length]);

    return (
        <>
            <SeoData title="All Products | Corpculture" />

            <main className="w-full pt-2 pb-3 sm:mt-0 sm:h-[calc(100dvh-var(--store-header-h,4.25rem))] sm:overflow-hidden sm:flex sm:flex-col bg-gradient-to-br from-[#e6fbff] to-[#f7fafd]">
                {category && (
                    <div className="mx-3 mt-2 sm:mx-3 shrink-0 bg-white rounded-xl shadow border border-[#e6fbff] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-gray-700">
                            Showing products in{" "}
                            <span className="font-semibold text-[#019ee3]">{category}</span>
                        </p>
                        <Link
                            to="/products"
                            className="text-sm font-medium text-[#019ee3] hover:underline"
                        >
                            Clear category filter
                        </Link>
                    </div>
                )}
                <div className="flex gap-3 mt-2 sm:mt-2 sm:mx-3 items-stretch min-h-0 sm:flex-1">
                    <SideFilter
                        price={price}
                        category={category}
                        ratings={ratings}
                        setPrice={setPrice}
                        setCategory={setCategory}
                        setRatings={setRatings}
                        categories={categories}
                    />

                    <div
                        ref={listScrollRef}
                        className="flex-1 relative min-w-0 min-h-0 sm:overflow-y-auto sm:overflow-x-hidden sm:overscroll-contain"
                    >
                        {!loading && products?.length === 0 && (
                            <div className="flex flex-col items-center justify-start gap-3 bg-white shadow-xl rounded-2xl p-6 sm:p-16 border border-[#e6fbff] h-full">
                                <img
                                    draggable="true"
                                    className="w-1/2 h-44 object-contain"
                                    src="https://static-assets-web.flixcart.com/www/linchpin/fk-cp-zion/img/error-no-search-results_2353c5.png"
                                    alt="Search Not Found"
                                />
                                <h1 className="text-2xl font-medium text-[#019ee3]">
                                    Sorry, no results found!
                                </h1>
                                <p className="text-xl text-center text-primary-grey">
                                    Please check the spelling or try searching
                                    for something else.
                                </p>
                            </div>
                        )}

                        {loading ? (
                            <div className="flex flex-col items-center justify-center gap-3 min-h-[420px] bg-white rounded-2xl shadow-xl border border-[#e6fbff]">
                                <div className="w-14 h-14 border-4 border-[#019ee3]/30 border-t-[#019ee3] rounded-full animate-spin" />
                                <p className="text-sm font-medium text-[#019ee3]">
                                    Loading products…
                                </p>
                            </div>
                        ) : (
                            products?.length !== 0 && (
                                <div className="flex flex-col gap-2 pb-4 w-full bg-white rounded-2xl shadow-xl border border-[#e6fbff]">
                                    <div className="sticky top-0 z-10 w-full px-4 py-3 text-sm text-gray-500 bg-white border-b border-[#e6fbff] rounded-t-2xl">
                                        Showing {visibleProducts.length} of{" "}
                                        {products.length} products
                                    </div>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 w-full min-w-0 [&>*]:min-w-0 place-content-start pb-4 bg-[#f7fafd] rounded-b-2xl">
                                        {visibleProducts.map((product) => (
                                            <Product
                                                key={product._id}
                                                {...product}
                                                wishlistItems={wishlistItems}
                                                setWishlistItems={
                                                    setWishlistItems
                                                }
                                            />
                                        ))}
                                    </div>

                                    <div
                                        ref={sentinelRef}
                                        className="w-full flex flex-col items-center justify-center py-4 min-h-[48px]"
                                    >
                                        {loadingMore && (
                                            <div className="flex items-center gap-2 text-[#019ee3] text-sm font-medium">
                                                <span className="inline-block h-5 w-5 rounded-full border-2 border-[#019ee3] border-t-transparent animate-spin" />
                                                Loading more products…
                                            </div>
                                        )}
                                        {!hasMore && products.length > PRODUCTS_PER_BATCH && (
                                            <p className="text-sm text-gray-400">
                                                You&apos;ve reached the end
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )
                        )}
                    </div>
                </div>
            </main>
        </>
    );
};

export default Products;
