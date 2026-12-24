export const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;

export const computeLopAmount = ({ basic, paidDays, lopDays }) => {
    const lop = Number(lopDays) || 0;
    const paid = Number(paidDays) || 0;
    const salary = Number(basic) || 0;
    const totalDays = paid + lop;
    if (lop <= 0 || salary <= 0 || totalDays <= 0) return 0;
    return roundMoney((salary / totalDays) * lop);
};

export const normalizePayslipMoney = (payslip) => {
    const earnings = { ...(payslip.earnings || {}) };
    Object.keys(earnings).forEach((key) => {
        earnings[key] = roundMoney(earnings[key]);
    });
    const deductions = { ...(payslip.deductions || {}) };
    deductions.taxPayable = roundMoney(deductions.taxPayable);
    deductions.advanceAmount = roundMoney(deductions.advanceAmount);
    deductions.lopAmount = roundMoney(
        deductions.lopAmount != null
            ? deductions.lopAmount
            : computeLopAmount({
                  basic: earnings.basic,
                  paidDays: payslip.paidDays,
                  lopDays: payslip.lopDays,
              })
    );
    return { earnings, deductions };
};
