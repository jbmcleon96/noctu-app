import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase";
import "./index.css";
import Dashboard from "./pages/Dashboard";
import ClubsPage from "./pages/ClubsPage";
import ClubDetailPage from "./pages/ClubDetailPage";
import LandingPage from "./pages/LandingPage";
import MemberSignUpPage from "./pages/MemberSignUpPage";
import MemberTiersPage from "./pages/MemberTiersPage";
import OwnerDashboard from "./pages/OwnerDashboard";
import OwnerOnboarding from "./pages/OwnerOnboarding";
import OwnerQRScanner from "./pages/OwnerQRScanner";
import OwnerSignInPage from "./pages/OwnerSignInPage";
import OwnerSignUpPage from "./pages/OwnerSignUpPage";
import SignInPage from "./pages/SignInPage";
import { AuthProvider } from "./providers/AuthProvider";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import TermsOfServicePage from "./pages/TermsOfServicePage";

function OwnerScannerRoute() {
  const [clubId, setClubId] = useState<string | null | undefined>(undefined);

  useEffect(() => onAuthStateChanged(auth, (user) => setClubId(user ? user.uid : null)), []);

  if (clubId === undefined) return null;
  if (clubId === null) return <Navigate to="/owner-signin" replace />;
  return <OwnerQRScanner clubId={clubId} />;
}

function AdminPlaceholder() {
  return (
    <main style={{ minHeight: "100vh", background: "#07010a", color: "#fff", display: "grid", placeItems: "center", padding: 24 }}>
      <div><h1 style={{ marginBottom: 12 }}>Admin</h1><p>Admin route is loading.</p></div>
    </main>
  );
}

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
          <Route path="/owner-qr-scanner" element={<OwnerScannerRoute />} />
          <Route path="/admin" element={<AdminPlaceholder />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsOfServicePage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
