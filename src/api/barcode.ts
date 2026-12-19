import { fetcher } from "../utils/fetcher";

export type BarcodeLookupResult = {
	product: {
		ref: string;
		id: string;
		name: string;
		article: string;
		oem: string;
		brand: string;
		places: string[];
		price: number;
		photoUrl: string;
		units: string;
	} | null;
	characteristic: unknown;
	packaging: unknown;
};

async function getProductByBarcode(
	barcode: string,
): Promise<BarcodeLookupResult> {
	return await fetcher<BarcodeLookupResult>({
		method: "GET",
		url: `/shop/hs/api/barcode/${encodeURIComponent(barcode)}`,
	});
}

export const barcodeApi = {
	getProductByBarcode,
};
