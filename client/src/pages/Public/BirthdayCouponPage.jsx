import { useState } from "react";
import toast from "react-hot-toast";
import { engagementApi } from "../../utils/engagementApi";
import SeoData from "../../SEO/SeoData";
import { Badge, EngagementHero, ui } from "../../components/Engagement/engagementUi";

const BirthdayCouponPage = () => {
    const [couponCode, setCouponCode] = useState("");
    const [coupon, setCoupon] = useState(null);

    const check = async () => {
        try {
            const { data } = await engagementApi.checkBirthdayCoupon(couponCode);
            setCoupon(data.coupon);
        } catch (error) {
            setCoupon(null);
            toast.error(error.response?.data?.message || "Coupon not found");
        }
    };

    const redeem = async () => {
        try {
            const { data } = await engagementApi.redeemBirthdayCoupon({ couponCode, redeemedBy: coupon?.personName });
            setCoupon({ ...coupon, couponUsed: true });
            toast.success(data.message);
        } catch (error) {
            toast.error(error.response?.data?.message || "Redeem failed");
        }
    };

    return (
        <div className={ui.page}>
            <SeoData title="Birthday Coupon" />
            <div className="max-w-xl mx-auto">
                <EngagementHero eyebrow="Birthday wish" title="Birthday Coupon Check" subtitle="Enter the coupon code from the birthday message." />
                <div className={`${ui.card} grid gap-3`}>
                    <input className={ui.input} placeholder="Coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} />
                    <button className={ui.btn} onClick={check}>Check coupon</button>
                    {coupon && (
                        <div className="rounded-2xl bg-[#f4fbff] border border-[#d7eef8] p-4 grid gap-2">
                            <div className="font-bold text-slate-800">{coupon.personName}</div>
                            <div className="text-sm text-slate-500">{coupon.companyName}</div>
                            <div className="text-2xl font-extrabold text-[#019ee3]">Rs.{coupon.price}</div>
                            <Badge>{coupon.couponUsed ? "Already used" : "Available"}</Badge>
                            {!coupon.couponUsed && <button className={ui.btnSoft} onClick={redeem}>Redeem coupon</button>}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default BirthdayCouponPage;
