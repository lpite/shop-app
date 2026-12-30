import { create } from "zustand";
import { persist } from "zustand/middleware";

export type LabelCodeType = "qr" | "barcode";

export const MIN_LABEL_CM = 1;
export const MAX_LABEL_CM = 30;

function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value));
}

type ProductLabelsStore = {
	codeType: LabelCodeType;
	widthCm: number;
	heightCm: number;
	// What goes into the QR code or barcode, e.g. "1_{searchCode}"
	codeFormat: string;
	// Text cut from the start of the product name on a label
	skipNameParts: string;
	setCodeType: (value: LabelCodeType) => void;
	setWidthCm: (value: number) => void;
	setHeightCm: (value: number) => void;
	setCodeFormat: (value: string) => void;
	setSkipNameParts: (value: string) => void;
};

export const useProductLabelsStore = create<ProductLabelsStore>()(
	persist(
		(set) => ({
			codeType: "qr",
			widthCm: 6,
			heightCm: 2,
			codeFormat: "{searchCode}",
			skipNameParts: "",
			setCodeType: (value) => set({ codeType: value }),
			setWidthCm: (value) =>
				set({ widthCm: clamp(value, MIN_LABEL_CM, MAX_LABEL_CM) }),
			setHeightCm: (value) =>
				set({ heightCm: clamp(value, MIN_LABEL_CM, MAX_LABEL_CM) }),
			setCodeFormat: (value) => set({ codeFormat: value }),
			setSkipNameParts: (value) => set({ skipNameParts: value }),
		}),
		{
			name: "product-labels",
		},
	),
);
