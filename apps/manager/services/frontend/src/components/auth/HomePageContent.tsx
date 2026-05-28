import React from "react";
import { useStore } from "@nanostores/react";
import { isAuthenticated } from "../../stores/auth";
import { AuthContainer } from "./AuthContainer";
import { Welcome } from "./Welcome";

export const HomePageContent: React.FC = () => {
  const authenticated = useStore(isAuthenticated);

  if (authenticated) {
    return <Welcome />;
  }

  return <AuthContainer />;
};
