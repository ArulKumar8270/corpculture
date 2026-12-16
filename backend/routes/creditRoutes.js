import express from "express";
import { isAdmin, isAdminOrEmployee, requireSignIn } from "../middleware/authMiddleware.js";
import {
    createCredit,
    getAllCredits,
    getCreditById,
    getCreditsByCompany,
    getMyCompanyCreditBalance,
    updateCredit,
    deleteCredit,
    restoreCredit
} from "../controllers/credit/creditController.js";
import {
    listCreditOtpRecipients,
    sendCreditCheckoutOtp,
    verifyCreditCheckoutOtp,
    getSmsCreditsForAdmin,
} from "../controllers/credit/creditOtpController.js";

const router = express.Router();

// Create Credit || POST
router.post("/create", requireSignIn, isAdminOrEmployee, createCredit);

// Get available credit for logged-in company user || GET
router.get("/balance", requireSignIn, getMyCompanyCreditBalance);

// OTP for credit checkout — sent to company-selected contact persons
router.get("/otp/recipients", requireSignIn, listCreditOtpRecipients);
router.post("/otp/send", requireSignIn, sendCreditCheckoutOtp);
router.post("/otp/verify", requireSignIn, verifyCreditCheckoutOtp);
router.get("/sms-credits", requireSignIn, isAdminOrEmployee, getSmsCreditsForAdmin);

// Get All Credits || GET
router.get("/all", requireSignIn, isAdminOrEmployee, getAllCredits);

// Get Credit by ID || GET
router.get("/get/:id", requireSignIn, isAdminOrEmployee, getCreditById);

// Get Credits by Company ID || GET
router.get("/company/:companyId", requireSignIn, isAdminOrEmployee, getCreditsByCompany);

// Update Credit || PUT
router.put("/update/:id", requireSignIn, isAdminOrEmployee, updateCredit);

router.post("/restore/:id", requireSignIn, isAdminOrEmployee, restoreCredit);

// Delete Credit || DELETE
router.delete("/delete/:id", requireSignIn, isAdminOrEmployee, deleteCredit);

export default router;
