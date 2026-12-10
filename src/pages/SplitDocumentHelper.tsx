import { ChangeEvent, useState } from "react";
import useSWR from "swr";
import { Spinner } from "../components/spinner";
import { fetcher } from "../utils/fetcher";
import { ArrayElement } from "../types/ArrayElement";
import { toast } from "sonner";
import { useStorageCells } from "../api/odata";
import { getStorageCellCode } from "../utils/getStorageCellCode";
import { Product as CatalogProduct } from "../types/product";

async function getLastDocuments() {
	return await fetcher<{
		value: {
			Ref_Key: string;
			Date: string;
			Posted: boolean;
			СуммаДокумента: number;
		}[];
	}>({
		method: "GET",
		url: "/shop/odata/standard.odata/Document_ПоступлениеТоваровУслуг?$format=json&$top=20&$orderby=Date desc&$select=Ref_Key, Date, Posted,СуммаДокумента",
	}).then((r) =>
		r.value.map((document) => ({
			id: document.Ref_Key,
			date: document.Date,
			posted: document.Posted,
			sum: document.СуммаДокумента,
		})),
	);
}

async function getDocument(id: string) {
	return await fetcher<{
		value: {
			Ref_Key: string;
			Date: string;
			Posted: boolean;
			СуммаДокумента: number;
			Товары: {
				LineNumber: string;
				Номенклатура_Key: string;
				Количество: number;
				Цена: number;
			}[];
		}[];
	}>({
		method: "GET",
		url: `/shop/odata/standard.odata/Document_ПоступлениеТоваровУслуг?$format=json&$filter=Ref_Key eq guid'${id}'`,
	}).then(
		(r) =>
			r.value.map((document) => ({
				id: document.Ref_Key,
				date: document.Date,
				posted: document.Posted,
				products: document.Товары.map((product) => ({
					line: product.LineNumber,
					productId: product.Номенклатура_Key,
					quantity: product.Количество,
					price: product.Цена,
				})),
			}))[0],
	);
}

async function getLastReturnDocuments() {
	return await fetcher<{
		value: {
			Ref_Key: string;
			Date: string;
			Posted: boolean;
			СуммаДокумента: number;
		}[];
	}>({
		method: "GET",
		url: "/shop/odata/standard.odata/Document_ВозвратТоваровПоставщику?$format=json&$top=20&$orderby=Date desc&$select=Ref_Key, Date, Posted,СуммаДокумента",
	}).then((r) =>
		(r.value ?? []).map((document) => ({
			id: document.Ref_Key,
			date: document.Date,
			posted: document.Posted,
			sum: document.СуммаДокумента,
		})),
	);
}

async function getReturnDocumentById(id: string) {
	return await fetcher<{
		value: {
			Ref_Key: string;
			Date: string;
			Posted: boolean;
			СуммаДокумента: number;
			Товары: {
				LineNumber: string;
				Номенклатура_Key: string;
				Количество: number;
				Цена: number;
			}[];
		}[];
	}>({
		method: "GET",
		url: `/shop/odata/standard.odata/Document_ВозвратТоваровПоставщику?$format=json&$filter=Ref_Key eq guid'${id}'`,
	}).then(
		(r) =>
			(r.value ?? []).map((document) => ({
				id: document.Ref_Key,
				date: document.Date,
				posted: document.Posted,
				products: (document.Товары ?? []).map((product) => ({
					line: product.LineNumber,
					productId: product.Номенклатура_Key,
					quantity: product.Количество,
					price: product.Цена,
				})),
			}))[0],
	);
}

async function getMinStock() {
	return await fetcher<{
		value: {
			Значение: number;
			Ref_Key: string;
		}[];
	}>({
		method: "GET",
		url: "/shop/odata/standard.odata/Catalog_Номенклатура_ДополнительныеРеквизиты?$format=json&$filter=Свойство_Key eq guid'91cc347f-d8f8-11e7-82e2-002191198dd3'",
	}).then((r) =>
		r.value.map((row) => ({
			productId: row.Ref_Key,
			value: row.Значение,
		})),
	);
}

type Product = {
	id: string;
	article: string;
	searchCode: string;
	name: string;
	stock: number;
	place1: string;
	place2: string;
	place3: string;
};

async function getProducts(): Promise<Product[]> {
	return await fetcher<CatalogProduct[]>({
		method: "GET",
		url: "/shop/hs/app/product",
	}).then((r) =>
		r.map((product) => ({
			id: product.ref,
			article: product.code ?? "",
			searchCode: product.searchCode ?? "",
			name: product.name,
			stock: product.quantity ?? 0,
			place1: product.place1 ?? "",
			place2: product.place2 ?? "",
			place3: product.place3 ?? "",
		})),
	);
}

type ReturnDocument = {
	products: {
		line: string;
		productId: string;
		price: number;
		quantity: number;
	}[];
};

export default function SplitDocumentHelper() {
	const [step, setStep] = useState(0);
	const [selectedDocumentId, setSelectedDocumentId] = useState("");
	const [selectedReturnDocumentId, setSelectedReturnDocumentId] = useState("");

	const [returnDocument, setReturnDocument] = useState<ReturnDocument>({
		products: [],
	});

	const [errors, setErrors] = useState<Record<string, string>>({});
	const [hideMatched, setHideMatched] = useState(true);

	const { data: documents, isLoading: isLoadingDocuments } = useSWR(
		"split-document-helper/documents",
		getLastDocuments,
	);
	const { data: document, isLoading: isLoadingDocument } = useSWR(
		selectedDocumentId
			? `split-document-helper/documents/${selectedDocumentId}`
			: null,
		() => getDocument(selectedDocumentId),
	);
	const { data: returnDocuments, isLoading: isLoadingReturnDocuments } = useSWR(
		"split-document-helper/return-documents",
		getLastReturnDocuments,
	);
	const { data: supplierReturnDocument, isLoading: isLoadingReturnDocument } =
		useSWR(
			selectedReturnDocumentId
				? `split-document-helper/return-documents/${selectedReturnDocumentId}`
				: null,
			() => getReturnDocumentById(selectedReturnDocumentId),
		);
	const { data: minStock, isLoading: isLoadingMinStock } = useSWR(
		"split-document-helper/min-stock",
		getMinStock,
	);
	const { data: catalogProducts, isLoading: isLoadingProducts } = useSWR(
		"split-document-helper/products",
		getProducts,
	);
	const { data: storageCells } = useStorageCells();

	const GUID_RE =
		/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

	function resolvePlaceCode(ref?: string) {
		if (!ref) return "";
		// HS endpoints (/shop/hs/...) already return human-readable cell
		// codes, while raw 1C queries return Ref_Key GUIDs — handle both.
		if (!GUID_RE.test(ref)) return ref;
		const code = getStorageCellCode(storageCells, ref);
		return code === "not found" ? "" : code;
	}

	const minStockByProduct = new Map(
		minStock?.map((stock) => [stock.productId, stock.value]),
	);
	const catalogProductsById = new Map(
		catalogProducts?.map((product) => [product.id, product]),
	);
	const products =
		document?.products.map((product) => {
			const catalogProduct = catalogProductsById.get(product.productId);

			return {
				...product,
				article: catalogProduct?.article ?? "—",
				name: catalogProduct?.name ?? product.productId,
				stock: catalogProduct?.stock ?? 0,
				minStock: minStockByProduct.get(product.productId) ?? 0,
			};
		}) ?? [];

	function changeReturnQuantity(
		event: ChangeEvent<HTMLInputElement>,
		product: ArrayElement<typeof products>,
	) {
		const rawValue = event.target.value.trim();
		const key = product.line;

		if (rawValue === "") {
			setErrors((err) => {
				if (!(key in err)) return err;
				const newErr = { ...err };
				delete newErr[key];
				return newErr;
			});
			setReturnDocument((d) => ({
				...d,
				products: d.products.filter((p) => p.line !== key),
			}));
			return;
		}

		const inputValue = Number(rawValue);

		if (!Number.isFinite(inputValue) || inputValue < 0) {
			toast.error("Введіть коректну кількість", {
				position: "top-center",
			});
			setErrors((err) => ({
				...err,
				[key]: "Введіть коректну кількість",
			}));
			return;
		}

		if (inputValue > product.quantity) {
			toast.error("Повернення більше ніж кількість надходження", {
				position: "top-center",
			});

			setErrors((err) => ({
				...err,
				[key]: "Повернення більше ніж кількість надходження",
			}));
			return;
		}

		if (inputValue > product.stock) {
			toast.error("Повернення більше ніж наявність", {
				position: "top-center",
			});

			setErrors((err) => ({
				...err,
				[key]: "Повернення більше ніж наявність",
			}));

			return;
		}

		setErrors((err) => {
			if (!(key in err)) return err;
			const newErr = { ...err };
			delete newErr[key];
			return newErr;
		});

		if (!inputValue) {
			setReturnDocument((d) => ({
				...d,
				products: d.products.filter((p) => p.line !== key),
			}));
			return;
		}

		setReturnDocument((d) => {
			const exists = d.products.some((p) => p.line === key);
			if (!exists) {
				return {
					...d,
					products: [
						...d.products,
						{
							line: key,
							productId: product.productId,
							price: product.price,
							quantity: inputValue,
						},
					],
				};
			}

			return {
				...d,
				products: d.products.map((p) => {
					if (p.line === key) {
						return {
							line: key,
							productId: product.productId,
							price: product.price,
							quantity: inputValue,
						};
					}
					return p;
				}),
			};
		});
	}
	const returnQuantityByLine = new Map(
		returnDocument.products.map((p) => [p.line, p.quantity]),
	);

	function handleSelectDocument(event: ChangeEvent<HTMLSelectElement>) {
		setSelectedDocumentId(event.target.value);
		setReturnDocument({ products: [] });
		setErrors({});
		setStep(0);
	}

	function sanitizeCell(value: string | number) {
		return String(value).replace(/[\t\r\n]+/g, " ");
	}

	function buildExcelText(
		rows: { article: string; name: string; quantity: number; price: number }[],
	) {
		return rows
			.map(
				(r) =>
					`${sanitizeCell(r.article)}\t${sanitizeCell(r.name)}\t${String(r.quantity)}\t${String(r.price)}`,
			)
			.join("\n");
	}

	function copyText(text: string, count: number) {
		const done = () =>
			toast.success(`Скопійовано ${count} поз. в буфер обміну`, {
				position: "top-center",
			});
		if (navigator.clipboard?.writeText) {
			navigator.clipboard
				.writeText(text)
				.then(done)
				.catch(() => {
					if (fallbackCopy(text)) done();
					else toast.error("Не вдалося скопіювати", { position: "top-center" });
				});
			return;
		}
		if (fallbackCopy(text)) done();
		else toast.error("Не вдалося скопіювати", { position: "top-center" });
	}

	function handleCreateReturn() {
		if (!returnDocument.products.length || Object.keys(errors).length) {
			return;
		}
		const productByLine = new Map(products.map((p) => [p.line, p]));
		const rows = products
			.filter((p) => returnQuantityByLine.get(p.line) != null)
			.map((p) => {
				const source = productByLine.get(p.line);
				return {
					article: source?.article ?? "",
					name: source?.name ?? "",
					quantity: returnQuantityByLine.get(p.line) ?? 0,
					price: p.price,
				};
			});
		copyText(buildExcelText(rows), rows.length);
	}

	function handleCopyFullReturns() {
		const rows = combinedRows
			.filter((r) => r.returnQty > 0 && Math.abs(r.remainder) < 1e-9)
			.map((r) => ({
				article: r.article,
				name: r.name,
				quantity: r.returnQty,
				price: r.returnPrice,
			}));
		if (!rows.length) {
			toast.error("Немає товарів з повним поверненням", {
				position: "top-center",
			});
			return;
		}
		copyText(buildExcelText(rows), rows.length);
	}

	function handleCopyReturnFrom1C() {
		const rows = combinedRows
			.filter((r) => r.returnQty > 0)
			.map((r) => ({
				article: r.article,
				name: r.name,
				quantity: r.returnQty,
				price: r.returnPrice,
			}));
		if (!rows.length) {
			toast.error("Немає повернення для копіювання", {
				position: "top-center",
			});
			return;
		}
		copyText(buildExcelText(rows), rows.length);
	}

	function buildRemainderExcelText(
		rows: {
			no: number;
			article: string;
			searchCode: string;
			name: string;
			quantity: number;
			price: number;
			stock: number;
			place1: string;
			place2: string;
			place3: string;
		}[],
	) {
		return rows
			.map((r) =>
				[
					String(r.no),
					sanitizeCell(r.article),
					sanitizeCell(r.searchCode),
					sanitizeCell(r.name),
					String(r.quantity),
					String(r.price),
					String(r.stock),
					sanitizeCell(r.place1),
					sanitizeCell(r.place2),
					sanitizeCell(r.place3),
				].join("\t"),
			)
			.join("\n");
	}

	function handleCopyRemainder() {
		const rows = combinedRows
			.filter((r) => r.remainder > 0)
			.map((r, index) => ({
				no: index + 1,
				article: r.article,
				searchCode: r.searchCode,
				name: r.name,
				quantity: r.remainder,
				price: r.incomePrice,
				stock: r.stock,
				place1: r.place1,
				place2: r.place2,
				place3: r.place3,
			}));
		if (!rows.length) {
			toast.error("Немає залишку для копіювання", { position: "top-center" });
			return;
		}
		copyText(buildRemainderExcelText(rows), rows.length);
	}

	function fallbackCopy(text: string) {
		try {
			const doc = globalThis.document;
			const el = doc.createElement("textarea");
			el.value = text;
			el.style.position = "fixed";
			el.style.opacity = "0";
			doc.body.appendChild(el);
			el.select();
			const ok = doc.execCommand("copy");
			doc.body.removeChild(el);
			return ok;
		} catch {
			return false;
		}
	}

	const combinedRows = (() => {
		const incomeByProduct = new Map<
			string,
			{ qty: number; sum: number; price: number }
		>();
		for (const p of products) {
			const prev = incomeByProduct.get(p.productId) ?? {
				qty: 0,
				sum: 0,
				price: p.price,
			};
			incomeByProduct.set(p.productId, {
				qty: prev.qty + p.quantity,
				sum: prev.sum + p.quantity * p.price,
				price: prev.price,
			});
		}
		const actualByProduct = new Map<
			string,
			{ qty: number; sum: number; price: number }
		>();
		for (const p of supplierReturnDocument?.products ?? []) {
			const prev = actualByProduct.get(p.productId) ?? {
				qty: 0,
				sum: 0,
				price: p.price,
			};
			actualByProduct.set(p.productId, {
				qty: prev.qty + p.quantity,
				sum: prev.sum + p.quantity * p.price,
				price: prev.price,
			});
		}
		const ids = new Set<string>([
			...incomeByProduct.keys(),
			...actualByProduct.keys(),
		]);
		return [...ids].map((productId, index) => {
			const catalogProduct = catalogProductsById.get(productId);
			const income = incomeByProduct.get(productId);
			const actual = actualByProduct.get(productId);
			const incomeQty = income?.qty ?? 0;
			const incomeSum = income?.sum ?? 0;
			const incomePrice = income?.price ?? actual?.price ?? 0;
			const returnQty = actual?.qty ?? 0;
			const returnSum = actual?.sum ?? 0;
			const returnPrice = actual?.price ?? incomePrice;
			const remainder = incomeQty - returnQty;
			return {
				key: productId,
				no: index + 1,
				productId,
				article: catalogProduct?.article ?? "—",
				searchCode: catalogProduct?.searchCode ?? "",
				name: catalogProduct?.name ?? productId,
				stock: catalogProduct?.stock ?? 0,
				place1: resolvePlaceCode(catalogProduct?.place1),
				place2: resolvePlaceCode(catalogProduct?.place2),
				place3: resolvePlaceCode(catalogProduct?.place3),
				incomePrice,
				incomeQty,
				incomeSum,
				returnQty,
				returnSum,
				returnPrice,
				remainder,
				remainderSum: incomeSum - returnSum,
				hasMismatch: returnQty > incomeQty,
			};
		});
	})();

	const displayedRows = hideMatched
		? combinedRows.filter((r) => Math.abs(r.incomeQty - r.returnQty) >= 1e-9)
		: combinedRows;

	const totals = displayedRows.reduce(
		(acc, r) => ({
			incomeQty: acc.incomeQty + r.incomeQty,
			incomeSum: acc.incomeSum + r.incomeSum,
			returnQty: acc.returnQty + r.returnQty,
			returnSum: acc.returnSum + r.returnSum,
			remainderQty: acc.remainderQty + r.remainder,
			remainderSum: acc.remainderSum + r.remainderSum,
		}),
		{
			incomeQty: 0,
			incomeSum: 0,
			returnQty: 0,
			returnSum: 0,
			remainderQty: 0,
			remainderSum: 0,
		},
	);

	return (
		<main className="mx-auto flex w-full max-w-[1300px] flex-col gap-6 p-4">
			<div className="flex items-center gap-2 text-sm">
				<button
					onClick={() => setStep(0)}
					className={`rounded-full px-4 py-1.5 font-medium ${step === 0 ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-600"}`}
				>
					1. Повернення
				</button>
				<span className="text-slate-400">→</span>
				<button
					onClick={() => setStep(1)}
					className={`rounded-full px-4 py-1.5 font-medium ${step === 1 ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-600"}`}
				>
					2. Звірка
				</button>
			</div>
			<div className="flex justify-between gap-3">
				<label className="flex max-w-xl flex-1 flex-col gap-1">
					<span className="text-sm font-medium text-slate-600">Документ</span>
					<select
						className="rounded-lg border-2 bg-white px-3 py-2 disabled:bg-gray-200"
						value={selectedDocumentId}
						onChange={handleSelectDocument}
						disabled={isLoadingDocuments}
					>
						<option value="">Оберіть документ</option>
						{documents?.map((document) => (
							<option key={document.id} value={document.id}>
								{new Date(document.date).toLocaleString("uk-UA")} —{" "}
								{document.sum}
								{document.posted ? "" : " (не проведено)"}
							</option>
						))}
					</select>
				</label>
				{step === 0 ? (
					<div className="flex items-end gap-2">
						<button
							disabled={
								!returnDocument.products.length ||
								Boolean(Object.keys(errors).length)
							}
							onClick={handleCreateReturn}
							className="rounded-lg border bg-white px-4 py-2 disabled:opacity-50"
						>
							Створити повернення
						</button>
						<button
							onClick={() => setStep(1)}
							className="rounded-lg bg-slate-900 px-4 py-2 text-white"
						>
							Далі →
						</button>
					</div>
				) : (
					<div className="flex items-end gap-2">
						<button
							onClick={() => setStep(0)}
							className="rounded-lg border bg-white px-4 py-2"
						>
							← Назад
						</button>
						<button
							onClick={handleCopyReturnFrom1C}
							className="rounded-lg border bg-white px-4 py-2"
						>
							Копіювати повернення
						</button>
						<button
							onClick={handleCopyRemainder}
							className="rounded-lg border bg-white px-4 py-2"
						>
							Копіювати залишок
						</button>
						<button
							onClick={handleCopyFullReturns}
							className="rounded-lg bg-slate-900 px-4 py-2 text-white"
						>
							Копіювати повні повернення
						</button>
					</div>
				)}
			</div>
			{(isLoadingDocument || isLoadingMinStock || isLoadingProducts) && (
				<Spinner size={40} />
			)}

			{step === 0 &&
				document &&
				!isLoadingDocument &&
				!isLoadingMinStock &&
				!isLoadingProducts && (
					<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
						<table className="w-full">
							<thead>
								<tr className="border-b text-left text-slate-600">
									<th className="p-3">№</th>
									<th className="p-3">Артикул</th>
									<th className="p-3">Товар</th>
									<th className="p-3">Ціна</th>
									<th className="p-3">Кількість</th>
									<th className="p-3">Залишок</th>
									<th className="p-3">Мін. залишок</th>
									<th className="p-3">Різниця</th>
									<th className="p-3">Повернути</th>
								</tr>
							</thead>
							<tbody>
								{products.map((product) => (
									<tr key={product.line} className="border-b last:border-0">
										<td className="p-3">{product.line}</td>
										<td className="p-3">{product.article}</td>
										<td className="p-3">{product.name}</td>
										<td className="p-3">{product.price}</td>
										<td className="p-3">{product.quantity}</td>
										<td className="p-3">{product.stock}</td>
										<td className="p-3">{product.minStock}</td>
										<td className="p-3">{product.stock - product.minStock}</td>
										<td className="p-3">
											<input
												type="number"
												min={0}
												max={Math.min(product.quantity, product.stock)}
												step="any"
												value={returnQuantityByLine.get(product.line) ?? ""}
												onChange={(e) => changeReturnQuantity(e, product)}
												title={errors[product.line]}
												className={`border-2 w-20 p-1 rounded ${errors[product.line] ? "border-red-400 bg-red-100" : ""}`}
											/>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			{step === 1 &&
				!isLoadingDocument &&
				!isLoadingMinStock &&
				!isLoadingProducts && (
					<>
						<div className="flex flex-wrap items-end justify-between gap-3">
							<label className="flex max-w-xl flex-1 flex-col gap-1">
								<span className="text-sm font-medium text-slate-600">
									Документ повернення (1С)
								</span>
								<select
									className="rounded-lg border-2 bg-white px-3 py-2 disabled:bg-gray-200"
									value={selectedReturnDocumentId}
									onChange={(e) => setSelectedReturnDocumentId(e.target.value)}
									disabled={isLoadingReturnDocuments}
								>
									<option value="">Оберіть повернення</option>
									{returnDocuments?.map((doc) => (
										<option key={doc.id} value={doc.id}>
											{new Date(doc.date).toLocaleString("uk-UA")} — {doc.sum}
											{doc.posted ? "" : " (не проведено)"}
										</option>
									))}
								</select>
							</label>
							<label className="flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm">
								<input
									type="checkbox"
									checked={hideMatched}
									onChange={(e) => setHideMatched(e.target.checked)}
								/>
								Приховати повні збіги (не чіпати на складі)
							</label>
						</div>
						{!selectedDocumentId && (
							<p className="text-sm text-slate-500">
								Оберіть документ надходження на кроці 1 або вище, щоб бачити
								звірку.
							</p>
						)}
						{isLoadingReturnDocument && <Spinner size={40} />}
						<div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
							<table className="w-full">
								<thead>
									<tr className="border-b text-left text-slate-600">
										<th className="p-3">№</th>
										<th className="p-3">Артикул</th>
										<th className="p-3">Товар</th>
										<th className="p-3">Ціна прих.</th>
										<th className="p-3">Прихід</th>
										<th className="p-3">Сума приходу</th>
										<th className="p-3">Повернення (1С)</th>
										<th className="p-3">Сума повернення</th>
										<th className="p-3">Залишок</th>
										<th className="p-3">Сума залишку</th>
									</tr>
								</thead>
								<tbody>
									{displayedRows.map((row, index) => (
										<tr
											key={row.key}
											className={`border-b last:border-0 ${row.hasMismatch ? "bg-red-50" : ""}`}
										>
											<td className="p-3">{index + 1}</td>
											<td className="p-3">{row.article}</td>
											<td className="p-3">{row.name}</td>
											<td className="p-3">{row.incomePrice}</td>
											<td className="p-3">{row.incomeQty}</td>
											<td className="p-3">{row.incomeSum.toFixed(2)}</td>
											<td className="p-3 font-medium">
												{selectedReturnDocumentId
													? row.returnQty > 0
														? row.returnQty
														: "—"
													: "—"}
											</td>
											<td className="p-3">
												{selectedReturnDocumentId
													? row.returnQty > 0
														? row.returnSum.toFixed(2)
														: "—"
													: "—"}
											</td>
											<td className="p-3">{row.remainder}</td>
											<td className="p-3">{row.remainderSum.toFixed(2)}</td>
										</tr>
									))}
									{!displayedRows.length && (
										<tr>
											<td
												colSpan={10}
												className="p-3 text-center text-slate-500"
											>
												{hideMatched
													? "Усі товари збігаються — чіпати нічого не треба"
													: "Оберіть документи, щоб побачити звірку"}
											</td>
										</tr>
									)}
								</tbody>
								<tfoot>
									<tr className="bg-slate-50 font-medium">
										<td className="p-3" colSpan={4}>
											Разом
										</td>
										<td className="p-3">{totals.incomeQty}</td>
										<td className="p-3">{totals.incomeSum.toFixed(2)}</td>
										<td className="p-3">
											{selectedReturnDocumentId ? totals.returnQty : "—"}
										</td>
										<td className="p-3">
											{selectedReturnDocumentId
												? totals.returnSum.toFixed(2)
												: "—"}
										</td>
										<td className="p-3">{totals.remainderQty}</td>
										<td className="p-3">{totals.remainderSum.toFixed(2)}</td>
									</tr>
								</tfoot>
							</table>
						</div>
					</>
				)}
		</main>
	);
}
