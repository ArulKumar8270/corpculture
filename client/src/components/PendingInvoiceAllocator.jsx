import React, { useMemo, useState } from "react";
import { Box, CircularProgress, FormControlLabel, Checkbox, Typography } from "@mui/material";
import {
    PAYMENT_INVOICE_TYPES,
    formatPendingInvoiceLabel,
    invoiceCategoryOf,
} from "../utils/pendingInvoices";

const PendingInvoiceAllocator = ({
    loading,
    invoices,
    currentInvoiceId,
    selectedInvoiceIds,
    remainingToAllocate,
    onToggle,
}) => {
    const [typeFilters, setTypeFilters] = useState([...PAYMENT_INVOICE_TYPES]);

    const visible = useMemo(
        () =>
            (invoices || []).filter((pendingInv) => {
                if (pendingInv?._id === currentInvoiceId) return false;
                return typeFilters.includes(invoiceCategoryOf(pendingInv));
            }),
        [invoices, currentInvoiceId, typeFilters]
    );

    const toggleType = (type) => {
        setTypeFilters((prev) =>
            prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]
        );
    };

    return (
        <Box sx={{ mt: 1, border: "1px solid #ccc", borderRadius: 1, p: 1, minHeight: 56 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                Type of Invoice
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: 1 }}>
                {PAYMENT_INVOICE_TYPES.map((type) => (
                    <FormControlLabel
                        key={type}
                        control={
                            <Checkbox
                                size="small"
                                checked={typeFilters.includes(type)}
                                onChange={() => toggleType(type)}
                            />
                        }
                        label={type}
                    />
                ))}
            </Box>
            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                Invoice Number
            </Typography>
            {loading ? (
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 1, py: 2 }}>
                    <CircularProgress size={22} />
                    <Typography variant="body2" color="text.secondary">
                        Loading pending invoices...
                    </Typography>
                </Box>
            ) : visible.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                    No pending invoices for the selected type.
                </Typography>
            ) : (
                <Box sx={{ maxHeight: 220, overflow: "auto" }}>
                    {visible.map((pendingInv) => {
                        const invAmount = Number(pendingInv?.grandTotal ?? pendingInv?.totalAmount ?? 0);
                        const canSelect =
                            invAmount <= remainingToAllocate || selectedInvoiceIds.includes(pendingInv._id);
                        return (
                            <Box
                                key={pendingInv._id}
                                onClick={() => canSelect && onToggle(pendingInv)}
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 1,
                                    py: 0.5,
                                    px: 1,
                                    cursor: canSelect ? "pointer" : "not-allowed",
                                    bgcolor: selectedInvoiceIds.includes(pendingInv._id)
                                        ? "action.selected"
                                        : "transparent",
                                    borderRadius: 1,
                                }}
                            >
                                <input
                                    type="checkbox"
                                    checked={selectedInvoiceIds.includes(pendingInv._id)}
                                    onChange={() => {}}
                                    disabled={!canSelect}
                                />
                                <span>{formatPendingInvoiceLabel(pendingInv)}</span>
                            </Box>
                        );
                    })}
                </Box>
            )}
        </Box>
    );
};

export default PendingInvoiceAllocator;
