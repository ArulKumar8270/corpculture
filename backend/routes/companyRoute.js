import express from "express";
import { isAdminOrEmployee, requireSignIn } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/permissionMiddleware.js";
import companyPublicRoutes from "./public/companyPublicRoutes.js";
import { deleteCompany, getAllCompanies, restoreCompany } from "../controllers/company/companyController.js";
import {
    approveCompanyRequest,
    createCompanyChangeRequest,
    exitCompany,
    getAllCompanyRequests,
    getMyCompanies,
    getMyCompanyRequests,
    rejectCompanyRequest,
} from "../controllers/company/companyRequestController.js";

const router = express.Router();

router.use(companyPublicRoutes);

router.get("/my-companies", requireSignIn, getMyCompanies);
router.get("/my-requests", requireSignIn, getMyCompanyRequests);
router.post("/exit/:companyId", requireSignIn, exitCompany);
router.post("/change-request/:companyId", requireSignIn, createCompanyChangeRequest);
router.get(
    "/requests",
    requireSignIn,
    isAdminOrEmployee,
    getAllCompanyRequests
);
router.put("/requests/:id/approve", requireSignIn, isAdminOrEmployee, approveCompanyRequest);
router.put("/requests/:id/reject", requireSignIn, isAdminOrEmployee, rejectCompanyRequest);

router.get(
    "/all",
    requireSignIn,
    (req, res, next) => {
        if (Number(req.user?.role) === 3) return next();
        return requirePermission("otherSettingsAllCompany", "view")(req, res, next);
    },
    getAllCompanies
);

router.post("/restore/:id", isAdminOrEmployee, restoreCompany);
router.delete("/delete/:id", isAdminOrEmployee, deleteCompany);

export default router;
