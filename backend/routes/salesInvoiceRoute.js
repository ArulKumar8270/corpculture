import express from "express";
import { isAdminOrEmployee } from "../middleware/authMiddleware.js";
import salesInvoicePublicRoutes from "./public/salesInvoicePublicRoutes.js";
import {
    createSalesInvoice,
    updateSalesInvoice,
    deleteSalesInvoice,
    restoreSalesInvoice,
} from "../controllers/salesInvoice/salesInvoiceController.js";

const router = express.Router();

router.use(salesInvoicePublicRoutes);

router.post("/create", isAdminOrEmployee, createSalesInvoice);
router.put("/update/:id", isAdminOrEmployee, updateSalesInvoice);
router.post("/restore/:id", isAdminOrEmployee, restoreSalesInvoice);
router.delete("/delete/:id", isAdminOrEmployee, deleteSalesInvoice);

export default router;