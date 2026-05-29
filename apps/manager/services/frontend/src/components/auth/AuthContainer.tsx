import React, { useState } from "react";
import { useStore } from "@nanostores/react";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";
import { authActions, authError, isAuthLoading } from "../../stores/auth";
import type { LoginCredentials, RegisterCredentials } from "../../types/auth";
import { getUserDisplayName } from "../../util/user-display";

type AuthView = "login" | "register";

export const AuthContainer: React.FC = () => {
  const [view, setView] = useState<AuthView>("login");
  const [registrationSuccess, setRegistrationSuccess] = useState<string | null>(null);
  const error = useStore(authError);
  const isLoading = useStore(isAuthLoading);

  const handleLogin = async (credentials: LoginCredentials) => {
    await authActions.login(credentials);
    // On successful login, the user will be redirected by the parent component
  };

  const handleRegister = async (credentials: RegisterCredentials) => {
    try {
      const registerResponse = await authActions.register(credentials);
      setRegistrationSuccess(
        `Account created successfully for ${getUserDisplayName(
          registerResponse.data ? registerResponse.data.user : null,
        )}! Please sign in with your credentials.`,
      );
      setView("login");
    } catch (error) {
      // Error is handled by the auth store
      throw error;
    }
  };

  const showLogin = () => {
    setView("login");
    setRegistrationSuccess(null);
  };

  const showRegister = () => {
    setView("register");
    setRegistrationSuccess(null);
  };

  if (view === "register") {
    return <RegisterForm onSubmit={handleRegister} isLoading={isLoading} error={error} onShowLogin={showLogin} />;
  }

  return (
    <LoginForm
      onSubmit={handleLogin}
      isLoading={isLoading}
      error={error}
      onShowRegister={showRegister}
      successMessage={registrationSuccess}
    />
  );
};
