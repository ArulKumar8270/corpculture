import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { engagementApi } from "../../utils/engagementApi";
import SeoData from "../../SEO/SeoData";
import { EngagementHero, ui } from "../../components/Engagement/engagementUi";

const VideoPaymentReturn = () => {
    const [searchParams] = useSearchParams();
    const [state, setState] = useState({ loading: true, paid: false, message: "Confirming payment..." });

    useEffect(() => {
        const orderId = searchParams.get("order_id") || searchParams.get("hdfcOrderId") || localStorage.getItem("videoHdfcOrderId") || "";
        if (!orderId) {
            setState({ loading: false, paid: false, message: "Payment order id missing" });
            return;
        }
        engagementApi
            .confirmVideoPayment(orderId)
            .then(({ data }) => {
                setState({
                    loading: false,
                    paid: Boolean(data.paid),
                    message: data.paid ? "Payment successful" : `Payment status: ${data.status || "Pending"}`,
                });
                if (data.paid) localStorage.removeItem("videoHdfcOrderId");
            })
            .catch((error) => {
                setState({ loading: false, paid: false, message: error.response?.data?.message || "Payment confirmation failed" });
            });
    }, [searchParams]);

    return (
        <div className={ui.page}>
            <SeoData title="Video Payment" />
            <div className="max-w-xl mx-auto">
                <EngagementHero eyebrow="Video service" title="Video Payment" subtitle={state.message} />
                <div className={ui.card}>
                    <div className={`text-lg font-bold mb-4 ${state.paid ? "text-emerald-600" : "text-slate-700"}`}>{state.message}</div>
                    <Link className={ui.btn} to="/video-service">Back to Video Service</Link>
                </div>
            </div>
        </div>
    );
};

export default VideoPaymentReturn;
