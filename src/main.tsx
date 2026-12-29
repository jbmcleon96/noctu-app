import HowItWorksPage from './pages/HowItWorksPage'
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./index.css";
import Dashboard from "./pages/Dashboard";
import ClubsPage from "./pages/ClubsPage";
import ClubDetailPage from "./pages/ClubDetailPage";
import LandingPage from "./pages/LandingPage";
import MemberSignUpPage from "./pages/MemberSignUpPage";
import MemberTiersPage from "./pages/MemberTiersPage";
import OwnerDashboard from "./pages/OwnerDashboard";
import OwnerOnboarding from "./pages/OwnerOnboarding";
import OwnerSignInPage from "./pages/OwnerSignInPage";
import OwnerSignUpPage from "./pages/OwnerSignUpPage";
import SignInPage from "./pages/SignInPage";
import { AuthProvider } from "./providers/AuthProvider";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import TermsOfServicePage from "./pages/TermsOfServicePage";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<SignInPage />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/signup" element={<MemberSignUpPage />} />
          <Route path="/member-signup" element={<MemberSignUpPage />} />
          <Route path="/member-tiers" element={<MemberTiersPage />} />
          <Route path="/owner-signin" element={<OwnerSignInPage />} />
          <Route path="/owner-signup" element={<OwnerSignUpPage />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/clubs" element={<ClubsPage />} />
          <Route path="/clubs/:clubId" element={<ClubDetailPage />} />
          <Route path="/owner-dashboard" element={<OwnerDashboard />} />
          <Route path="/owner-onboarding" element={<OwnerOnboarding />} />
          <Route path="/owner-qr-scanner" element={<Navigate to="/owner-dashboard" replace />} />
          <Route path="/checkout-success" element={<Navigate to="/dashboard" replace />} />
          <Route path="/checkout-cancelled" element={<Navigate to="/dashboard" replace />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
