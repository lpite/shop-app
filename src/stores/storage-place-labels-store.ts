import { create } from "zustand";
import { persist } from "zustand/middleware";

export type LabelCodeType = "qr" | "barcode";

export const MIN_LABEL_CM = 1;
export const MAX_LABEL_CM = 30;
export const MAX_SKIPPED_NAME_PARTS = 20;

function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value));
}

type StoragePlaceLabelsStore = {
	codeType: LabelCodeType;
	widthCm: number;
	heightCm: number;
	// How many dot separated parts are cut from the start of the place name on a label
	skipNameParts: string;
	setCodeType: (value: LabelCodeType) => void;
	setWidthCm: (value: number) => void;
	setHeightCm: (value: number) => void;
	setSkipNameParts: (value: string) => void;
};

export const useStoragePlaceLabelsStore = create<StoragePlaceLabelsStore>()(
	persist(
		(set) => ({
			codeType: "qr",
			widthCm: 6,
			heightCm: 2,
			skipNameParts: 0,
			setCodeType: (value) => set({ codeType: value }),
			setWidthCm: (value) =>
				set({ widthCm: clamp(value, MIN_LABEL_CM, MAX_LABEL_CM) }),
			setHeightCm: (value) =>
				set({ heightCm: clamp(value, MIN_LABEL_CM, MAX_LABEL_CM) }),
			setSkipNameParts: (value) => set({ skipNameParts: value }),
		}),
		{
			name: "storage-place-labels",
		},
	),
);
