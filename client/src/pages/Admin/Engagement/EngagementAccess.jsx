import { useAuth } from "../../../context/auth";
import { ui } from "../../../components/Engagement/engagementUi";

const EngagementAccess = ({ permissionKey, children }) => {
    const { auth, userPermissions, loadingPermissions } = useAuth();
    const isAdmin = Number(auth?.user?.role) === 1;
    const allowed = isAdmin || (userPermissions || []).some(
        (permission) => permission.key === permissionKey && permission.actions?.includes("view")
    );

    if (!isAdmin && loadingPermissions) {
        return <div className={`${ui.card} text-slate-500`}>Loading...</div>;
    }

    if (!allowed) {
        return (
            <div className={ui.adminPage}>
                <div className={`${ui.card} text-slate-600`}>
                    You do not have permission to open this Customer Engagement page.
                </div>
            </div>
        );
    }

    return children;
};

export default EngagementAccess;
