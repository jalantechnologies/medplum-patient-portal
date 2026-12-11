import { Suspense, useLayoutEffect, useRef } from "react";
import { Navigate, Outlet, useLocation } from "react-router";

import routes from "../../constants/routes";
import { useAuthenticationContext } from "../../contexts";
import { Landing, SessionLoading } from "../../pages";

const useScrollToTopOnSignInChange = (isUserAuthenticated: boolean) => {
  const wasUserAuthenticated = useRef(isUserAuthenticated);
  useLayoutEffect(() => {
    if (wasUserAuthenticated.current === isUserAuthenticated) {
      return;
    }
    wasUserAuthenticated.current = isUserAuthenticated;
    window.scrollTo(0, 0);
  }, [isUserAuthenticated]);
};

export const ProtectedRoute = () => {
  const { isUserAuthenticated } = useAuthenticationContext();
  const { pathname } = useLocation();
  useScrollToTopOnSignInChange(isUserAuthenticated);
  if (isUserAuthenticated) {
    return <Outlet />;
  }
  return pathname === routes.HOME ? (
    <Suspense fallback={<SessionLoading />}>
      <Landing />
    </Suspense>
  ) : (
    <Navigate to={routes.SIGN_IN} replace />
  );
};
