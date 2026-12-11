import TextField from "@mui/material/TextField";
import { useState, useEffect } from "react";
import DeleteIcon from "@mui/icons-material/Delete";
import MenuItem from "@mui/material/MenuItem";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import Select from "@mui/material/Select";
import Chip from "@mui/material/Chip";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import { toast } from "react-toastify";
import { useNavigate, useParams, Link } from "react-router-dom";
import ImageIcon from "@mui/icons-material/Image";
import Spinner from "../../components/Spinner";
import axios from "axios";
import FormData from "form-data";
import { useAuth } from "../../context/auth";
import ScrollToTopOnRouteChange from "./../../utils/ScrollToTopOnRouteChange";
import SeoData from "../../SEO/SeoData";
import { DEFAULT_PRICE_COMPANY_ID } from "../../utils/productPricing";

const groupPriceRangesByCompany = (ranges = []) => {
    const groups = new Map();
    ranges.forEach((range, index) => {
        const companyId = range?.companyId || DEFAULT_PRICE_COMPANY_ID;
        const companyName =
            range?.companyName ||
            (companyId === DEFAULT_PRICE_COMPANY_ID || range?.isDefault
                ? "Default"
                : String(companyId));
        if (!groups.has(companyId)) {
            groups.set(companyId, {
                companyId,
                companyName,
                items: [],
            });
        }
        groups.get(companyId).items.push({ range, index });
    });

    return Array.from(groups.values()).sort((a, b) => {
        if (a.companyId === DEFAULT_PRICE_COMPANY_ID) return -1;
        if (b.companyId === DEFAULT_PRICE_COMPANY_ID) return 1;
        return String(a.companyName).localeCompare(String(b.companyName));
    });
};

const EditProduct = () => {
    const { auth } = useAuth();
    const navigate = useNavigate();
    const { productId } = useParams();
    const [loading, setLoading] = useState(true);
    const [highlights, setHighlights] = useState([]);
    const [highlightInput, setHighlightInput] = useState();
    const [specs, setSpecs] = useState([]);
    const [specsInput, setSpecsInput] = useState({
        title: "",
        description: "",
    });

    const [priceRange, setPriceRange] = useState([]);
    const [priceRangeInput, setPriceRangeInput] = useState({
        companyId: DEFAULT_PRICE_COMPANY_ID,
        companyName: "Default",
        isDefault: true,
        from: "",
        to: "",
        price: "",
        commission: "",
    });
    const [companies, setCompanies] = useState([]);
    const [companiesLoading, setCompaniesLoading] = useState(false);

    const [commission, setCommission] = useState([]);
    const [commissionInput, setCommissionInput] = useState({
        from: "",
        to: "",
        commission: "",
    });
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [price, setPrice] = useState();
    const [discountPrice, setDiscountPrice] = useState();
    const [category, setCategory] = useState("");
    const [stock, setStock] = useState();
    const [warranty, setWarranty] = useState();
    const [corpcultureWarranty, setCorpcultureWarranty] = useState("");
    const [orderReferenceNo, setOrderReferenceNo] = useState("");
    const [brand, setBrand] = useState("");
    const [images, setImages] = useState([]);
    const [imagesPreview, setImagesPreview] = useState([]);
    const [oldImages, setOldImages] = useState([]);
    const [oldLogo, setOldLogo] = useState();
    const [removedImages, setRemovedImages] = useState([]);
    const [logo, setLogo] = useState(null);
    const [logoPreview, setLogoPreview] = useState("");
    const [categories, setCategories] = useState([]);

    const [deliveryCharge, setDeliveryCharge] = useState();
    const [installationCost, setInstallationCost] = useState();
    const [weight, setWeight] = useState();
    const [length, setLength] = useState();
    const [width, setWidth] = useState();
    const [height, setHeight] = useState();
    const [hsn, setHsn] = useState("");
    const [gstTypeIds, setGstTypeIds] = useState([]);
    const [gstOptions, setGstOptions] = useState([]);



    // max image size 500kb
    const MAX_IMAGE_SIZE = 500 * 1024;
    const MAX_IMAGES_COUNT = 4; // Maximum number of allowed images


    useEffect(() => {
        const fetchCategories = async () => {
            try {
                const res = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/category/all`, // Assuming this is your endpoint
                    {
                        headers: {
                            Authorization: auth?.token,
                        },
                    }
                );

                if (res.status === 200) {
                    setCategories(res.data.categories);
                }
                setLoading(false);
            } catch (error) {
                console.error("Error fetching categories:", error);
                toast.error(
                    error.response?.data?.message ||
                    "Error fetching categories. Please try again."
                );
            }
        };

        const fetchGstOptions = async () => {
            try {
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/gst`,
                    {
                        headers: {
                            Authorization: auth?.token,
                        },
                    }
                );
                if (data?.success) {
                    setGstOptions(Array.isArray(data.gst) ? data.gst : []);
                } else {
                    toast.error(data?.message || "Failed to fetch GST options.");
                }
            } catch (error) {
                console.error("Error fetching GST options:", error);
                toast.error("Something went wrong while fetching GST options.");
            }
        };

        const fetchCompanies = async () => {
            try {
                setCompaniesLoading(true);
                const { data } = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL}/api/v1/company/all?limit=1000`,
                    {
                        headers: {
                            Authorization: auth?.token,
                        },
                    }
                );
                if (data?.success) {
                    setCompanies(Array.isArray(data.companies) ? data.companies : []);
                }
            } catch (error) {
                console.error("Error fetching companies:", error);
                toast.error("Could not load company list for price ranges.");
            } finally {
                setCompaniesLoading(false);
            }
        };

        if (auth?.token) {
            fetchCategories();
            fetchGstOptions();
            fetchCompanies();
        }
    }, [auth?.token]);

    const groupedPriceRanges = groupPriceRangesByCompany(priceRange);

    const handleSpecsChange = (e) => {
        setSpecsInput({ ...specsInput, [e.target.name]: e.target.value });
    };

    const addSpecs = () => {
        if (!specsInput.title.trim() && !specsInput.description.trim()) return;
        setSpecs([...specs, specsInput]);
        setSpecsInput({ title: "", description: "" });
    };


    const handleCommissionChange = (e) => {
        setCommissionInput({ ...commissionInput, [e.target.name]: e.target.value });
    };

    const addCommission = () => {
        if (!commissionInput.from.trim() && !commissionInput.to.trim() && !commissionInput.commission.trim()) return;
        setCommission([...commission, commissionInput]);
        setCommissionInput({ from: "", to: "", commission: "" });
    };

    const handlerpiceRange = (e) => {
        setPriceRangeInput({ ...priceRangeInput, [e.target.name]: e.target.value });
    };

    const handlePriceRangeCompanyChange = (e) => {
        const companyId = e.target.value;
        if (companyId === DEFAULT_PRICE_COMPANY_ID) {
            setPriceRangeInput((prev) => ({
                ...prev,
                companyId: DEFAULT_PRICE_COMPANY_ID,
                companyName: "Default",
                isDefault: true,
            }));
            return;
        }
        const company = companies.find((c) => c._id === companyId);
        setPriceRangeInput((prev) => ({
            ...prev,
            companyId,
            companyName: company?.companyName || "",
            isDefault: false,
        }));
    };

    const addPriceRange = () => {
        if (!priceRangeInput.from.trim() && !priceRangeInput.to.trim() && !priceRangeInput.price.trim()) return;
        setPriceRange([
            ...priceRange,
            {
                ...priceRangeInput,
                companyId: priceRangeInput.companyId || DEFAULT_PRICE_COMPANY_ID,
                companyName:
                    priceRangeInput.companyName ||
                    (priceRangeInput.companyId === DEFAULT_PRICE_COMPANY_ID
                        ? "Default"
                        : ""),
                isDefault:
                    !priceRangeInput.companyId ||
                    priceRangeInput.companyId === DEFAULT_PRICE_COMPANY_ID,
            },
        ]);
        setPriceRangeInput({
            companyId: DEFAULT_PRICE_COMPANY_ID,
            companyName: "Default",
            isDefault: true,
            from: "",
            to: "",
            price: "",
            commission: "",
        });
    };

    const addHighlight = () => {
        if (!highlightInput?.trim()) return;
        setHighlights([...highlights, highlightInput]);
        setHighlightInput("");
    };

    const deleteHighlight = (index) => {
        setHighlights(highlights.filter((h, i) => i !== index));
    };

    const deleteSpec = (index) => {
        setSpecs(specs.filter((s, i) => i !== index));
    };

    const deleteCommission = (index) => {
        setCommission(commission.filter((s, i) => i !== index));
    };
    const deletePriceRange = (index) => {
        setPriceRange(priceRange.filter((s, i) => i !== index));
    };

    const handleLogoChange = (e) => {
        const file = e.target.files[0];

        if (file.size > MAX_IMAGE_SIZE) {
            toast.warning("Logo image size exceeds 500 KB!");
            return;
        }

        if (oldLogo)
            setRemovedImages((prev) => {
                return [...prev, oldLogo.public_id];
            });
        setOldLogo(null);
        const reader = new FileReader();

        reader.onload = () => {
            if (reader.readyState === 2) {
                setLogoPreview(reader.result);
                setLogo(reader.result);
            }
        };

        reader.readAsDataURL(e.target.files[0]);
    };

    const handleProductImageChange = (e) => {
        const files = Array.from(e.target.files);
        // if more than 4 images then show warning
        if (files.length > MAX_IMAGES_COUNT) {
            toast.warning("You can only upload up to 4 images");
            return;
        }

        files.forEach((file) => {
            // check for image size
            if (file.size > MAX_IMAGE_SIZE) {
                toast.warning("One of the product images exceeds 500 KB");
                // Skip the file if it exceeds the size limit
                return;
            }
            const reader = new FileReader();

            reader.onload = () => {
                if (reader.readyState === 2) {
                    setImagesPreview((old) => [...old, reader.result]);
                    setImages((old) => [...old, reader.result]);
                }
            };
            reader.readAsDataURL(file);
        });
    };

    const newProductUpdateHandler = async (e) => {
        e.preventDefault();

        // setIsSubmit(true);

        const validationErrors = [];

        if (oldImages.length <= 0 && images.length <= 0) {
            validationErrors.push("Please Add Atleast 1 Product Image");
        }

        if (validationErrors.length > 0) {
            validationErrors.forEach((error) => toast.warning(error));
            setLoading(true);
            return;
        }
        try {
            const formData = new FormData();

            formData.append("name", name);
            formData.append("description", description);
            formData.append("price", price);
            formData.append("category", category);
            formData.append("stock", stock);
            formData.append("corpcultureWarranty", corpcultureWarranty);
            formData.append("orderReferenceNo", orderReferenceNo);
            formData.append("brandName", brand);
            formData.append("logo", logo);
            formData.append("oldLogo", JSON.stringify(oldLogo));
            const appendOptional = (key, value) => {
                if (value === undefined || value === null || value === "") return;
                formData.append(key, value);
            };
            appendOptional("discountPrice", discountPrice);
            appendOptional("warranty", warranty);
            appendOptional("installationCost", installationCost);
            appendOptional("deliveryCharge", deliveryCharge);
            appendOptional("weight", weight);
            appendOptional("length", length);
            appendOptional("width", width);
            appendOptional("height", height);
            formData.append("hsn", hsn || "");
            if (gstTypeIds.length === 0) {
                formData.append("gstType", JSON.stringify([]));
            } else {
                gstTypeIds.forEach((id) => {
                    formData.append("gstType", id);
                });
            }

            images.forEach((image) => {
                formData.append("images", image);
            });

            highlights.forEach((h) => {
                formData.append("highlights", h);
            });

            specs.forEach((s) => {
                formData.append("specifications", JSON.stringify(s));
            });

            commission.forEach((s) => {
                formData.append("commission", JSON.stringify(s));
            });
            priceRange.forEach((s) => {
                formData.append("priceRange", JSON.stringify(s));
            });

            formData.append("oldImages", JSON.stringify(oldImages));
            // oldImages.forEach((image) => {
            // });

            removedImages.forEach((image) => {
                formData.append("removedImages", image);
            });

            // send a put request to replace data on server
            const response = await axios.patch(
                `${import.meta.env.VITE_SERVER_URL
                }/api/v1/product/update/${productId}`,
                formData,
                {
                    headers: {
                        "Content-Type": "multipart/form-data",
                        Authorization: auth?.token,
                    },
                }
            );
            // console.log(response);
            // on success->
            response.status === 201 &&
                toast.success("Product Updated Successfully!");
            navigate("/admin/dashboard/all-products");
        } catch (error) {
            console.error("Error:", error);
            setIsSubmit(false);
            //server error
            error.response.status === 500 &&
                toast.error("Something went wrong! Please try after sometime.");
        } finally {
            setLoading(true);
        }
    };

    useEffect(() => {
        // Request for prefilled values from the server
        const fetchData = async () => {
            try {
                const res = await axios.get(
                    `${import.meta.env.VITE_SERVER_URL
                    }/api/v1/product/${productId}`
                );

                // Update state with fetched product data
                setName(res.data.product.name);
                setDescription(res.data.product.description);
                setPrice(res.data.product.price);
                setDiscountPrice(res.data.product.discountPrice);
                setCategory(res.data.product.category);
                setStock(res.data.product.stock);
                setWarranty(res.data.product.warranty);
                setCorpcultureWarranty(res.data.product.corpcultureWarranty || "");
                setOrderReferenceNo(res.data.product.orderReferenceNo || "");
                setBrand(res.data.product.brand.name);
                setHighlights(res.data.product.highlights || []);
                setSpecs(res.data.product.specifications || []);
                setCommission(res.data.product.commission || []);
                setPriceRange(
                    (res.data.product.priceRange || []).map((range) => ({
                        ...range,
                        companyId: range.companyId || DEFAULT_PRICE_COMPANY_ID,
                        companyName:
                            range.companyName ||
                            (!range.companyId || range.companyId === DEFAULT_PRICE_COMPANY_ID
                                ? "Default"
                                : ""),
                        isDefault:
                            range.isDefault === true ||
                            !range.companyId ||
                            range.companyId === DEFAULT_PRICE_COMPANY_ID,
                    }))
                );
                setInstallationCost(res.data.product.installationCost || 0);
                setDeliveryCharge(res.data.product.deliveryCharge || 0);
                setWeight(res.data.product.weight || 0);
                setLength(res.data.product.length || 0);
                setWidth(res.data.product.width || 0);
                setHeight(res.data.product.height || 0);
                setHsn(res.data.product.hsn || "");
                if (Array.isArray(res.data.product.gstType)) {
                    setGstTypeIds(
                        res.data.product.gstType.map((gst) =>
                            typeof gst === "object" ? gst._id : gst
                        )
                    );
                } else if (res.data.product.gstType?._id) {
                    setGstTypeIds([res.data.product.gstType._id]);
                } else {
                    setGstTypeIds([]);
                }
                setOldLogo(() => {
                    return {
                        url: res.data.product.brand.logo.url,
                        public_id: res.data.product.brand.logo.public_id,
                    };
                });
                {
                    res.data.product.images.map((image) => {
                        setOldImages((prevImages) => [
                            ...prevImages,
                            { url: image.url, public_id: image.public_id },
                        ]);
                    });
                }

                setLoading(false);
            } catch (error) {
                console.error("Error fetching data:", error);

                // Server error
                error.response?.status === 500 &&
                    toast.error(
                        "Something went wrong! Please try again later."
                    );
            }
        };
        // Initial call to fetch data from the server
        fetchData();
    }, [productId]);

    return (
        <>
            <SeoData title="New/Update Product | Flipkart" />
            <ScrollToTopOnRouteChange />

            {loading ? (
                <div className="relative h-full">
                    <Spinner />
                </div>
            ) : (
                <div className="min-h-screen bg-gradient-to-br from-[#e6fbff] to-[#f7fafd] flex items-center justify-center py-8">
                    <form
                        onSubmit={newProductUpdateHandler}
                        encType="multipart/form-data"
                        className="flex flex-col sm:flex-row bg-white rounded-2xl shadow-2xl p-2 sm:p-8 w-full max-w-4xl"
                        id="mainForm"
                    >
                        <div className="flex flex-col flex-1 gap-3 m-2 ">
                            <TextField
                                label="Name"
                                variant="outlined"
                                size="small"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                            <TextField
                                label="Description"
                                multiline
                                rows={2}
                                required
                                variant="outlined"
                                size="small"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                            />
                            <div className="flex gap-2 justify-between">
                                <TextField
                                    label="HSN"
                                    variant="outlined"
                                    size="small"
                                    fullWidth
                                    value={hsn}
                                    onChange={(e) => setHsn(e.target.value)}
                                    placeholder="Enter HSN"
                                />
                                <FormControl fullWidth size="small" variant="outlined">
                                    <InputLabel id="edit-product-gst-type-label">GST Type</InputLabel>
                                    <Select
                                        labelId="edit-product-gst-type-label"
                                        multiple
                                        value={gstTypeIds}
                                        onChange={(e) => setGstTypeIds(e.target.value)}
                                        label="GST Type"
                                        renderValue={(selected) => (
                                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                                                {selected.map((value) => {
                                                    const selectedGst = gstOptions.find(
                                                        (gst) => gst._id === value
                                                    );
                                                    return selectedGst ? (
                                                        <Chip
                                                            key={value}
                                                            label={`${selectedGst.gstType} (${selectedGst.gstPercentage}%)`}
                                                            size="small"
                                                        />
                                                    ) : null;
                                                })}
                                            </Box>
                                        )}
                                    >
                                        {gstOptions.map((gst) => (
                                            <MenuItem key={gst._id} value={gst._id}>
                                                {gst.gstType} ({gst.gstPercentage}%)
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            </div>
                            <div className="flex gap-2 justify-between">
                                <TextField
                                    label="Price"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    required
                                    value={price}
                                    onChange={(e) => setPrice(e.target.value)}
                                />
                                <TextField
                                    label="Delivery/Freight Charges"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    value={deliveryCharge}
                                    onChange={(e) => setDeliveryCharge(e.target.value)}
                                />
                                <TextField
                                    label="installationCose"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    value={installationCost}
                                    onChange={(e) => setInstallationCost(e.target.value)}
                                />
                                <TextField
                                    label="Discount Price"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    required
                                    value={discountPrice}
                                    onChange={(e) =>
                                        setDiscountPrice(e.target.value)
                                    }
                                />
                            </div>
                            <h2 className="font-medium">Courier Details</h2>
                            <div className="flex gap-2 justify-between">
                                <TextField
                                    label="Weight (kg)"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                            step: 0.01,
                                        },
                                    }}
                                    value={weight}
                                    onChange={(e) => setWeight(e.target.value)}
                                />
                                <TextField
                                    label="Length (cm)"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    value={length}
                                    onChange={(e) => setLength(e.target.value)}
                                />
                                <TextField
                                    label="Width (cm)"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    value={width}
                                    onChange={(e) => setWidth(e.target.value)}
                                />
                                <TextField
                                    label="Height (cm)"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    value={height}
                                    onChange={(e) => setHeight(e.target.value)}
                                />
                            </div>
                            <div className="flex justify-between gap-4">
                                <TextField
                                    label="Category"
                                    select
                                    fullWidth
                                    variant="outlined"
                                    size="small"
                                    required
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value)}
                                >
                                    {categories.map((el, i) => (
                                        <MenuItem value={el.name} key={i}>
                                            {el.name}
                                        </MenuItem>
                                    ))}
                                </TextField>
                                <TextField
                                    label="Stock"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    required
                                    value={stock}
                                    onChange={(e) => setStock(e.target.value)}
                                />
                                <TextField
                                    label="Warranty"
                                    type="number"
                                    variant="outlined"
                                    size="small"
                                    InputProps={{
                                        inputProps: {
                                            min: 0,
                                        },
                                    }}
                                    required
                                    value={warranty}
                                    onChange={(e) => setWarranty(e.target.value)}
                                />
                            </div>
                            <div className="flex gap-2 justify-between">
                                <TextField
                                    label="Corpculture Warranty"
                                    variant="outlined"
                                    size="small"
                                    placeholder="e.g. 2 Years Extended"
                                    value={corpcultureWarranty}
                                    onChange={(e) => setCorpcultureWarranty(e.target.value)}
                                />
                                {/* <TextField
                                    label="Order Reference No"
                                    variant="outlined"
                                    size="small"
                                    placeholder="e.g. ORD-REF-001"
                                    value={orderReferenceNo}
                                    onChange={(e) => setOrderReferenceNo(e.target.value)}
                                /> */}
                            </div>

                            <div className="flex flex-col gap-2">
                                <div className="flex justify-between items-center border rounded-2xl overflow-hidden">
                                    <input
                                        value={highlightInput}
                                        onChange={(e) =>
                                            setHighlightInput(e.target.value)
                                        }
                                        type="text"
                                        placeholder="Highlight"
                                        className="px-3 py-2 flex-1 outline-none border-none bg-[#f7fafd]"
                                    />
                                    <span
                                        onClick={() => addHighlight()}
                                        className="py-2 px-6 bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white rounded-r-2xl hover:shadow-lg cursor-pointer font-semibold transition"
                                    >
                                        Add
                                    </span>
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    {highlights?.map((h, i) => (
                                        <div
                                            key={i}
                                            className="flex justify-between rounded-xl items-center py-1 px-3 bg-[#e6fbff]"
                                        >
                                            <p className="text-[#019ee3] text-sm font-medium">
                                                {h}
                                            </p>
                                            <span
                                                onClick={() => deleteHighlight(i)}
                                                className="text-red-600 hover:bg-red-100 p-1 rounded-full cursor-pointer"
                                            >
                                                <DeleteIcon />
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <h2 className="font-medium">Brand Details</h2>
                            <div className="flex flex-col sm:flex-row justify-between gap-4 items-start">
                                <TextField
                                    label="Brand"
                                    type="text"
                                    variant="outlined"
                                    size="small"
                                    required
                                    value={brand}
                                    onChange={(e) => setBrand(e.target.value)}
                                />
                                <div className="w-24 h-10 flex items-center justify-center border rounded-lg relative">
                                    {oldLogo ? (
                                        <img
                                            draggable="false"
                                            src={oldLogo.url}
                                            alt="Brand Logo"
                                            className="w-full h-full object-contain"
                                        />
                                    ) : !logoPreview ? (
                                        <ImageIcon />
                                    ) : (
                                        <img
                                            draggable="false"
                                            src={logoPreview}
                                            alt="Brand Logo"
                                            className="w-full h-full object-contain"
                                        />
                                    )}
                                    <span className="text-red-500 absolute -top-1 -right-[90px]">
                                        *
                                        <span className=" text-[10px] text-gray-500">
                                            (max 500KB)
                                        </span>
                                    </span>
                                </div>
                                <label className="rounded bg-primaryBlue text-center cursor-pointer text-white py-2 px-2.5 shadow hover:shadow-lg">
                                    <input
                                        type="file"
                                        name="logo"
                                        accept="image/*"
                                        onChange={handleLogoChange}
                                        className="hidden"
                                    />
                                    Choose Logo
                                </label>
                            </div>

                            <h2 className="font-medium">
                                Specifications{" "}
                                <span className="text-xs text-gray-500">
                                    (at least 2 required)
                                </span>
                            </h2>

                            <div className="flex justify-between gap-2 items-center">
                                <TextField
                                    value={specsInput.title}
                                    onChange={handleSpecsChange}
                                    name="title"
                                    label="Name"
                                    placeholder="Model No."
                                    variant="outlined"
                                    size="small"
                                />
                                <TextField
                                    value={specsInput.description}
                                    onChange={handleSpecsChange}
                                    name="description"
                                    label="Description"
                                    placeholder="WJDK42DF5"
                                    variant="outlined"
                                    size="small"
                                />
                                <span
                                    onClick={() => addSpecs()}
                                    className="py-2 px-6 bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white rounded-2xl hover:shadow-lg cursor-pointer font-semibold transition"
                                >
                                    Add
                                </span>
                            </div>

                            <div className="flex flex-col gap-2">
                                {specs?.map((spec, i) => (
                                    <div
                                        key={i}
                                        className="flex justify-between gap-2 sm:gap-5 items-center text-sm rounded-xl bg-[#e6fbff] py-1 px-3"
                                    >
                                        <p className="text-[#019ee3] font-medium">
                                            {spec.title}
                                        </p>
                                        <p>{spec.description}</p>
                                        <span
                                            onClick={() => deleteSpec(i)}
                                            className="text-red-600 hover:bg-red-200 bg-red-100 p-1 rounded-full cursor-pointer"
                                        >
                                            <DeleteIcon />
                                        </span>
                                    </div>
                                ))}
                            </div>
                            {/* <h2 className="font-medium">
                                Set Commission Range
                            </h2>
                            <div className="flex justify-between gap-2 items-center">
                                <TextField
                                    value={commissionInput.from}
                                    onChange={handleCommissionChange}
                                    name="from"
                                    label="from"
                                    placeholder="from"
                                    variant="outlined"
                                    size="small"
                                />
                                <TextField
                                    value={commissionInput.to}
                                    onChange={handleCommissionChange}
                                    name="to"
                                    label="To"
                                    placeholder="WJDK42DF5"
                                    variant="outlined"
                                    size="small"
                                />
                                <TextField
                                    value={commissionInput.commission}
                                    onChange={handleCommissionChange}
                                    name="commission"
                                    label="Commission"
                                    placeholder="WJDK42DF5"
                                    variant="outlined"
                                    size="small"
                                />
                                <span
                                    onClick={() => addCommission()}
                                    className="py-2 px-6 bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white rounded-2xl hover:shadow-lg cursor-pointer font-semibold transition"
                                >
                                    Add
                                </span>
                            </div>
                            <div className="flex flex-col gap-2">
                                {commission?.map((commisson, i) => (
                                    <div
                                        key={i}
                                        className="flex justify-between gap-2 sm:gap-5 items-center text-sm rounded-xl bg-[#e6fbff] py-1 px-3"
                                    >
                                        <p className="text-[#019ee3] font-medium">
                                            {commisson.from}
                                        </p>
                                        <p>{commisson.to}</p>
                                        <p>{commisson.commission}</p>
                                        <span
                                            onClick={() => deleteCommission(i)}
                                            className="text-red-600 hover:bg-red-200 bg-red-100 p-1 rounded-full cursor-pointer"
                                        >
                                            <DeleteIcon />
                                        </span>
                                    </div>
                                ))}
                            </div> */}
                            <h2 className="font-medium">
                                Set Product Price Range
                            </h2>
                            <p className="text-sm text-gray-500 -mt-1">
                                Choose Default for normal customers, or a company for company-login pricing.
                            </p>
                            <div className="flex flex-wrap justify-between gap-2 items-center">
                                <FormControl size="small" variant="outlined" sx={{ minWidth: 180, flex: 1 }}>
                                    <InputLabel id="edit-price-range-company-label">Company</InputLabel>
                                    <Select
                                        labelId="edit-price-range-company-label"
                                        value={priceRangeInput.companyId || DEFAULT_PRICE_COMPANY_ID}
                                        label="Company"
                                        onChange={handlePriceRangeCompanyChange}
                                        disabled={companiesLoading}
                                    >
                                        <MenuItem value={DEFAULT_PRICE_COMPANY_ID}>Default (All customers)</MenuItem>
                                        {companiesLoading ? (
                                            <MenuItem disabled value="__loading">
                                                Loading companies…
                                            </MenuItem>
                                        ) : (
                                            companies.map((company) => (
                                                <MenuItem key={company._id} value={company._id}>
                                                    {company.companyName}
                                                </MenuItem>
                                            ))
                                        )}
                                    </Select>
                                </FormControl>
                                <TextField
                                    value={priceRangeInput.from}
                                    onChange={handlerpiceRange}
                                    name="from"
                                    label="Qty From"
                                    placeholder="1"
                                    variant="outlined"
                                    size="small"
                                />
                                <TextField
                                    value={priceRangeInput.to}
                                    onChange={handlerpiceRange}
                                    name="to"
                                    label="Qty To"
                                    placeholder="100"
                                    variant="outlined"
                                    size="small"
                                />
                                <TextField
                                    value={priceRangeInput.price}
                                    onChange={handlerpiceRange}
                                    name="price"
                                    label="Price"
                                    placeholder="Price"
                                    variant="outlined"
                                    size="small"
                                />
                                <TextField
                                    value={priceRangeInput.commission}
                                    onChange={handlerpiceRange}
                                    name="commission"
                                    label="Commission"
                                    placeholder="Commission"
                                    variant="outlined"
                                    size="small"
                                />
                                <span
                                    onClick={() => addPriceRange()}
                                    className="py-2 px-6 bg-gradient-to-r from-[#019ee3] to-[#afcb09] text-white rounded-2xl hover:shadow-lg cursor-pointer font-semibold transition"
                                >
                                    Add
                                </span>
                            </div>
                            {companiesLoading && (
                                <div className="flex items-center gap-2 text-sm text-[#019ee3]">
                                    <CircularProgress size={16} />
                                    Loading company list…
                                </div>
                            )}
                            <div className="flex flex-col gap-4">
                                {groupedPriceRanges.map((group) => (
                                    <div
                                        key={group.companyId}
                                        className="rounded-xl border border-[#cfeef8] bg-white overflow-hidden"
                                    >
                                        <div className="px-3 py-2 bg-[#e6fbff] border-b border-[#cfeef8]">
                                            <p className="text-sm font-semibold text-[#019ee3]">
                                                {group.companyName}
                                                <span className="ml-2 text-xs font-medium text-gray-500">
                                                    ({group.items.length} range
                                                    {group.items.length === 1 ? "" : "s"})
                                                </span>
                                            </p>
                                        </div>
                                        <div className="flex flex-col gap-2 p-2">
                                            <div className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 px-2 text-xs font-semibold text-gray-500">
                                                <span>Qty From</span>
                                                <span>Qty To</span>
                                                <span>Price</span>
                                                <span>Commission</span>
                                                <span />
                                            </div>
                                            {group.items.map(({ range, index }) => (
                                                <div
                                                    key={`${group.companyId}-${index}`}
                                                    className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 items-center text-sm rounded-lg bg-[#f7fafd] py-1.5 px-2"
                                                >
                                                    <p>{range.from}</p>
                                                    <p>{range.to}</p>
                                                    <p>₹{range.price}</p>
                                                    <p>{range.commission || "-"}</p>
                                                    <span
                                                        onClick={() => deletePriceRange(index)}
                                                        className="text-red-600 hover:bg-red-200 bg-red-100 p-1 rounded-full cursor-pointer justify-self-end"
                                                    >
                                                        <DeleteIcon fontSize="small" />
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <h2 className="font-medium">
                                Product Images{" "}
                                <span className="ml-2 text-xs text-gray-500">
                                    (1-4 images, max 500KB each)
                                </span>
                            </h2>
                            <div className="flex gap-2 overflow-x-auto h-36 border rounded bg-gray-200 p-2">
                                {imagesPreview?.map((image, i) => (
                                    <img
                                        draggable="false"
                                        src={image}
                                        alt="Product Image"
                                        key={i}
                                        className="w-24 h-24 object-contain"
                                    />
                                ))}
                                {oldImages?.map((image, i) => (
                                    <div key={i} className="relative group">
                                        <img
                                            draggable="false"
                                            src={image.url}
                                            alt="Product"
                                            className="w-24 h-24 object-contain transition-opacity duration-300 group-hover:opacity-20"
                                        />
                                        <div
                                            onClick={() => {
                                                setOldImages((prev) =>
                                                    prev.filter(
                                                        (item) =>
                                                            item?.url !== image?.url
                                                    )
                                                );
                                                setRemovedImages((prev) => [
                                                    ...prev,
                                                    image?.public_id,
                                                ]);
                                            }}
                                            className="absolute text-red-500 text-center top-0 right-0 w-full h-full cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                                        >
                                            <span>Remove</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <label className="rounded font-medium bg-primaryBlue text-center cursor-pointer text-white p-2 shadow hover:shadow-lg my-2">
                                <input
                                    type="file"
                                    name="images"
                                    accept="image/*"
                                    multiple
                                    onChange={handleProductImageChange}
                                    className="hidden"
                                />
                                Choose Files
                            </label>
                            <div className="flex  items-center gap-4 justify-between">
                                <input
                                    form="mainForm"
                                    type="submit"
                                    className="bg-gradient-to-r from-[#019ee3] to-[#afcb09] uppercase w-full p-3 text-white font-semibold rounded-xl shadow hover:shadow-lg cursor-pointer transition"
                                    value="Update"
                                />
                                <Link
                                    to="/admin/dashboard/all-products"
                                    className="bg-red-600 uppercase w-full p-3 text-white text-center font-semibold rounded-xl shadow hover:shadow-lg cursor-pointer transition"
                                >
                                    Cancel
                                </Link>
                            </div>
                        </div>
                    </form>
                </div>
            )}
        </>
    );
};
export default EditProduct;
