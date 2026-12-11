import express from "express";
import {
    getAllSalesInvoices,
    getSalesInvoiceById,
    getSalesInvoicesAssignedTo,
} from "../../controllers/salesInvoice/salesInvoiceController.js";

const router = express.Router();

router.post("/all", getAllSalesInvoices);
router.get("/get/:id", getSalesInvoiceById);
router.post("/assignedTo/:assignedTo?/:invoiceType", getSalesInvoicesAssignedTo);

export default router;