import { Suspense, lazy } from "react";
import { MotionConfig } from "framer-motion";
import { Route, BrowserRouter as Router, Routes, useLocation, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import { AuthProvider, useAuth } from "./contexts/AuthContext";

// Heavy tool screens (pull in jspdf / html-to-image / html2pdf.js) are
// code-split so the marketing home page loads fast. They only fetch
// when the user actually navigates to a tool.
const Login = lazy(() => import("./pages/Login").then((m) => ({ default: m.Login })));
const InvoiceGenerator = lazy(
	() => import("./pages/InvoiceGenerator").then((m) => ({ default: m.InvoiceGenerator })),
);
const BillGenerator = lazy(
	() => import("./pages/BillGenerator").then((m) => ({ default: m.BillGenerator })),
);
const BillViewer = lazy(() => import("./pages/BillViewer").then((m) => ({ default: m.BillViewer })));
const Dashboard = lazy(() => import("./pages/Dashboard").then((m) => ({ default: m.Dashboard })));

const ToolFallback = () => (
	<div style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 14 }}>
		Loading…
	</div>
);

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
	const { user, loading } = useAuth();
	if (loading) return <div>Loading...</div>;
	if (!user) return <Navigate to="/login" replace />;
	return <>{children}</>;
};

function AppLayout() {
	const location = useLocation();
	const isTool =
		location.pathname.startsWith("/bill") ||
		location.pathname.startsWith("/invoice") ||
		location.pathname.startsWith("/dashboard") ||
		location.pathname === "/login";

	return (
		<div className="min-h-screen bg-ink text-paper font-sans">
			{!isTool && <Navbar />}
			<main>
				<Suspense fallback={<ToolFallback />}>
					<Routes>
						<Route path="/" element={<Home />} />
						<Route path="/login" element={<Login />} />
						<Route
							path="/invoice"
							element={
								<ProtectedRoute>
									<InvoiceGenerator />
								</ProtectedRoute>
							}
						/>
						<Route
							path="/invoice/:id"
							element={
								<ProtectedRoute>
									<InvoiceGenerator />
								</ProtectedRoute>
							}
						/>
						<Route
							path="/bill"
							element={
								<ProtectedRoute>
									<BillGenerator />
								</ProtectedRoute>
							}
						/>
						<Route
							path="/bill/:id"
							element={
								<ProtectedRoute>
									<BillViewer />
								</ProtectedRoute>
							}
						/>
						<Route
							path="/dashboard"
							element={
								<ProtectedRoute>
									<Dashboard />
								</ProtectedRoute>
							}
						/>
					</Routes>
				</Suspense>
			</main>
		</div>
	);
}

function App() {
	return (
		<AuthProvider>
			<MotionConfig reducedMotion="user">
				<Router>
					<AppLayout />
				</Router>
			</MotionConfig>
		</AuthProvider>
	);
}

export default App;
