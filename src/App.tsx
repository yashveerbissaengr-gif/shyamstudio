import { Suspense, lazy } from "react";
import { MotionConfig } from "framer-motion";
import { Route, BrowserRouter as Router, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";

// Heavy tool screens (pull in jspdf / html-to-image / html2pdf.js) are
// code-split so the marketing home page loads fast. They only fetch
// when the user actually navigates to a tool.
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

function AppLayout() {
	const location = useLocation();
	// Tool pages (bill/invoice/dashboard) have their own dark toolbars;
	// the marketing Navbar must NOT render on top of them.
	const isToolPage =
		location.pathname.startsWith("/bill") ||
		location.pathname.startsWith("/invoice") ||
		location.pathname.startsWith("/dashboard");

	return (
		<div className="min-h-screen bg-ink text-paper font-sans">
			{!isToolPage && <Navbar />}
			<main>
				<Suspense fallback={<ToolFallback />}>
					<Routes>
						<Route path="/" element={<Home />} />
						<Route path="/invoice" element={<InvoiceGenerator />} />
						<Route path="/invoice/:id" element={<InvoiceGenerator />} />
						<Route path="/bill" element={<BillGenerator />} />
						<Route path="/bill/:id" element={<BillViewer />} />
						<Route path="/dashboard" element={<Dashboard />} />
					</Routes>
				</Suspense>
			</main>
		</div>
	);
}

function App() {
	return (
		<MotionConfig reducedMotion="user">
			<Router>
				<AppLayout />
			</Router>
		</MotionConfig>
	);
}

export default App;
