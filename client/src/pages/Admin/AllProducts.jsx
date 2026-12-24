import { useEffect, useState, useMemo } from "react";
import axios from "axios";
import Spinner from "../../components/Spinner";
import { useAuth } from "../../context/auth";
import { toast } from "react-toastify";
import { Link } from "react-router-dom";
import { DataGrid } from "@mui/x-data-grid";
import Rating from "@mui/material/Rating";
import Actions from "./Actions";
import SeoData from "../../SEO/SeoData";
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Chip } from "@mui/material";
import TrashStatusToggle from "../../components/TrashStatusToggle";
import { buildTrashListUrl, isTrashView } from "../../utils/trashApi";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

const AllProducts = () => {
    const { auth, userPermissions } = useAuth();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [exportingExcel, setExportingExcel] = useState(false);
    const [viewMode, setViewMode] = useState("active");

    const hasPermission = (key) => {
        return userPermissions.some(p => p.key === key && p.actions.includes('edit')) || auth?.user?.role === 1;
    };

    const fetchProducts = async () => {
        try {
            setLoading(true);
            const url = buildTrashListUrl(
                `${import.meta.env.VITE_SERVER_URL}/api/v1/product/seller-product`,
                viewMode
            );
            const res = await axios.get(url, {
                headers: {
                    Authorization: auth.token,
                },
            });

            if (res.data?.products) {
                setProducts(res.data.products);
            } else {
                setProducts([]);
            }
            setLoading(false);
        } catch (error) {
            console.error("Error fetching data:", error);
            setLoading(false);
            error.response?.status === 500 &&
                toast.error(
                    "Something went wrong! Please try after sometime."
                );
        }
    };

    useEffect(() => {
        if (auth.token) {
            fetchProducts();
        }
    }, [auth.token, viewMode]);
    //update products details on client side after deletion
    const updateDeletedProduct = () => {
        fetchProducts();
    };

    const columns = useMemo(() => [
        {
            field: "id",
            headerName: "Product ID",
            minWidth: 100,
            flex: 0.5,
        },
        {
            field: "name",
            headerName: "Name",
            minWidth: 200,
            flex: 1,
            renderCell: (params) => {
                return (
                    <div className="flex items-center gap-2">
                        <div className="w-10 h-10 rounded-full">
                            <img
                                draggable="false"
                                src={params.row.image}
                                alt={params.row.name}
                                className="w-full h-full rounded-full object-cover"
                            />
                        </div>
                        {params.row.name}
                    </div>
                );
            },
        },
        {
            field: "category",
            headerName: "Category",
            minWidth: 100,
            flex: 0.1,
        },
        {
            field: "stock",
            headerName: "Stock",
            type: "number",
            headerAlign: "left",
            align: "left",
            minWidth: 70,
            flex: 0.1,
            renderCell: (params) => {
                return (
                    <>
                        {params.row.stock < 10 ? (
                            <span className="font-[500] text-red-700 rounded-full bg-red-200 p-1 w-6 h-6 flex items-center justify-center">
                                {params.row.stock}
                            </span>
                        ) : (
                            <span className="">{params.row.stock}</span>
                        )}
                    </>
                );
            },
        },
        {
            field: "price",
            headerName: "Price",
            type: "number",
            minWidth: 100,
            headerAlign: "left",
            align: "left",
            flex: 0.2,
            renderCell: (params) => {
                return <span>₹{params.row.price?.toLocaleString()}</span>;
            },
        },
        {
            field: "discount_price",
            headerName: "Discount Price",
            type: "number",
            minWidth: 100,
            headerAlign: "left",
            align: "left",
            flex: 0.2,
            renderCell: (params) => {
                return (
                    <span>₹{params.row.discount_price?.toLocaleString()}</span>
                );
            },
        },
        {
            field: "rating",
            headerName: "Rating",
            type: "number",
            minWidth: 100,
            flex: 0.1,
            align: "left",
            headerAlign: "left",
            renderCell: (params) => {
                return (
                    <Rating
                        readOnly
                        value={params.row.rating}
                        size="small"
                        precision={0.5}
                    />
                );
            },
        },
        ...(isTrashView(viewMode)
            ? [{
                field: "recordStatus",
                headerName: "Status",
                minWidth: 100,
                flex: 0.2,
                renderCell: () => <Chip label="Trash" size="small" color="warning" />,
            }]
            : []),
        ...(hasPermission("salesAllProducts") ? [{
            field: "actions",
            headerName: "Actions",
            minWidth: 160,
            flex: 0.3,
            type: "number",
            sortable: false,
            renderCell: (params) => {
                return (
                    <Actions
                        name={params.row.name}
                        updateDeletedProduct={updateDeletedProduct}
                        onRestore={updateDeletedProduct}
                        viewMode={viewMode}
                        id={params.row.id}
                    />
                );
            },
        }] : [])
    ], [viewMode, auth?.user?.role, userPermissions]);

    const rows = [];

    products?.forEach((item) => {
        rows.unshift({
            id: item._id,
            name: item.name,
            image: item.images[0]?.url,
            category: item.category,
            stock: item.stock,
            price: item.price,
            discount_price: item.discountPrice,
            rating: item.ratings,
        });
    });
    const [categoryModalOpen, setCategoryModalOpen] = useState(false);
    const [categoryForm, setCategoryForm] = useState({ name: "", commission: "" });
    const [categoryErrors, setCategoryErrors] = useState({});
    const [categoryLoading, setCategoryLoading] = useState(false);

    const handleCategoryOpen = () => {
        setCategoryModalOpen(true);
        setCategoryForm({ name: "", commission: "" });
        setCategoryErrors({});
    };

    const handleCategoryClose = () => {
        setCategoryModalOpen(false);
    };

    const handleCategoryChange = (e) => {
        setCategoryForm({ ...categoryForm, [e.target.name]: e.target.value });
        setCategoryErrors({ ...categoryErrors, [e.target.name]: undefined });
    };

    /** OVERALL PRODUCTS — export full catalog to Excel (same data as grid) */
    const handleDownloadOverallProductsExcel = () => {
        if (!products?.length) {
            toast.error("No products to export.");
            return;
        }
        setExportingExcel(true);
        try {
            const rows = products.map((item) => ({
                "Product ID": String(item._id ?? ""),
                Name: item.name ?? "",
                Category: item.category ?? "",
                Stock: item.stock ?? "",
                Price: item.price ?? "",
                "Discount Price": item.discountPrice ?? "",
                Rating: item.ratings ?? "",
                "Image URL": item.images?.[0]?.url ?? "",
                Description: item.description ?? "",
            }));
            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Overall Products");
            const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
            const blob = new Blob([excelBuffer], {
                type: "application/octet-stream",
            });
            const stamp = new Date().toISOString().slice(0, 10);
            saveAs(blob, `all_products_overall_${stamp}.xlsx`);
            toast.success(`Exported ${rows.length} product(s) to Excel.`);
        } catch (err) {
            console.error("Excel export error:", err);
            toast.error("Failed to export Excel.");
        } finally {
            setExportingExcel(false);
        }
    };

    const handleCategorySubmit = async (e) => {
        e.preventDefault();
        let errors = {};
        if (!categoryForm.name.trim()) errors.name = "Category name is required";
        if (Object.keys(errors).length > 0) {
            setCategoryErrors(errors);
            return;
        }
        setCategoryLoading(true);
        try {
            // Replace with your actual API endpoint
            await axios.post(`${import.meta.env.VITE_SERVER_URL}/api/v1/category/create`, {
                name: categoryForm.name.trim(),
                commission: Number.isFinite(Number(categoryForm.commission)) ? Number(categoryForm.commission) : 0,
            }, {
                headers: { Authorization: auth.token }
            });
            toast.success("Category added successfully!");
            setCategoryModalOpen(false);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to add category");
        }
        setCategoryLoading(false);
    };
    return (
        <div className="relative p-2 w-full min-h-screen bg-gradient-to-br from-[#e6fbff] to-[#f7fafd]">
            <SeoData title="All Products - Flipkart Seller" />

            {loading ? (
                <Spinner />
            ) : (
                <div className="h-full">
                    <div className="flex justify-between items-center p-4 bg-white rounded-2xl shadow mb-4">
                        <h1 className="text-lg font-bold uppercase text-[#019ee3] tracking-wide">
                            Products
                        </h1>
                       {hasPermission("salesAllProducts") && !isTrashView(viewMode) ?  <div className="flex gap-2">
                            <Link
                                to="/admin/dashboard/add-product"
                                className="py-2 px-5 rounded-xl shadow font-semibold text-white bg-gradient-to-r from-[#019ee3] to-[#afcb09] hover:from-[#afcb09] hover:to-[#019ee3] transition"
                            >
                                + New Product
                            </Link>
                            <button
                                onClick={handleCategoryOpen}
                                className="py-2 px-5 rounded-xl shadow font-semibold text-white bg-gradient-to-r from-[#afcb09] to-[#019ee3] hover:from-[#019ee3] hover:to-[#afcb09] transition"
                            >
                                + New Category
                            </button>
                        </div> : null}
                    </div>

                    <TrashStatusToggle viewMode={viewMode} onChange={setViewMode} />

                    {hasPermission("salesAllProducts") ? (
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 mb-4 bg-gradient-to-r from-[#e6fbff] to-[#f0fff4] border border-[#019ee3] rounded-2xl shadow">
                            <div>
                                <h2 className="text-base font-bold text-gray-800">
                                    OVERALL PRODUCTS
                                </h2>
                                <p className="text-xs text-gray-600 mt-1 max-w-xl">
                                    Download the full seller product catalog shown on this page as an
                                    Excel file (ID, name, category, stock, prices, rating, image).
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleDownloadOverallProductsExcel}
                                disabled={exportingExcel || !products?.length}
                                className={`shrink-0 px-5 py-2.5 rounded-lg font-semibold text-white text-sm transition whitespace-nowrap ${
                                    exportingExcel || !products?.length
                                        ? "bg-gray-400 cursor-not-allowed"
                                        : "bg-gradient-to-r from-[#019ee3] to-[#afcb09] hover:from-[#afcb09] hover:to-[#019ee3]"
                                }`}
                            >
                                {exportingExcel ? "Preparing Excel…" : "Download in Excel"}
                            </button>
                        </div>
                    ) : null}

                    {/* Category Modal */}
                    <Dialog open={categoryModalOpen} onClose={handleCategoryClose}>
                        <DialogTitle>Add New Category</DialogTitle>
                        <form onSubmit={handleCategorySubmit}>
                            <DialogContent className="flex flex-col gap-4 min-w-[320px]">
                                <TextField
                                    label="Category Name"
                                    name="name"
                                    value={categoryForm.name}
                                    onChange={handleCategoryChange}
                                    error={!!categoryErrors.name}
                                    helperText={categoryErrors.name}
                                    fullWidth
                                    required
                                />
                            </DialogContent>
                            <DialogActions>
                                <Button onClick={handleCategoryClose} disabled={categoryLoading}>Cancel</Button>
                                <Button type="submit" variant="contained" color="primary" disabled={categoryLoading}>
                                    {categoryLoading ? "Saving..." : "Add Category"}
                                </Button>
                            </DialogActions>
                        </form>
                    </Dialog>
                    <div className="w-full h-[80vh] bg-white rounded-2xl shadow-xl border border-[#e6fbff] p-2">
                        <DataGrid
                            rows={rows}
                            columns={columns}
                            initialState={{
                                pagination: {
                                    paginationModel: {
                                        pageSize: 10,
                                    },
                                },
                            }}
                            pageSizeOptions={[10]}
                            disableRowSelectionOnClick
                            disableSelectIconOnClick
                            sx={{
                                borderRadius: 3,
                                border: 'none',
                                boxShadow: 0,
                                '& .MuiDataGrid-columnHeaders': {
                                    background: 'linear-gradient(90deg, #019ee3 0%, #afcb09 100%)',
                                    color: '#fff',
                                    fontWeight: 600,
                                    fontSize: 15,
                                },
                                '& .MuiDataGrid-row': {
                                    background: '#f7fafd',
                                },
                                '& .MuiDataGrid-cell': {
                                    borderBottom: '1px solid #e6fbff',
                                },
                                '& .MuiDataGrid-footerContainer': {
                                    background: '#e6fbff',
                                },
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export default AllProducts;
