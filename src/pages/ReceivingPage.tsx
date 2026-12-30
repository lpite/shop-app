import { useEffect, useState } from "react";
import useSWR from "swr";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown, Printer } from "lucide-react";
import { toast } from "sonner";
import { barcodeApi } from "../api/barcode";
import {
	receivingApi,
	type IncomeDocumentDetail,
	type IncomeDocumentListItem,
	type IncomeDocumentRow,
	type ReceivingCatalogProduct,
} from "../api/receiving";
import { useBarcodeScanner } from "../hooks/useBarcodeScanner";
import {
	useReceivingStore,
	type ReceivingPopupType,
	type ReceivingRowStatus,
} from "../stores/receiving-store";
import { useProductLabelsStore } from "../stores/product-labels-store";
import {
	ProductLabel,
	PRODUCT_LABEL_HEIGHT_CM,
	PRODUCT_LABEL_WIDTH_CM,
} from "./ProductLabels";
import { Spinner } from "../components/spinner";

export default function ReceivingPage() {
	const {
		step,
		goToStep,
		localDocument,
		localCatalog,
		cachedDocumentList,
		cacheDocumentList,
		statusByDocument,
		lastScannedProductIds,
		setLastScanned,
		resetDocument,
	} = useReceivingStore();

	// Step 1 data. The fetched list is cached into the store so reopening the
	// page without connection still lets the user pick a document.
	const {
		data: fetchedDocuments,
		isLoading,
		error,
	} = useSWR("receiving/documents", receivingApi.getIncomeDocuments);

	const documents = fetchedDocuments ?? cachedDocumentList;

	useEffect(() => {
		if (fetchedDocuments?.length) {
			cacheDocumentList(fetchedDocuments);
		}
	}, [fetchedDocuments, cacheDocumentList]);

	// From step 2 onward everything is read from the local snapshot only —
	// no refetching, so a dropped connection cannot wipe the page.
	const catalogById = new Map(
		localCatalog.map((product) => [product.id, product]),
	);
	const statuses = localDocument
		? statusByDocument[localDocument.id] ?? {}
		: {};
	const rows = localDocument?.products ?? [];
	const doneCount = rows.filter(
		(row) => (statuses[row.line]?.state ?? "pending") !== "pending",
	).length;
	const isComplete = rows.length > 0 && doneCount === rows.length;
	const flaggedCount = rows.filter((row) => {
		const entry = statuses[row.line];
		const s = entry?.state;
		return (
			s === "income_issue" ||
			s === "stock_issue" ||
			s === "both_issues" ||
			entry?.actualIncome !== undefined ||
			entry?.actualStock !== undefined
		);
	}).length;
	const progressText = `${doneCount}/${rows.length}${
		flaggedCount > 0 ? ` • проблем: ${flaggedCount}` : ""
	}`;

	useBarcodeScanner({
		onScanEnd: async (barcode) => {
			if (step !== "check") return;
			try {
				const result = await barcodeApi.getProductByBarcode(barcode);
				const ref = result?.product?.ref;
				if (!ref) {
					toast.warning("Товар зі штрихкодом не знайдено");
					return;
				}
				setLastScanned([ref]);
				const scannedRows = (localDocument?.products ?? []).filter(
					(row) => row.productId === ref,
				);
				if (scannedRows.length > 0) {
					globalThis.document
						.getElementById(`recv-${scannedRows[0].line}`)
						?.scrollIntoView({ block: "center", behavior: "smooth" });
				} else {
					toast.warning("Товар зі штрихкодом не знайдено в документі");
				}
			} catch {
				toast.error("Помилка пошуку штрихкоду");
			}
		},
	});

	// Print-tags flow: the user first picks the tag count in a dialog, then a
	// print-only layer with the tags replaces the page in print output.
	const [tagPrintRequest, setTagPrintRequest] = useState<{
		searchCode: string;
		defaultCount: number;
	} | null>(null);
	const [printJob, setPrintJob] = useState<{
		code: string;
		text: string;
		count: number;
	} | null>(null);
	const skipNameParts = useProductLabelsStore((state) => state.skipNameParts);

	// The layer is committed to the DOM before this effect runs, so opening the
	// browser print dialog right here always has the tags rendered. The job is
	// dropped once the dialog is dismissed.
	useEffect(() => {
		if (!printJob) return;
		const stopPrinting = () => setPrintJob(null);
		globalThis.addEventListener("afterprint", stopPrinting);
		globalThis.print();
		return () => globalThis.removeEventListener("afterprint", stopPrinting);
	}, [printJob]);

	if (step === "select" || !localDocument) {
		return (
			<DocumentSelectStep
				documents={documents}
				isLoading={isLoading}
				loadError={!!error && documents.length === 0}
				resumeDocument={localDocument}
				onResume={() => goToStep("check")}
			/>
		);
	}

	if (step === "review") {
		return (
			<main className="mx-auto flex w-full max-w-[1300px] flex-col gap-3 p-2 pb-24">
				<DocumentStepHeader
					stepLabel="Приймання — Крок 3/3"
					progress={progressText}
					documentDate={new Date(localDocument.date).toLocaleString("uk-UA")}
					secondary={{
						label: "Назад до перевірки",
						onClick: () => goToStep("check"),
					}}
				/>
				<FinalSummary
					rows={rows}
					statuses={statuses}
					catalogById={catalogById}
					isComplete={isComplete}
					documentId={localDocument.id}
					existingComment={localDocument.comment}
				/>
				<nav className="fixed bottom-0 left-0 z-10 w-full bg-white p-3 shadow-lg">
					<button
						onClick={() => goToStep("check")}
						className="w-full rounded-full bg-secondary py-4 font-medium text-secondary-text hover:bg-secondary-hover active:bg-secondary-active"
					>
						Продовжити перевірку
					</button>
				</nav>
				<QuantityChangePopup />
			</main>
		);
	}

	return (
		<>
			{/* While a print job is active the page is hidden on print and only
			    the tags layer below is printed. */}
			<main
				className={`mx-auto flex w-full max-w-[1300px] flex-col gap-3 p-2 pb-24 ${printJob ? "print:hidden" : ""
					}`}
			>
				<DocumentStepHeader
					stepLabel="Приймання — Крок 2/3"
					progress={progressText}
					documentDate={new Date(localDocument.date).toLocaleString("uk-UA")}
					secondary={{
						label: "Змінити документ",
						onClick: () => {
							if (
								confirm("Повернутися до вибору документа? Прогрес збережено.")
							) {
								goToStep("select");
							}
						},
					}}
					reset={{
						onClick: () => {
							if (confirm("Скинути прогрес по документу?")) {
								resetDocument(localDocument.id);
							}
						},
					}}
				/>

				{/* Done rows sink to the bottom so the card the user just tapped
				    moves away from under their finger instead of jumping to the top
				    of the list (which dragged the viewport up with it). */}
				{[...rows]
					.sort((a, b) => {
						const statusA = statuses[a.line]?.state ?? "pending";
						const statusB = statuses[b.line]?.state ?? "pending";

						if (statusA === "done" && statusB !== "done") {
							return 1;
						}

						if (statusB === "done" && statusA !== "done") {
							return -1;
						}

						return 0;
					})
					.map((row) => (
						<ProductCard
							key={row.line}
							row={row}
							catalogProduct={catalogById.get(row.productId)}
							status={statuses[row.line]?.state ?? "pending"}
							correction={statuses[row.line]}
							highlighted={lastScannedProductIds.includes(row.productId)}
							onPrintTags={(searchCode, defaultCount) =>
								setTagPrintRequest({ searchCode, defaultCount })
							}
						/>
					))}

				{rows.length === 0 && (
					<div className="rounded-3xl bg-white p-4 text-sm text-slate-600 shadow-sm">
						Документ не містить товарів
					</div>
				)}

				<nav
					className={`fixed ${isComplete ? "bottom-0" : "-bottom-full"}  left-0 z-10 w-full bg-white p-3 shadow-lg`}
				>
					<button
						onClick={() => {
							globalThis.scrollTo?.({ top: 0 });
							goToStep("review");
						}}
						className="w-full rounded-full bg-primary py-4 font-medium text-primary-text hover:bg-primary-hover active:bg-primary-active"
					>
						Перегляд та збереження
					</button>
				</nav>

				<QuantityChangePopup />
			</main>

			{tagPrintRequest && (
				<TagPrintDialog
					request={tagPrintRequest}
					onClose={() => setTagPrintRequest(null)}
					onConfirm={(count) => {
						setPrintJob({
							// Same code format as on the product labels page.
							code: `1_${tagPrintRequest.searchCode}`,
							text: tagPrintRequest.searchCode.replace(skipNameParts, ""),
							count,
						});
						setTagPrintRequest(null);
					}}
				/>
			)}
			{printJob && <TagPrintLayer job={printJob} />}
		</>
	);
}

function DocumentSelectStep({
	documents,
	isLoading,
	loadError,
	resumeDocument,
	onResume,
}: {
	documents: IncomeDocumentListItem[];
	isLoading: boolean;
	loadError: boolean;
	resumeDocument: IncomeDocumentDetail | null;
	onResume: () => void;
}) {
	const { startReceiving, statusByDocument } = useReceivingStore();
	const [startingId, setStartingId] = useState<string | null>(null);

	async function handleSelect(id: string) {
		setStartingId(id);
		try {
			const [document, catalog] = await Promise.all([
				receivingApi.getIncomeDocument(id),
				receivingApi.getReceivingProducts(),
			]);
			// Only keep catalog entries that are actually in the document so the
			// local snapshot stays small.
			const productIds = new Set(document.products.map((row) => row.productId));
			startReceiving({
				documentId: id,
				document,
				catalog: catalog.filter((product) => productIds.has(product.id)),
			});
		} catch {
			toast.error(
				"Не вдалося завантажити документ. Перевірте з'єднання та спробуйте ще раз.",
			);
		} finally {
			setStartingId(null);
		}
	}

	return (
		<main className="mx-auto flex w-full max-w-[1300px] flex-col gap-3 p-2 pb-24">
			<div className="sticky top-0 z-10 flex flex-col gap-1 rounded-b-3xl bg-white px-4 py-2 shadow-sm">
				<h1 className="text-lg font-medium">Приймання — Крок 1/3</h1>
				<span className="text-sm text-slate-600">
					Оберіть документ надходження
				</span>
			</div>

			{resumeDocument && (
				<button
					onClick={onResume}
					className="flex flex-col rounded-3xl bg-green-100 p-4 text-left shadow-sm hover:bg-green-200 active:bg-green-300"
				>
					<span className="font-medium">
						Продовжити приймання від{" "}
						{new Date(resumeDocument.date).toLocaleString("uk-UA")}
					</span>
					<span className="text-sm text-slate-600">
						{resumeDocument.products.length} товарів • дані збережено локально
					</span>
				</button>
			)}

			{isLoading && documents.length === 0 && <Spinner size={40} />}

			{loadError && (
				<div className="rounded-3xl bg-red-100 p-4 text-sm text-red-800">
					Не вдалося завантажити список документів. Перевірте з'єднання.
				</div>
			)}

			{!isLoading && !loadError && documents.length === 0 && (
				<div className="rounded-3xl bg-white p-4 text-sm text-slate-600 shadow-sm">
					Немає доступних документів надходження
				</div>
			)}

			{documents.map((d) => {
				const progress = statusByDocument[d.id];
				const done = progress
					? Object.values(progress).filter((s) => s.state !== "pending").length
					: 0;
				return (
					<button
						key={d.id}
						disabled={startingId !== null}
						onClick={() => handleSelect(d.id)}
						className="flex items-center justify-between gap-2 rounded-3xl bg-white p-4 text-left shadow-sm hover:bg-secondary-hover active:bg-secondary-active disabled:opacity-50"
					>
						<span className="flex flex-col">
							<span className="font-medium">
								{new Date(d.date).toLocaleString("uk-UA")}
							</span>
							{done > 0 && (
								<span className="mt-1 w-fit rounded-full bg-secondary px-2 py-0.5 text-sm font-medium text-secondary-text">
									у прогресі: перевірено {done}
								</span>
							)}
						</span>
						<span className="font-semibold">{d.sum}</span>
						<span className="line-clamp-1 w-20">{d.notes}</span>
						{startingId === d.id ? (
							<Spinner size={20} />
						) : (
							<span className="text-slate-400">→</span>
						)}
					</button>
				);
			})}
		</main>
	);
}

function DocumentStepHeader({
	stepLabel,
	progress,
	documentDate,
	secondary,
	reset,
}: {
	stepLabel: string;
	progress?: string;
	documentDate: string;
	secondary?: { label: string; onClick: () => void };
	reset?: { onClick: () => void };
}) {
	// Collapsed by default: only the title and progress take up space. The
	// document date and the actions live in a panel that expands on click.
	const [expanded, setExpanded] = useState(false);

	return (
		<div className="sticky top-0 z-10 rounded-b-3xl bg-white shadow-sm">
			<h1 className="text-lg font-medium">
				<button
					type="button"
					aria-expanded={expanded}
					onClick={() => setExpanded((value) => !value)}
					className="flex w-full items-center gap-2 px-4 py-2 text-left"
				>
					<span>{stepLabel}</span>
					{progress && (
						<span className="rounded-full bg-secondary px-3 py-0.5 text-sm font-medium text-secondary-text">
							{progress}
						</span>
					)}
					<ChevronDown
						className={`ml-auto h-5 w-5 text-slate-500 transition-transform duration-200 ${
							expanded ? "rotate-180" : ""
						}`}
					/>
				</button>
			</h1>
			<div
				className={`grid transition-[grid-template-rows] duration-200 ${
					expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
				}`}
			>
				<div className="overflow-hidden">
					<div className="flex flex-wrap items-center gap-2 px-4 pb-3">
						<span className="text-sm text-slate-600">{documentDate}</span>
						{(reset || secondary) && (
							<div className="ml-auto flex gap-2">
								{reset && (
									<button
										className="rounded-full bg-secondary px-4 py-1.5 text-sm font-medium text-secondary-text hover:bg-secondary-hover active:bg-secondary-active"
										onClick={reset.onClick}
									>
										Скинути
									</button>
								)}
								{secondary && (
									<button
										className="rounded-full border border-slate-300 px-4 py-1.5 text-sm font-medium hover:bg-slate-100"
										onClick={secondary.onClick}
									>
										{secondary.label}
									</button>
								)}
							</div>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}

type ProductCardProps = {
	row: IncomeDocumentRow;
	catalogProduct:
		| {
				code: string;
				searchCode: string;
				name: string;
				stock: number;
				place1: string;
				place2: string;
				place3: string;
		  }
		| undefined;
	status: "pending" | "done" | "income_issue" | "stock_issue" | "both_issues";
	correction?: { actualIncome?: number; actualStock?: number };
	highlighted: boolean;
	onPrintTags: (searchCode: string, defaultCount: number) => void;
};

function ProductCard({
	row,
	catalogProduct,
	status,
	correction,
	highlighted,
	onPrintTags,
}: ProductCardProps) {
	const { selectedDocumentId, markDone, reopenRow, openPopup } =
		useReceivingStore();

	const isDone = status !== "pending";
	const hasIssue =
		status === "income_issue" ||
		status === "stock_issue" ||
		status === "both_issues" ||
		correction?.actualIncome !== undefined ||
		correction?.actualStock !== undefined;
	const stockBefore = catalogProduct
		? catalogProduct.stock - row.quantity
		: null;

	function handleProblem(type: ReceivingPopupType) {
		const fallback = type === "income" ? row.quantity : stockBefore ?? 0;
		const saved =
			type === "income" ? correction?.actualIncome : correction?.actualStock;
		const quantity = saved ?? fallback;
		openPopup({
			line: row.line,
			type,
			oldQuantity: fallback,
			newQuantity: quantity,
		});
	}

	return (
		<div
			id={`recv-${row.line}`}
			className={`flex flex-col gap-3 rounded-3xl p-4 shadow-sm ${
				status === "done"
					? "select-none bg-green-300"
					: hasIssue
						? "bg-amber-200"
						: "bg-white"
			} ${highlighted ? "!bg-secondary" : ""}`}
		>
			<div className="flex items-center gap-2">
				<span className="text-sm text-slate-500">№{row.line}</span>
				<span className="flex-1 font-medium">
					{catalogProduct?.searchCode ?? "—"}
				</span>
				<span className="font-semibold text-slate-700">
					{catalogProduct?.code ?? ""}
				</span>
			</div>
			<div className="flex gap-2">
				<span className="text-xl font-medium">
					{catalogProduct?.name ?? row.productId}
				</span>
			</div>
			{!catalogProduct && (
				<span className="text-sm text-red-700">
					Товар не знайдено в каталозі
				</span>
			)}
			<div className="flex min-h-14 gap-2 rounded-2xl bg-slate-100 p-2">
				<div className="flex flex-1 flex-col">
					<span className="text-xs text-slate-600">Місце</span>
					<span className="font-medium">{catalogProduct?.place1 ?? "—"}</span>
				</div>
				<div className="flex flex-1 flex-col">
					<span className="text-xs text-slate-600">Місце</span>
					<span className="font-medium">
						{catalogProduct?.place2 ?? ""}
						{catalogProduct?.place3 ? (
							<>
								<br />
								{catalogProduct?.place3}
							</>
						) : (
							""
						)}
					</span>
				</div>
			</div>
			<div className="flex flex-row gap-2">
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-slate-600">Надходження</span>
					{correction?.actualIncome !== undefined ? (
						<>
							<span className="text-sm text-slate-500 line-through">
								{row.quantity}
							</span>
							<span className="text-2xl font-semibold text-amber-800">
								{correction.actualIncome}
							</span>
						</>
					) : (
						<span className="text-2xl font-medium">{row.quantity}</span>
					)}
				</div>
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-slate-600">В наявності</span>
					{correction?.actualStock !== undefined ? (
						<>
							<span className="text-sm text-slate-500 line-through">
								{stockBefore === null ? "—" : stockBefore.toFixed(2)}
							</span>
							<span className="text-2xl font-semibold text-amber-800">
								{correction.actualStock.toFixed(2)}
							</span>
						</>
					) : (
						<span className="text-2xl font-medium">
							{stockBefore === null ? "—" : stockBefore.toFixed(2)}
						</span>
					)}
				</div>
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-slate-600">Загалом</span>
					<span className="text-2xl font-medium">
						{catalogProduct ? catalogProduct.stock : "—"}
					</span>
				</div>
			</div>
			<div className="flex flex-wrap gap-2">
				<button
					className="flex-1 rounded-full border border-slate-300 py-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-40"
					disabled={status === "done"}
					onClick={() => handleProblem("income")}
				>
					Проблема надходження
				</button>
				<button
					className="flex-1 rounded-full border border-slate-300 py-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-40"
					disabled={status === "done"}
					onClick={() => handleProblem("stock")}
				>
					Проблема наявність
				</button>
				<div className="flex w-full items-center gap-2">
					<button
						className={`mt-4 flex-1 rounded-full py-3 font-medium ${
							isDone
								? "bg-secondary text-secondary-text hover:bg-secondary-hover active:bg-secondary-active"
								: "bg-primary text-primary-text hover:bg-primary-hover active:bg-primary-active"
						}`}
						onClick={() => {
							if (isDone) {
								if (confirm("Повернути рядок в роботу?")) {
									reopenRow(selectedDocumentId, row.line);
								}
								return;
							}
							markDone(selectedDocumentId, row.line);
						}}
					>
						{isDone ? "Повернути в роботу" : "Все ок"}
					</button>
					<button
						className="mt-4 flex items-center justify-center rounded-full border border-slate-300 px-5 py-3 hover:bg-slate-100 disabled:opacity-40"
						disabled={!catalogProduct?.searchCode}
						title="Друк міток товару"
						onClick={() =>
							onPrintTags(
								catalogProduct?.searchCode ?? "",
								correction?.actualIncome ?? row.quantity,
							)
						}
					>
						<Printer className="size-5" />
					</button>
				</div>
			</div>
		</div>
	);
}

function FinalSummary({
	rows,
	statuses,
	catalogById,
	isComplete,
	documentId,
	existingComment,
}: {
	rows: IncomeDocumentRow[];
	statuses: Record<string, ReceivingRowStatus>;
	catalogById: Map<string, ReceivingCatalogProduct>;
	isComplete: boolean;
	documentId: string;
	existingComment: string;
}) {
	const { finishReceiving } = useReceivingStore();
	const flagged = rows.filter((row) => {
		const entry = statuses[row.line];
		return (
			entry?.actualIncome !== undefined || entry?.actualStock !== undefined
		);
	});
	const okCount =
		rows.filter(
			(row) =>
				statuses[row.line]?.state === "done" ||
				statuses[row.line]?.state === "income_issue" ||
				statuses[row.line]?.state === "stock_issue" ||
				statuses[row.line]?.state === "both_issues",
		).length - flagged.length;
	const pendingCount = rows.length - okCount - flagged.length;
	const [saving, setSaving] = useState(false);

	async function handleSaveProblems() {
		const lines = flagged.map((row) => {
			const entry = statuses[row.line];
			const product = catalogById.get(row.productId);
			const stockBefore =
				product !== undefined ? product.stock - row.quantity : null;
			const parts: string[] = [];
			if (entry?.actualIncome !== undefined) {
				const diff = entry.actualIncome - row.quantity;
				parts.push(
					`надходження ${row.quantity}→${entry.actualIncome} (${diff > 0 ? "+" : ""}${diff})`,
				);
			}
			if (entry?.actualStock !== undefined) {
				const before = stockBefore === null ? "—" : `${stockBefore}`;
				const diffText =
					stockBefore === null
						? ""
						: ` (${entry.actualStock - stockBefore > 0 ? "+" : ""}${entry.actualStock - stockBefore})`;
				parts.push(`наявність ${before}→${entry.actualStock}${diffText}`);
			}
			return `№${row.line} ${row.productId} ${product?.name ?? row.productId}: ${parts.join("; ")}`;
		});
		const text =
			flagged.length > 0
				? `[приймання] ок ${okCount}, проблем ${flagged.length}:\n${lines.join("\n")}`
				: `[приймання] ок ${okCount}, проблем 0`;
		const fullText = existingComment ? `${existingComment}\n${text}` : text;

		if (!confirm("Зберегти результати приймання?")) {
			return;
		}
		setSaving(true);
		try {
			const ok = await receivingApi.saveProblemsComment(documentId, fullText);
			if (ok) {
				toast.success("Результат збережено");
				globalThis.scrollTo?.({ top: 0 });
				finishReceiving(documentId);
			} else {
				toast.error("Не вдалося зберегти результат");
			}
		} catch {
			toast.error("Не вдалося зберегти результат");
		} finally {
			setSaving(false);
		}
	}

	return (
		<div
			className={`rounded-3xl p-4 shadow-sm ${
				flagged.length > 0 ? "bg-amber-300" : "bg-green-300"
			}`}
		>
			<span className="text-lg font-medium">
				{isComplete
					? flagged.length > 0
						? `Приймання завершено: ок ${okCount}, проблем ${flagged.length}`
						: `Приймання завершено без проблем (${okCount}/${rows.length})`
					: `Перевірено: ок ${okCount}, проблем ${flagged.length}, залишилось ${pendingCount}`}
			</span>
			{flagged.length > 0 && (
				<ul className="mt-3 flex flex-col gap-2">
					{flagged.map((row) => {
						const entry = statuses[row.line];
						const product = catalogById.get(row.productId);
						const stockBefore =
							product !== undefined ? product.stock - row.quantity : null;
						return (
							<li
								key={row.line}
								className="rounded-2xl bg-white p-3 text-sm shadow-sm"
							>
								<div className="font-medium">
									№{row.line} — {product?.name ?? row.productId}
								</div>
								{entry?.actualIncome !== undefined && (
									<div>
										Надходження: {row.quantity} →{" "}
										<span className="font-semibold text-amber-800">
											{entry.actualIncome}
										</span>{" "}
										({entry.actualIncome - row.quantity > 0 ? "+" : ""}
										{entry.actualIncome - row.quantity})
									</div>
								)}
								{entry?.actualStock !== undefined && (
									<div>
										Наявність: {stockBefore === null ? "—" : stockBefore} →{" "}
										<span className="font-semibold text-amber-800">
											{entry.actualStock}
										</span>{" "}
										{stockBefore !== null &&
											`(${entry.actualStock - stockBefore > 0 ? "+" : ""}${entry.actualStock - stockBefore})`}
									</div>
								)}
							</li>
						);
					})}
				</ul>
			)}
			<button
				onClick={handleSaveProblems}
				disabled={!isComplete || saving}
				className="mt-3 w-full rounded-full bg-primary py-4 font-medium text-primary-text hover:bg-primary-hover active:bg-primary-active disabled:bg-primary-disabled disabled:text-primary-disabledText"
			>
				{saving ? "Збереження..." : "Зберегти"}
			</button>
			{!isComplete && (
				<span className="mt-1 block text-center text-sm text-slate-600">
					Збереження стане доступним, коли всі товари буде перевірено
				</span>
			)}
		</div>
	);
}

function QuantityChangePopup() {
	const { popup, closePopup, setPopupQuantity, savePopup } =
		useReceivingStore();

	const isDirty = popup !== null && popup.newQuantity !== popup.oldQuantity;

	const isValid =
		popup !== null &&
		typeof popup.newQuantity === "number" &&
		Number.isFinite(popup.newQuantity) &&
		popup.newQuantity >= 0;

	function requestClose() {
		if (isDirty) {
			if (confirm("Закрити без збереження? Введена кількість буде втрачена.")) {
				closePopup();
			}
			return;
		}
		closePopup();
	}

	return (
		<Dialog.Root
			open={popup !== null}
			onOpenChange={(open) => !open && requestClose()}
		>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-50 bg-black bg-opacity-50" />
				<Dialog.Content className="fixed start-1/2 top-1/2 z-50 flex h-5/6 w-11/12 -translate-x-1/2 -translate-y-1/2 flex-col rounded-[28px] bg-white pb-4 shadow-2xl">
					<Dialog.Title className="rounded-t-[28px] bg-secondary px-6 py-5 text-xl font-medium text-secondary-text">
						{popup?.type === "stock"
							? "Зміна кількості наявності"
							: "Зміна кількості надходження"}
					</Dialog.Title>
					<div className="flex h-full flex-col">
						<div className="flex flex-col gap-1 p-3">
							<span className="text-sm text-slate-600">
								{popup?.type === "stock"
									? "Мало бути в наявності"
									: "Мало прийти"}
							</span>
							<span className="text-4xl font-medium">
								{popup?.oldQuantity ?? 0}
							</span>
						</div>
						<div className="flex flex-col gap-2 p-3 pt-1">
							<span className="text-sm text-slate-600">
								{popup?.type === "stock" ? "В наявності" : "Прийшло"}
							</span>
							<input
								type="number"
								min={0}
								inputMode="numeric"
								value={popup?.newQuantity ?? ""}
								onChange={(e) => {
									const raw = e.target.value;
									if (raw === "") {
										setPopupQuantity("");
										return;
									}
									setPopupQuantity(Number(raw));
								}}
								className="rounded-2xl border-2 border-slate-200 p-3 text-4xl font-medium focus:border-primary focus:outline-none"
							/>
						</div>
						<div className="flex w-full gap-3 p-3">
							<button
								onClick={requestClose}
								className="flex-1 rounded-full border border-slate-300 py-3 font-medium hover:bg-slate-100"
							>
								Скасувати
							</button>
							<button
								onClick={savePopup}
								disabled={!isValid}
								className="flex-1 rounded-full bg-primary py-3 font-medium text-primary-text hover:bg-primary-hover active:bg-primary-active disabled:bg-primary-disabled disabled:text-primary-disabledText"
							>
								Зберегти
							</button>
						</div>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

// Asks how many tags to print before opening the browser print dialog.
// The count defaults to the income quantity of the product.
function TagPrintDialog({
	request,
	onClose,
	onConfirm,
}: {
	request: { searchCode: string; defaultCount: number };
	onClose: () => void;
	onConfirm: (count: number) => void;
}) {
	const [count, setCount] = useState<number | "">(request.defaultCount);

	const isValid =
		typeof count === "number" &&
		Number.isInteger(count) &&
		count > 0 &&
		count <= 1000;

	return (
		<Dialog.Root open onOpenChange={(open) => !open && onClose()}>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-50 bg-black bg-opacity-50" />
				<Dialog.Content className="fixed start-1/2 top-1/2 z-50 flex w-11/12 max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-[28px] bg-white p-4 shadow-2xl">
					<Dialog.Title className="text-xl font-medium">
						Друк міток товару
					</Dialog.Title>
					<Dialog.Description className="mt-1 text-sm text-slate-600">
						{request.searchCode}
					</Dialog.Description>
					<div className="mt-3 flex flex-col gap-1">
						<span className="text-sm text-slate-600">Кількість міток</span>
						<input
							type="number"
							min={1}
							inputMode="numeric"
							value={count}
							onChange={(e) => {
								const raw = e.target.value;
								if (raw === "") {
									setCount("");
									return;
								}
								setCount(Number(raw));
							}}
							className="rounded-2xl border-2 border-slate-200 p-3 text-4xl font-medium focus:border-primary focus:outline-none"
						/>
					</div>
					<div className="mt-4 flex w-full gap-3">
						<button
							onClick={onClose}
							className="flex-1 rounded-full border border-slate-300 py-3 font-medium hover:bg-slate-100"
						>
							Скасувати
						</button>
						<button
							onClick={() => isValid && onConfirm(count as number)}
							disabled={!isValid}
							className="flex-1 rounded-full bg-primary py-3 font-medium text-primary-text hover:bg-primary-hover active:bg-primary-active disabled:bg-primary-disabled disabled:text-primary-disabledText"
						>
							Друк
						</button>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

// Print-only layer: invisible on screen, but in print output it replaces the
// whole page (the page itself gets print:hidden while a job is active).
function TagPrintLayer({
	job,
}: {
	job: { code: string; text: string; count: number };
}) {
	const codeType = useProductLabelsStore((state) => state.codeType);
	return (
		<div className="fixed inset-0 z-50 hidden bg-white print:block">
			<div
				className="grid gap-0.5 justify-items-start print:gap-0"
				style={{
					gridTemplateColumns: `repeat(auto-fill, ${PRODUCT_LABEL_WIDTH_CM}cm)`,
				}}
			>
				{Array.from({ length: job.count }, (_, index) => (
					<ProductLabel
						key={index}
						code={job.code}
						text={job.text}
						codeType={codeType}
						widthCm={PRODUCT_LABEL_WIDTH_CM}
						heightCm={PRODUCT_LABEL_HEIGHT_CM}
					/>
				))}
			</div>
		</div>
	);
}
