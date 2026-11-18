import { ChangeEvent, useState } from "react";
import useSWR from "swr";
import { Spinner } from "../components/spinner";
import { fetcher } from "../utils/fetcher";
import { ArrayElement } from "../types/ArrayElement";
import { toast } from "sonner";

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
	name: string;
	stock: number;
};

async function getProducts(): Promise<Product[]> {
	return await fetcher<
		{ ref: string; name: string; code: string; quantity: number }[]
	>({
		method: "GET",
		url: "/shop/hs/app/product",
	}).then((r) =>
		r.map((product) => ({
			id: product.ref,
			article: product.code,
			name: product.name,
			stock: product.quantity,
		})),
	);
}

type ReturnDocument = {
	products: { productId: string; price: number; quantity: number }[];
};

export default function SplitDocumentHelper() {
	const [selectedDocumentId, setSelectedDocumentId] = useState("");

	const [returnDocument, setReturnDocument] = useState<ReturnDocument>({
		products: [],
	});

	const [errors, setErrors] = useState<Record<string, string>>({});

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
	const { data: minStock, isLoading: isLoadingMinStock } = useSWR(
		"split-document-helper/min-stock",
		getMinStock,
	);
	const { data: catalogProducts, isLoading: isLoadingProducts } = useSWR(
		"split-document-helper/products",
		getProducts,
	);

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
		const inputValue = Number(event.target.value);

		if (inputValue > product.quantity) {
			toast.error("Повернення більше ніж кількість надходження", {
				position: "top-center",
			});

			setErrors((err) => ({
				...err,
				[product.productId]: "Повернення більше ніж кількість надходження",
			}));
			return;
		}

		if (inputValue > product.stock) {
			toast.error("Повернення більше ніж наявність", {
				position: "top-center",
			});

			setErrors((err) => ({
				...err,
				[product.productId]: "Повернення більше ніж кількість надходження",
			}));

			return;
		}

		setErrors((err) => {
			const newErr = structuredClone(err);
			delete newErr[product.productId];
			return newErr;
		});

		const returnProduct = returnDocument.products.find(
			(p) => p.productId === product.productId,
		);

		if (!returnProduct) {
			setReturnDocument((d) => ({
				...d,
				products: [
					...d.products,
					{
						productId: product.productId,
						price: product.price,
						quantity: product.quantity,
					},
				],
			}));
			return;
		}

		if (!inputValue) {
			setReturnDocument((d) => ({
				...d,
				products: d.products.filter((p) => {
					if (p.productId === product.productId) {
						return false;
					}
					return true;
				}),
			}));
		}

		setReturnDocument((d) => ({
			...d,
			products: d.products.map((p) => {
				if (p.productId === product.productId) {
					return {
						productId: product.productId,
						price: product.price,
						quantity: product.quantity,
					};
				}
				return p;
			}),
		}));
	}
	console.log(errors);
	return (
		<main className="mx-auto flex w-full max-w-[1300px] flex-col gap-6 p-4">
			<div className="flex justify-between">
				<label className="flex max-w-xl flex-col gap-1">
					<span className="text-sm font-medium text-slate-600">Документ</span>
					<select
						className="rounded-lg border-2 bg-white px-3 py-2 disabled:bg-gray-200"
						value={selectedDocumentId}
						onChange={(event) => setSelectedDocumentId(event.target.value)}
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
				<button
					disabled={
						!returnDocument.products.length ||
						Boolean(Object.keys(errors).length)
					}
					className="disabled:bg-red-200"
				>
					Створити повернення
				</button>
			</div>
			{(isLoadingDocument || isLoadingMinStock || isLoadingProducts) && (
				<Spinner size={40} />
			)}

			{document &&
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
												onChange={(e) => changeReturnQuantity(e, product)}
												className={`border-2 w-20 p-1 rounded ${errors[product.productId] ? "bg-red-400" : ""}`}
											/>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
		</main>
	);
}
