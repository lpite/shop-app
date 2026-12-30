import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { Route, Switch } from "wouter";
import { Toaster } from "sonner";
import { ErrorBoundary } from "react-error-boundary";

import "./index.css";

import PosPage from "./pages/PosPage.tsx";
import StartPage from "./pages/StartPage.tsx";
import ClientSelectionPage from "./pages/ClientSelectionPage.tsx";
import { ConfigPage } from "./pages/Config.tsx";

import { Spinner } from "./components/spinner.tsx";
import { OrderNotifier } from "./components/order-notification";
import NotFound from "./pages/NotFound.tsx";

const ProductEditor = lazy(() => import("./pages/ProductEditor.tsx"));
const PriceChanger = lazy(() => import("./pages/PriceChanger.tsx"));
const StatsPage = lazy(() => import("./pages/StatsPage.tsx"));
const LeftOversReport = lazy(() => import("./pages/LeftoversReport.tsx"));
const AdminPage = lazy(() => import("./pages/Admin.tsx"));
const PhotoStudio = lazy(() => import("./pages/PhotoStudio.tsx"));
const PlaceChangeSuggestionReport = lazy(
	() => import("./pages/PlaceChangeSuggestionReport.tsx"),
);
const IncomeDocumentHelper = lazy(
	() => import("./pages/IncomeDocumentHelper.tsx"),
);
const SplitDocumentHelper = lazy(
	() => import("./pages/SplitDocumentHelper.tsx"),
);
const ScannerPage = lazy(() => import("./pages/ScannerPage.tsx"));
const MobilePos = lazy(() => import("./pages/MobilePos.tsx"));
const PriceTagsPage = lazy(() => import("./pages/PriceTags.tsx"));
const StoragePlaceLabelsPage = lazy(
	() => import("./pages/StoragePlaceLabels.tsx"),
);
const ProductLabelsPage = lazy(() => import("./pages/ProductLabels.tsx"));
const ReceivingPage = lazy(() => import("./pages/ReceivingPage.tsx"));

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<ErrorBoundary
			fallback={
				<div
					onClick={() => location.reload()}
					className="w-full h-full flex items-center justify-center flex-col gap-6"
				>
					<span className="text-3xl">Сталася помилка</span>
					<img className="w-24" src="/icons/Sad_mac.jpg" />
					<span>Натисніть куди завгодно для оновлення</span>
				</div>
			}
		>
			<SWRConfig value={{ provider: () => new Map() }}>
				<OrderNotifier />
				<Toaster richColors={true} />
				<Switch>
					<Route path="/" component={StartPage} />
					<Route path="/clients/" component={ClientSelectionPage} />
					<Route path="/pos/:partnerId/:type/mobile" component={MobilePos} />
					<Route path="/pos/:partnerId/:type" component={PosPage} />
					<Route path="/price-changer/" component={PriceChanger} />
					<Route
						path="/stats/"
						component={() => (
							<Suspense fallback={<Spinner size={40} />}>
								<StatsPage />
							</Suspense>
						)}
					/>
					<Route path="/admin" component={AdminPage} />
					<Route path="/report/leftovers" component={LeftOversReport} />
					<Route
						path="/report/place-change-suggestions"
						component={PlaceChangeSuggestionReport}
					/>
					<Route path="/config/" component={ConfigPage} />
					<Route
						path="/document-helper/income"
						component={IncomeDocumentHelper}
						nest
					/>
					<Route
						path="/document-helper/split"
						component={() => (
							<Suspense fallback={<Spinner size={40} />}>
								<SplitDocumentHelper />
							</Suspense>
						)}
					/>
					<Route
						path="/product-editor"
						component={() => (
							<Suspense fallback={<Spinner size={40} />}>
								<ProductEditor />
							</Suspense>
						)}
					/>
					<Route path="/photo-studio" component={PhotoStudio} />
					<Route path="/scanner" component={ScannerPage} />
					<Route
						path="/price-tags"
						component={() => (
							<Suspense fallback={<Spinner size={40} />}>
								<PriceTagsPage />
							</Suspense>
						)}
					/>
					<Route
						path="/storage-place-labels"
						component={() => (
							<Suspense fallback={<Spinner size={40} />}>
								<StoragePlaceLabelsPage />
							</Suspense>
						)}
					/>
					<Route
						path="/product-labels"
						component={() => (
							<Suspense fallback={<Spinner size={40} />}>
								<ProductLabelsPage />
							</Suspense>
						)}
					/>
					<Route
						path="/receiving"
						component={() => (
							<Suspense fallback={<Spinner size={40} />}>
								<ReceivingPage />
							</Suspense>
						)}
					/>
					<Route path="*" component={NotFound} />
				</Switch>
			</SWRConfig>
		</ErrorBoundary>
	</StrictMode>,
);
