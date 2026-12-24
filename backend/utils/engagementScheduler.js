import { runBirthdayAutomation } from "../controllers/engagement/birthdayController.js";
import { runNoticeAutomation } from "../controllers/engagement/customerNoticeController.js";

export const startEngagementScheduler = () => {
    const tick = async () => {
        try {
            await runBirthdayAutomation();
            await runNoticeAutomation();
        } catch (error) {
            console.error("[engagement-scheduler]", error.message || error);
        }
    };
    setTimeout(tick, 15000);
    setInterval(tick, 60 * 60 * 1000);
};
