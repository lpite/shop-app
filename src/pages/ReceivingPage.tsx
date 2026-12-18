import { useEffect, useState } from "react";
import useSWR from "swr";
import * as Dialog from "@radix-ui/react-dialog";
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
	const { data: fetchedDocuments, isLoading, error } = useSWR(
		"receiving/documents",
		receivingApi.getIncomeDocuments,
	);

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
						label: "← Назад до перевірки",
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
				<nav className="fixed bottom-0 left-0 z-10 flex w-full border-t-2 bg-white p-2">
					<button
						onClick={() => goToStep("check")}
						className="flex-1 rounded-lg bg-slate-100 py-3 font-semibold"
					>
						← Продовжити перевірку
					</button>
				</nav>
				<QuantityChangePopup />
			</main>
		);
	}

	return (
		<main className="mx-auto flex w-full max-w-[1300px] flex-col gap-3 p-2 pb-24">
			<DocumentStepHeader
				stepLabel="Приймання — Крок 2/3"
				progress={progressText}
				documentDate={new Date(localDocument.date).toLocaleString("uk-UA")}
				secondary={{
					label: "← Змінити документ",
					onClick: () => {
						if (confirm("Повернутися до вибору документа? Прогрес збережено.")) {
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

			{rows.map((row) => (
				<ProductCard
					key={row.line}
					row={row}
					catalogProduct={catalogById.get(row.productId)}
					status={statuses[row.line]?.state ?? "pending"}
					correction={statuses[row.line]}
					highlighted={lastScannedProductIds.includes(row.productId)}
				/>
			))}

			{rows.length === 0 && (
				<div className="rounded-lg border-2 bg-white p-3 text-sm text-slate-600">
					Документ не містить товарів
				</div>
			)}

			<nav className="fixed bottom-0 left-0 z-10 flex w-full border-t-2 bg-white p-2">
				<button
					onClick={() => {
						globalThis.scrollTo?.({ top: 0 });
						goToStep("review");
					}}
					className="flex-1 rounded-lg bg-sky-500 py-3 font-semibold text-white"
				>
					Перегляд та збереження →
				</button>
			</nav>

			<QuantityChangePopup />
		</main>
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
			const productIds = new Set(
				document.products.map((row) => row.productId),
			);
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
			<div className="sticky top-0 z-10 flex flex-col gap-1 border-b-2 bg-gray-100 p-2">
				<h1 className="font-semibold">Приймання — Крок 1/3</h1>
				<span className="text-sm text-slate-600">
					Оберіть документ надходження
				</span>
			</div>

			{resumeDocument && (
				<button
					onClick={onResume}
					className="flex flex-col rounded-lg border-2 border-green-500 bg-green-50 p-3 text-left"
				>
					<span className="font-semibold">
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
				<div className="rounded-lg border-2 border-red-400 bg-red-50 p-3 text-sm">
					Не вдалося завантажити список документів. Перевірте з'єднання.
				</div>
			)}

			{!isLoading && !loadError && documents.length === 0 && (
				<div className="rounded-lg border-2 bg-white p-3 text-sm text-slate-600">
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
						className="flex items-center justify-between gap-2 rounded-lg border-2 bg-white p-3 text-left disabled:opacity-50"
					>
						<span className="flex flex-col">
							<span className="font-medium">
								{new Date(d.date).toLocaleString("uk-UA")}
							</span>
							{done > 0 && (
								<span className="text-sm text-green-700">
									у прогресі: перевірено {done}
								</span>
							)}
						</span>
						<span className="font-semibold">{d.sum}</span>
						{startingId === d.id ? <Spinner size={20} /> : <span>→</span>}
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
	return (
		<div className="sticky top-0 z-10 flex flex-col gap-2 border-b-2 bg-gray-100 p-2">
			<div className="flex items-center gap-2">
				<h1 className="font-semibold">{stepLabel}</h1>
				{progress && <span className="text-sm text-slate-600">{progress}</span>}
				{reset && (
					<button
						className="ml-auto rounded-lg border px-2 py-1 text-sm"
						onClick={reset.onClick}
					>
						Скинути
					</button>
				)}
			</div>
			<div className="flex items-center gap-2">
				<span className="flex-1 truncate text-sm text-slate-600">
					{documentDate}
				</span>
				{secondary && (
					<button
						className="rounded-lg border px-2 py-1 text-sm"
						onClick={secondary.onClick}
					>
						{secondary.label}
					</button>
				)}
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
};

function ProductCard({
	row,
	catalogProduct,
	status,
	correction,
	highlighted,
}: ProductCardProps) {
	const { selectedDocumentId, markDone, reopenRow, openPopup } =
		useReceivingStore();

	const isDone = status !== "pending";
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
			className={`flex flex-col gap-2 rounded-lg border-2 p-2 ${isDone ? "select-none" : ""} ${status === "done" ? "bg-green-200 opacity-60" : ""} ${status === "income_issue" || status === "stock_issue" || status === "both_issues" || correction?.actualIncome !== undefined || correction?.actualStock !== undefined ? "border-amber-500" : ""} ${highlighted ? "bg-fuchsia-100" : ""}`}
		>
			<div className="flex gap-2">
				<span>№{row.line}</span>
				<span className="flex-1 font-medium">
					{catalogProduct?.searchCode ?? "—"}
				</span>
				<span className="font-semibold">{catalogProduct?.code ?? ""}</span>
			</div>
			<div className="flex gap-2">
				<span className="text-xl">{catalogProduct?.name ?? row.productId}</span>
			</div>
			{!catalogProduct && (
				<span className="text-sm text-red-600">
					Товар не знайдено в каталозі
				</span>
			)}
			<div className="flex h-14 border-b-2">
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-gray-700">Місце</span>
					<span>{catalogProduct?.place1 ?? "—"}</span>
				</div>
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-gray-700">Місце</span>
					<span>
						{catalogProduct?.place2 ?? ""} {catalogProduct?.place3 ?? ""}
					</span>
				</div>
			</div>
			<div className="flex flex-row gap-2">
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-gray-700">Надходження</span>
					{correction?.actualIncome !== undefined ? (
						<>
							<span className="text-sm text-slate-500 line-through">
								{row.quantity}
							</span>
							<span className="text-3xl font-bold text-amber-700">
								{correction.actualIncome}
							</span>
						</>
					) : (
						<span className="text-xl">{row.quantity}</span>
					)}
				</div>
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-gray-700">В наявності</span>
					{correction?.actualStock !== undefined ? (
						<>
							<span className="text-sm text-slate-500 line-through">
								{stockBefore === null ? "—" : stockBefore}
							</span>
							<span className="text-3xl font-bold text-amber-700">
								{correction.actualStock}
							</span>
						</>
					) : (
						<span className="text-xl">
							{stockBefore === null ? "—" : stockBefore}
						</span>
					)}
				</div>
				<div className="flex flex-1 flex-col">
					<span className="text-sm text-gray-700">Загалом</span>
					<span className="text-xl">
						{catalogProduct ? catalogProduct.stock : "—"}
					</span>
				</div>
			</div>
			<div className="flex flex-wrap gap-2">
				<button
					className="flex-1 rounded-xl border-2 disabled:opacity-40"
					disabled={status === "done"}
					onClick={() => handleProblem("income")}
				>
					Проблема надходження
				</button>
				<button
					className="flex-1 rounded-xl border-2 disabled:opacity-40"
					disabled={status === "done"}
					onClick={() => handleProblem("stock")}
				>
					Проблема наявність
				</button>
				<button
					className={`mt-6 w-full rounded-lg py-2 ${isDone ? "bg-slate-300" : "bg-green-400"}`}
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
	const { setLocalDocumentComment } = useReceivingStore();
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
	const [saved, setSaved] = useState(false);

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
			return `№${row.line} ${product?.name ?? row.productId}: ${parts.join("; ")}`;
		});
		const text =
			flagged.length > 0
				? `[shop-app приймання] ок ${okCount}, проблем ${flagged.length}:\n${lines.join("\n")}`
				: `[shop-app приймання] ок ${okCount}, проблем 0`;
		const fullText = existingComment ? `${existingComment}\n${text}` : text;

		if (!confirm("Зберегти результати приймання в коментар документа в 1С?")) {
			return;
		}
		setSaving(true);
		try {
			const ok = await receivingApi.saveProblemsComment(documentId, fullText);
			if (ok) {
				setSaved(true);
				// Keep the local snapshot's comment in sync so retrying never
				// appends the same text twice.
				setLocalDocumentComment(fullText);
				toast.success("Коментар збережено в 1С");
			} else {
				toast.error("Не вдалося зберегти коментар");
			}
		} catch {
			toast.error("Не вдалося зберегти коментар");
		} finally {
			setSaving(false);
		}
	}

	return (
		<div
			className={`rounded-lg border-2 p-3 ${flagged.length > 0 ? "border-amber-500 bg-amber-50" : "border-green-500 bg-green-50"}`}
		>
			<span className="text-lg font-semibold">
				{isComplete
					? flagged.length > 0
						? `Приймання завершено: ок ${okCount}, проблем ${flagged.length}`
						: `Приймання завершено без проблем (${okCount}/${rows.length})`
					: `Перевірено: ок ${okCount}, проблем ${flagged.length}, залишилось ${pendingCount}`}
			</span>
			{flagged.length > 0 && (
				<ul className="mt-2 flex flex-col gap-2">
					{flagged.map((row) => {
						const entry = statuses[row.line];
						const product = catalogById.get(row.productId);
						const stockBefore =
							product !== undefined ? product.stock - row.quantity : null;
						return (
							<li
								key={row.line}
								className="rounded-lg border bg-white p-2 text-sm"
							>
								<div className="font-semibold">
									№{row.line} — {product?.name ?? row.productId}
								</div>
								{entry?.actualIncome !== undefined && (
									<div>
										Надходження: {row.quantity} →{" "}
										<span className="text-base font-bold text-amber-700">
											{entry.actualIncome}
										</span>{" "}
										({entry.actualIncome - row.quantity > 0 ? "+" : ""}
										{entry.actualIncome - row.quantity})
									</div>
								)}
								{entry?.actualStock !== undefined && (
									<div>
										Наявність: {stockBefore === null ? "—" : stockBefore} →{" "}
										<span className="text-base font-bold text-amber-700">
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
				disabled={!isComplete || saving || saved}
				className="mt-3 w-full rounded-lg bg-sky-500 py-3 font-semibold text-white disabled:opacity-40"
			>
				{saving
					? "Збереження..."
					: saved
						? "Збережено в 1С ✓"
						: "Зберегти в 1С (коментар)"}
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
				<Dialog.Overlay className="fixed inset-0 z-50 bg-black bg-opacity-75" />
				<Dialog.Content className="fixed start-1/2 top-1/2 z-50 flex h-5/6 w-11/12 -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg bg-white pb-4 shadow-lg">
					<Dialog.Title className="rounded-lg bg-gray-100 py-4 pl-4 text-xl">
						{popup?.type === "stock"
							? "Зміна кількості наявності"
							: "Зміна кількості надходження"}
					</Dialog.Title>
					<div className="flex h-full flex-col">
						<div className="flex flex-col border-b-2 px-2 py-2">
							<span>
								{popup?.type === "stock"
									? "Мало бути в наявності"
									: "Мало прийти"}
							</span>
							<span className="text-3xl">{popup?.oldQuantity ?? 0}</span>
						</div>
						<div className="flex flex-col px-2 pt-3">
							<span>{popup?.type === "stock" ? "В наявності" : "Прийшло"}</span>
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
								className="border-2 text-3xl"
							/>
						</div>
						<div className="flex w-full gap-3 p-2">
							<button
								onClick={requestClose}
								className="flex-1 rounded-lg border-2 py-3"
							>
								Скасувати
							</button>
							<button
								onClick={savePopup}
								disabled={!isValid}
								className="flex-1 rounded-lg border-2 bg-sky-500 py-3 disabled:opacity-40"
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
