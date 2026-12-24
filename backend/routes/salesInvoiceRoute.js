import express from "express";
import { isAdminOrEmployee, requireSignIn } from "../middleware/authMiddleware.js";
import salesInvoicePublicRoutes from "./public/salesInvoicePublicRoutes.js";
import {
    createSalesInvoice,
    updateSalesInvoice,
    deleteSalesInvoice,
    restoreSalesInvoice,
    getMySalesQuotations,
    prepareMyQuotationDownload,
    sendOrderQuotation,
    downloadOrderQuotation,
    getMyOrderSalesDocuments,
    downloadMyOrderQuotation,
    downloadMyOrderInvoice,
} from "../controllers/salesInvoice/salesInvoiceController.js";

const router = express.Router();

router.get("/my-quotations", requireSignIn, getMySalesQuotations);
router.post("/my-quotations/:id/prepare-download", requireSignIn, prepareMyQuotationDownload);
router.get("/my-orders/:orderId/documents", requireSignIn, getMyOrderSalesDocuments);
router.post("/my-orders/:orderId/quotation/download", requireSignIn, downloadMyOrderQuotation);
router.post("/my-orders/:orderId/invoice/download", requireSignIn, downloadMyOrderInvoice);
router.post("/order/:orderId/quotation", isAdminOrEmployee, sendOrderQuotation);
router.post("/order/:orderId/quotation/download", isAdminOrEmployee, downloadOrderQuotation);

router.use(salesInvoicePublicRoutes);

router.post("/create", isAdminOrEmployee, createSalesInvoice);
router.put("/update/:id", isAdminOrEmployee, updateSalesInvoice);
router.post("/restore/:id", isAdminOrEmployee, restoreSalesInvoice);
router.delete("/delete/:id", isAdminOrEmployee, deleteSalesInvoice);

export default router;