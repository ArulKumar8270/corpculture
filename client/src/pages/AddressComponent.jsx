import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { Button, TextField } from "@mui/material";
import { useAuth } from "../context/auth";
import SeoData from "../SEO/SeoData";
import ProfileCompanies from "./user/ProfileCompanies";

const AddressComponent = () => {
    const { auth, setAuth } = useAuth();
    const [address, setAddress] = useState(auth?.user?.address || "");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setAddress(auth?.user?.address || "");
    }, [auth?.user?.address]);

    const handleSaveAddress = async (e) => {
        e.preventDefault();
        if (!auth?.user?._id) {
            toast.error("Please login to edit address.");
            return;
        }
        try {
            setSaving(true);
            const { data } = await axios.post(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/auth/update-details`,
                {
                    _id: auth.user._id,
                    address,
                }
            );
            if (data?.success) {
                const nextAuth = {
                    ...auth,
                    user: {
                        ...auth.user,
                        address: data.user?.address ?? address,
                    },
                };
                setAuth(nextAuth);
                localStorage.setItem("auth", JSON.stringify(nextAuth));
                toast.success("Address updated.");
            } else {
                toast.error(data?.message || "Failed to update address.");
            }
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to update address.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <SeoData title="Manage Addresses | Corp Culture" />
            <div className="w-full max-w-4xl mx-auto p-4">
                <h1 className="text-2xl font-bold text-gray-800 mb-4">Manage Addresses</h1>
                <form
                    onSubmit={handleSaveAddress}
                    className="bg-white rounded-2xl shadow p-4 mb-6 flex flex-col gap-3"
                >
                    <h2 className="text-lg font-semibold text-gray-800">Your Address</h2>
                    <TextField
                        fullWidth
                        multiline
                        minRows={3}
                        label="Address"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                    />
                    <div>
                        <Button type="submit" variant="contained" disabled={saving}>
                            {saving ? "Saving..." : "Save Address"}
                        </Button>
                    </div>
                </form>
                <div className="bg-white rounded-2xl shadow p-4">
                    <h2 className="text-lg font-semibold text-gray-800 mb-2">Company Addresses</h2>
                    <p className="text-sm text-gray-600 mb-3">
                        Billing and delivery addresses for linked companies can be requested here.
                    </p>
                    <ProfileCompanies />
                </div>
            </div>
        </>
    );
};

export default AddressComponent;
