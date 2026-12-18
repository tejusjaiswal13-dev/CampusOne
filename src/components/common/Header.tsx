import { ArrowUpRight, Bell, GraduationCap, Search } from "lucide-react";
import { useApp } from "../../context/AppState";
import { useAuth } from "../../context/AuthState";

const assistantName = "Teju";

export const Header = () => {
  const { mode, reconnect, currentUser } = useAuth();
  const {
    showToast,
    setCurrentTab,
    unreadNotificationsCount,
    setIsNotificationCenterOpen,
    setIsRoleSwitcherOpen,
    setIsAIAssistantOpen,
  } = useApp();
  const initials =
    currentUser?.name
      .split(" ")
      .slice(0, 2)
      .map((n) => n[0])
      .join("") || "CO";
  return (
    <header className="co-header">
      <button
        className="co-brand"
        onClick={() => setCurrentTab("home")}
        aria-label="CampusOne home"
      >
        <span className="co-brand-mark">
          <GraduationCap size={23} />
        </span>
        <span>
          Campus<span className="co-brand-one">One</span>
          <small>ONE PLATFORM, ENTIRE CAMPUS</small>
        </span>
      </button>
      {currentUser && <button
        className="co-header-search"
        onClick={() => setCurrentTab("search")}
      >
        <Search size={17} />
        <span>Search your campus</span>
        <ArrowUpRight size={15} />
      </button>}
      <div className="co-header-actions">
        {currentUser && (
          <button
            aria-label={`Open Campus Assistant · ${assistantName}`}
            className="co-icon-button"
            style={{ minWidth: 40, fontSize: 13, fontWeight: 600 }}
            onClick={() => setIsAIAssistantOpen(true)}
          >
            {assistantName}
          </button>
        )}
        {mode === "demo" && import.meta.env.VITE_LOCAL_PRESENTATION !== "true" && (
          <button
            onClick={() => reconnect().catch(() => showToast("Campus server unavailable. Check your connection and try again.", "error"))}
            title="Retry server connection"
            aria-label="Demo/offline mode. Tap to retry server connection"
            className="text-xs px-2 py-1 bg-amber-50 rounded-lg"
          >
            <span className="co-connection-full">Demo/offline mode</span>
            <span className="co-connection-short" aria-hidden="true">
              Offline
            </span>
          </button>
        )}
        {mode === "demo" && (
          <button
            className="co-demo-pill"
            onClick={() => setIsRoleSwitcherOpen(true)}
          >
            Demo <span>· Switch profile</span>
          </button>
        )}
        {currentUser && (
          <>
            <button
              className="co-icon-button"
              aria-label={`Notifications, ${unreadNotificationsCount} unread`}
              onClick={() => setIsNotificationCenterOpen(true)}
            >
              <Bell size={20} />
              {unreadNotificationsCount > 0 && <i />}
            </button>
            <button
              className="co-avatar"
              aria-label="Open your profile"
              onClick={() => setCurrentTab("profile")}
            >
              {initials}
            </button>
          </>
        )}
      </div>
    </header>
  );
};
