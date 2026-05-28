import React, { useEffect } from "react";
import { useStore } from "@nanostores/react";
import { isAuthenticated, isAuthLoading, authActions } from "../../stores/auth";

interface AuthenticationRequiredProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export const AuthenticationRequired: React.FC<AuthenticationRequiredProps> = ({
  children,
  fallback,
}) => {
  const authenticated = useStore(isAuthenticated);
  const loading = useStore(isAuthLoading);

  useEffect(() => {
    // Initialize auth state if not already done
    if (!authenticated && !loading) {
      authActions.init();
    }
  }, [authenticated, loading]);

  useEffect(() => {
    // Redirect to login if not authenticated and not loading
    if (!authenticated && !loading) {
      if (typeof window !== "undefined") {
        window.location.href = "/";
      }
    }
  }, [authenticated, loading]);

  // Show loading state while checking authentication
  if (loading) {
    return (
      fallback || (
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      )
    );
  }

  // Only render children if authenticated
  if (authenticated) {
    return <>{children}</>;
  }

  // Return null while redirecting (prevents flash of content)
  return null;
};

export default AuthenticationRequired;
