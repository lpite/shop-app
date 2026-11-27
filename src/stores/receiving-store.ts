import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ReceivingRowState =
	| "pending"
	| "done"
	| "income_issue"
	| "stock_issue"
	| "both_issues";

export type ReceivingRowStatus = {
	state: ReceivingRowState;
	actualIncome?: number;
	actualStock?: number;
};

export type ReceivingPopupType = "income" | "stock";

type ReceivingPopup = {
	line: string;
	type: ReceivingPopupType;
	oldQuantity: number;
	newQuantity: number | "";
} | null;

type ReceivingStore = {
	selectedDocumentId: string;
	statusByDocument: Record<string, Record<string, ReceivingRowStatus>>;
	popup: ReceivingPopup;
	lastScannedProductIds: string[];

	selectDocument: (id: string) => void;
	markDone: (documentId: string, line: string) => void;
	reopenRow: (documentId: string, line: string) => void;
	openPopup: (popup: NonNullable<ReceivingPopup>) => void;
	closePopup: () => void;
	setPopupQuantity: (value: number | "") => void;
	savePopup: () => void;
	setLastScanned: (productIds: string[]) => void;
	resetDocument: (documentId: string) => void;
};

export const useReceivingStore = create<ReceivingStore>()(
	persist(
		(set) => ({
			selectedDocumentId: "",
			statusByDocument: {},
			popup: null,
			lastScannedProductIds: [],

			selectDocument: (id) => set({ selectedDocumentId: id }),

			markDone: (documentId, line) =>
				set((state) => ({
					statusByDocument: {
						...state.statusByDocument,
						[documentId]: {
							...state.statusByDocument[documentId],
							[line]: {
								...state.statusByDocument[documentId]?.[line],
								state: "done",
							},
						},
					},
				})),

			reopenRow: (documentId, line) =>
				set((state) => ({
					statusByDocument: {
						...state.statusByDocument,
						[documentId]: {
							...state.statusByDocument[documentId],
							[line]: {
								...state.statusByDocument[documentId]?.[line],
								state: "pending",
							},
						},
					},
				})),

			openPopup: (popup) => set({ popup }),

			closePopup: () => set({ popup: null }),

			setPopupQuantity: (value) =>
				set((state) =>
					state.popup
						? { popup: { ...state.popup, newQuantity: value } }
						: state,
				),

			savePopup: () =>
				set((state) => {
					if (!state.popup || !state.selectedDocumentId) return state;
					const { line, type, newQuantity } = state.popup;
					if (
						typeof newQuantity !== "number" ||
						!Number.isFinite(newQuantity) ||
						newQuantity < 0
					) {
						return state;
					}
					const documentId = state.selectedDocumentId;
					const existing = state.statusByDocument[documentId]?.[line];
					const nextIncome =
						type === "income" ? newQuantity : existing?.actualIncome;
					const nextStock =
						type === "stock" ? newQuantity : existing?.actualStock;
					const nextState =
						nextIncome !== undefined && nextStock !== undefined
							? "both_issues"
							: type === "income"
								? "income_issue"
								: "stock_issue";
					return {
						statusByDocument: {
							...state.statusByDocument,
							[documentId]: {
								...state.statusByDocument[documentId],
								[line]: {
									...existing,
									state: nextState,
									...(type === "income"
										? { actualIncome: newQuantity }
										: { actualStock: newQuantity }),
								},
							},
						},
						popup: null,
					};
				}),

			setLastScanned: (productIds) =>
				set({ lastScannedProductIds: productIds }),

			resetDocument: (documentId) =>
				set((state) => {
					const next = { ...state.statusByDocument };
					delete next[documentId];
					return { statusByDocument: next };
				}),
		}),
		{
			name: "receiving-progress",
			partialize: (state) =>
				({
					statusByDocument: state.statusByDocument,
				}) as ReceivingStore,
		},
	),
);
