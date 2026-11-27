import { fetcher } from "../utils/fetcher";

// Only unposted income documents from this supplier partner are relevant
// for receiving (Партнеры = supplier, mapped to Партнер_Key on the document).
const RECEIVING_PARTNER_REF = "a1365949-a237-11ed-85a7-002191198dd3";

export type IncomeDocumentListItem = {
	id: string;
	date: string;
	posted: boolean;
	sum: number;
};

export type IncomeDocumentRow = {
	line: string;
	productId: string;
	quantity: number;
	price: number;
};

export type IncomeDocumentDetail = {
	id: string;
	date: string;
	posted: boolean;
	comment: string;
	products: IncomeDocumentRow[];
};

export type ReceivingCatalogProduct = {
	id: string;
	article: string;
	code: string;
	searchCode: string;
	name: string;
	stock: number;
	place1: string;
	place2: string;
	place3: string;
};

async function getIncomeDocuments(): Promise<IncomeDocumentListItem[]> {
	return await fetcher<{
		value: {
			Ref_Key: string;
			Date: string;
			Posted: boolean;
			СуммаДокумента: number;
		}[];
	}>({
		method: "GET",
		url: `/shop/odata/standard.odata/Document_ПоступлениеТоваровУслуг?$format=json&$top=20&$orderby=Date desc&$select=Ref_Key,Date,Posted,СуммаДокумента&$filter=Posted eq false and Партнер_Key eq guid'${RECEIVING_PARTNER_REF}'`,
	}).then((r) =>
		(r.value ?? []).map((document) => ({
			id: document.Ref_Key,
			date: document.Date,
			posted: document.Posted,
			sum: document.СуммаДокумента,
		})),
	);
}

async function getIncomeDocument(id: string): Promise<IncomeDocumentDetail> {
	return await fetcher<{
		value: {
			Ref_Key: string;
			Date: string;
			Posted: boolean;
			Комментарий: string;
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
	}).then((r) => {
		const document = r.value[0];
		return {
			id: document.Ref_Key,
			date: document.Date,
			posted: document.Posted,
			comment: document.Комментарий ?? "",
			products: (document.Товары ?? []).map((row) => ({
				line: row.LineNumber,
				productId: row.Номенклатура_Key,
				quantity: row.Количество,
				price: row.Цена,
			})),
		};
	});
}

async function getReceivingProducts(): Promise<ReceivingCatalogProduct[]> {
	return await fetcher<
		{
			ref: string;
			code: string;
			searchCode: string;
			name: string;
			quantity: number;
			place1: string;
			place2: string;
			place3: string;
		}[]
	>({
		method: "GET",
		url: "/shop/hs/app/product",
	}).then((r) =>
		(r ?? []).map((product) => ({
			id: product.ref,
			article: product.code,
			code: product.code,
			searchCode: product.searchCode,
			name: product.name,
			stock: product.quantity,
			place1: product.place1,
			place2: product.place2,
			place3: product.place3,
		})),
	);
}

async function saveProblemsComment(
	documentId: string,
	text: string,
): Promise<boolean> {
	const result = await fetcher<unknown>({
		method: "PATCH",
		url: `/shop/odata/standard.odata/Document_ПоступлениеТоваровУслуг(guid'${documentId}')?$format=json`,
		body: {
			Комментарий: text,
		},
	}).catch(() => null);
	return result !== null && result !== undefined;
}

export const receivingApi = {
	getIncomeDocuments,
	getIncomeDocument,
	getReceivingProducts,
	saveProblemsComment,
};
